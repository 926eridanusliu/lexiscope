#!/usr/bin/env python3
"""Build a concise computing fallback migration from ECDICT.

Usage:
  python scripts/build_ecdict_computing_migration.py ECDICT_CSV OUTPUT_SQL

Only previously missing, corpus-ranked lowercase headwords with an explicit
ECDICT ``[计]`` translation and a usable English definition are imported.  The reviewed database glossary
is applied first and may add a database-specific sense to an existing general
word, so standard terms keep the correct database meaning without being
replaced by a broad automatic import.
"""

from __future__ import annotations

import csv
import json
import re
import sqlite3
import sys
from pathlib import Path

from build_lexicon_migration import normalized_word, sql_text, write_statement


PROJECT_ROOT = Path(__file__).resolve().parents[1]
GLOSSARY_PATH = PROJECT_ROOT / "db" / "database_glossary_entries.json"
ECDICT_SOURCE_ID = "ecdict-computing-2025"
CURATED_SOURCE_ID = "lexiscope-database-glossary-1"
HEADWORD_PATTERN = re.compile(r"[a-z][a-z '\-]{0,79}")
CHINESE_PATTERN = re.compile(r"[\u3400-\u9fff]")
COMPUTING_TRANSLATION = re.compile(r"\[计\]\s*([^\n]+)")
MAX_TRANSLATIONS = 4
MAX_TRANSLATION_LENGTH = 28
MAX_DEFINITION_LENGTH = 320


def sql_row(values: list[str | int | None]) -> str:
    return "(" + ",".join(
        str(value) if isinstance(value, int) else sql_text(value) for value in values
    ) + ")"


def write_batched_rows(output, prefix: str, rows: list[str], batch_size: int) -> None:
    for start in range(0, len(rows), batch_size):
        write_statement(output, prefix + "\n" + ",\n".join(rows[start : start + batch_size]))


def compact_definition(value: str) -> str:
    cleaned = value.replace("\\n", " ")
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    cleaned = re.sub(r"^(?:n|v|a|s|adv)\.\s*", "", cleaned, flags=re.IGNORECASE)
    if len(cleaned) <= MAX_DEFINITION_LENGTH:
        return cleaned
    prefix = cleaned[: MAX_DEFINITION_LENGTH + 1]
    sentence_end = max(prefix.rfind(". "), prefix.rfind("; "))
    if sentence_end >= 80:
        return prefix[: sentence_end + 1]
    return prefix[:MAX_DEFINITION_LENGTH].rstrip() + "…"


def computing_translation(value: str) -> str:
    text = value.replace("\\n", "\n")
    candidates: list[str] = []
    for match in COMPUTING_TRANSLATION.finditer(text):
        for item in re.split(r"[;,；、]+", match.group(1)):
            cleaned = re.sub(r"^\s*(?:n|v|a|adj|adv)\.\s*", "", item, flags=re.IGNORECASE)
            cleaned = cleaned.strip(" \t\r\n。．.;；,，、:：!?！？-")
            if (
                cleaned
                and CHINESE_PATTERN.search(cleaned)
                and len(cleaned) <= MAX_TRANSLATION_LENGTH
                and cleaned not in candidates
            ):
                candidates.append(cleaned)
    return "；".join(candidates[:MAX_TRANSLATIONS])


def inferred_part_of_speech(value: str) -> str:
    normalized = value.lstrip().lower()
    if normalized.startswith(("a.", "s.", "adj.")):
        return "adjective"
    if normalized.startswith("v."):
        return "verb"
    if normalized.startswith("adv."):
        return "adverb"
    return "noun"


def load_existing_database(output_path: Path) -> sqlite3.Connection:
    connection = sqlite3.connect(":memory:")
    for migration in sorted((PROJECT_ROOT / "drizzle").glob("[0-9][0-9][0-9][0-9]_*.sql")):
        if migration.resolve() == output_path.resolve():
            continue
        sql = migration.read_text(encoding="utf-8").replace("--> statement-breakpoint", "")
        connection.executescript(sql)
    return connection


def load_curated_entries() -> list[dict[str, object]]:
    data = json.loads(GLOSSARY_PATH.read_text(encoding="utf-8"))
    return data["entries"]


def build_migration(source_path: Path, output_path: Path) -> tuple[int, int, int]:
    connection = load_existing_database(output_path)
    entries_by_word = {
        word: entry_id
        for entry_id, word in connection.execute(
            "SELECT id, normalized_headword FROM dictionary_entries"
        )
    }
    next_entry_id = connection.execute(
        "SELECT COALESCE(MAX(id), 0) + 1 FROM dictionary_entries"
    ).fetchone()[0]

    entry_rows: list[str] = []
    sense_rows: list[str] = []
    alias_rows: list[str] = []
    curated_sense_count = 0

    for order, item in enumerate(load_curated_entries()):
        display = str(item["headword"])
        word = normalized_word(display)
        entry_id = entries_by_word.get(word)
        if entry_id is None:
            entry_id = next_entry_id
            next_entry_id += 1
            entries_by_word[word] = entry_id
            entry_rows.append(sql_row([entry_id, display, word, CURATED_SOURCE_ID]))
            alias_rows.append(sql_row([word, entry_id]))
        source_sense_id = f"lexiscope-db:{word.replace(' ', '-')}:1"
        sense_rows.append(
            sql_row(
                [
                    entry_id,
                    source_sense_id,
                    CURATED_SOURCE_ID,
                    str(item.get("partOfSpeech", "noun")),
                    str(item["translation"]),
                    str(item["definition"]),
                    "数据库系统",
                    -300 + order,
                ]
            )
        )
        curated_sense_count += 1
        for alias in item.get("aliases", []):
            normalized_alias = normalized_word(str(alias))
            if normalized_alias:
                alias_rows.append(sql_row([normalized_alias, entry_id]))

    imported_count = 0
    with source_path.open(encoding="utf-8-sig", newline="") as source:
        for row in csv.DictReader(source):
            display = " ".join((row.get("word") or "").strip().split())
            word = normalized_word(display)
            corpus_ranked = int(row.get("bnc") or 0) > 0 or int(row.get("frq") or 0) > 0
            if (
                not HEADWORD_PATTERN.fullmatch(word)
                or word in entries_by_word
                or display != display.lower()
                or len(word) < 4
                or not corpus_ranked
            ):
                continue
            translation = computing_translation(row.get("translation") or "")
            definition = compact_definition(row.get("definition") or "")
            if not translation or not definition:
                continue
            entry_id = next_entry_id
            next_entry_id += 1
            entries_by_word[word] = entry_id
            imported_count += 1
            entry_rows.append(sql_row([entry_id, display, word, ECDICT_SOURCE_ID]))
            sense_rows.append(
                sql_row(
                    [
                        entry_id,
                        f"ecdict-computing:{imported_count}",
                        ECDICT_SOURCE_ID,
                        inferred_part_of_speech(row.get("definition") or ""),
                        translation,
                        definition,
                        "计算机科学",
                        200,
                    ]
                )
            )
            alias_rows.append(sql_row([word, entry_id]))

    with output_path.open("w", encoding="utf-8", newline="\n") as output:
        output.write("-- Add reviewed database senses and concise ECDICT computing fallbacks.\n")
        write_statement(
            output,
            "INSERT INTO dictionary_sources "
            "(id,name,version,license,url,attribution) VALUES "
            + sql_row(
                [
                    ECDICT_SOURCE_ID,
                    "ECDICT Computing Terms",
                    "2025",
                    "MIT License",
                    "https://github.com/skywind3000/ECDICT",
                    "Computer translations selected from ECDICT entries marked [计]",
                ]
            )
            + ",\n"
            + sql_row(
                [
                    CURATED_SOURCE_ID,
                    "LexiScope Database Glossary",
                    "1",
                    "LexiScope project content",
                    "https://www.postgresql.org/docs/current/glossary.html",
                    "Database senses reviewed against the PostgreSQL glossary and ECDICT terminology",
                ]
            ),
        )
        write_batched_rows(
            output,
            "INSERT INTO dictionary_entries "
            "(id,headword,normalized_headword,source_id) VALUES",
            entry_rows,
            120,
        )
        write_batched_rows(
            output,
            "INSERT INTO dictionary_senses "
            "(entry_id,source_sense_id,translation_source_id,part_of_speech,"
            "chinese_translation,english_definition,domain_label,sort_order) VALUES",
            sense_rows,
            80,
        )
        write_batched_rows(
            output,
            "INSERT OR IGNORE INTO dictionary_aliases (lookup_key,entry_id) VALUES",
            alias_rows,
            120,
        )
        write_statement(output, "PRAGMA optimize")

    return imported_count, curated_sense_count, len(entry_rows)


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit("expected ECDICT_CSV OUTPUT_SQL")
    imported, curated, new_entries = build_migration(Path(sys.argv[1]), Path(sys.argv[2]))
    print(
        f"generated {new_entries:,} new entries: {imported:,} ECDICT computing terms; "
        f"added {curated:,} reviewed database senses"
    )


if __name__ == "__main__":
    main()
