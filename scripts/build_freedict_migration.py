#!/usr/bin/env python3
"""Build a missing-headword fallback migration from FreeDict eng-zho TEI.

Usage:
  python scripts/build_freedict_migration.py SOURCE_TEI OUTPUT_SQL

The importer deliberately adds only headwords absent from earlier migrations.
It keeps at most three senses and two concise Chinese translations per sense,
so FreeDict expands coverage without overriding higher-priority reviewed or OMW
entries and without flooding the interface with every available gloss.
"""

from __future__ import annotations

import re
import sqlite3
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

from build_lexicon_migration import normalized_word, sql_text, write_statement


PROJECT_ROOT = Path(__file__).resolve().parents[1]
TEI_NAMESPACE = "{http://www.tei-c.org/ns/1.0}"
SOURCE_ID = "freedict-eng-zho-2025.11.23"
SOURCE_ROW = [
    SOURCE_ID,
    "FreeDict English-Chinese",
    "2025.11.23",
    "CC BY-SA 3.0",
    "https://freedict.org/downloads/",
    "FreeDict/WikDict; based on Wiktionary data via DBnary",
]
HEADWORD_PATTERN = re.compile(r"[a-z][a-z '\-]{0,63}")
CHINESE_PATTERN = re.compile(r"[\u3400-\u9fff]")
POS_LABELS = {
    "adj": "adjective",
    "adv": "adverb",
    "n": "noun",
    "pn": "proper noun",
    "v": "verb",
}
MAX_SENSES_PER_ENTRY = 3
MAX_TRANSLATIONS_PER_SENSE = 2
MAX_TRANSLATION_LENGTH = 40
MAX_DEFINITION_LENGTH = 280


def sql_row(values: list[str | int | None]) -> str:
    return "(" + ",".join(
        str(value) if isinstance(value, int) else sql_text(value) for value in values
    ) + ")"


def write_batched_rows(output, prefix: str, rows: list[str], batch_size: int) -> None:
    for start in range(0, len(rows), batch_size):
        write_statement(output, prefix + "\n" + ",\n".join(rows[start : start + batch_size]))


def normalized_text(element: ET.Element | None) -> str:
    if element is None:
        return ""
    return " ".join("".join(element.itertext()).split())


def clean_translation(value: str, word: str) -> str:
    cleaned = re.sub(r"(?<=[\u3400-\u9fff])\s+(?=[\u3400-\u9fff])", "", value)
    cleaned = cleaned.strip(" \t\r\n。．.;；,，、:：!?！？-")
    if not CHINESE_PATTERN.search(cleaned) or len(cleaned) > MAX_TRANSLATION_LENGTH:
        return ""
    # Long English headwords mapped only to a single Han character are often
    # extraction/alignment errors (for example, the upstream entry for intact).
    if len(word) >= 5 and len(cleaned) == 1:
        return ""
    return cleaned


def compact_definition(value: str) -> str:
    if len(value) <= MAX_DEFINITION_LENGTH:
        return value
    prefix = value[: MAX_DEFINITION_LENGTH + 1]
    sentence_end = max(prefix.rfind(". "), prefix.rfind("; "))
    if sentence_end >= 80:
        return prefix[: sentence_end + 1]
    return prefix[:MAX_DEFINITION_LENGTH].rstrip() + "…"


def parse_entries(path: Path) -> dict[str, tuple[str, list[tuple[str, str, str]]]]:
    parsed: dict[str, tuple[str, list[tuple[str, str, str]]]] = {}
    for _, element in ET.iterparse(path, events=("end",)):
        if element.tag != TEI_NAMESPACE + "entry":
            continue
        orth = element.find("./" + TEI_NAMESPACE + "form/" + TEI_NAMESPACE + "orth")
        display = normalized_text(orth)
        word = normalized_word(display)
        if not HEADWORD_PATTERN.fullmatch(word):
            element.clear()
            continue
        pos = element.findtext(
            "./" + TEI_NAMESPACE + "gramGrp/" + TEI_NAMESPACE + "pos",
            default="word",
        )
        current_display, senses = parsed.setdefault(word, (display, []))
        for sense in element.findall("./" + TEI_NAMESPACE + "sense"):
            translations: list[str] = []
            for quote in sense.findall(
                "./" + TEI_NAMESPACE + 'cit[@type="trans"]/' + TEI_NAMESPACE + "quote"
            ):
                translation = clean_translation(normalized_text(quote), word)
                if translation and translation not in translations:
                    translations.append(translation)
            definitions = [
                normalized_text(definition)
                for definition in sense.findall(".//" + TEI_NAMESPACE + "def")
            ]
            definition = next((value for value in definitions if value), "")
            if not translations or not definition:
                continue
            value = (
                "；".join(translations[:MAX_TRANSLATIONS_PER_SENSE]),
                compact_definition(definition),
                POS_LABELS.get(pos, "word"),
            )
            if value not in senses and len(senses) < MAX_SENSES_PER_ENTRY:
                senses.append(value)
        parsed[word] = (current_display, senses)
        element.clear()
    return {word: value for word, value in parsed.items() if value[1]}


def load_existing_database(output_path: Path) -> sqlite3.Connection:
    connection = sqlite3.connect(":memory:")
    for migration in sorted((PROJECT_ROOT / "drizzle").glob("[0-9][0-9][0-9][0-9]_*.sql")):
        if migration.resolve() == output_path.resolve():
            continue
        sql = migration.read_text(encoding="utf-8").replace("--> statement-breakpoint", "")
        connection.executescript(sql)
    return connection


def build_migration(source_path: Path, output_path: Path) -> tuple[int, int]:
    parsed = parse_entries(source_path)
    connection = load_existing_database(output_path)
    existing = {
        word for (word,) in connection.execute(
            "SELECT normalized_headword FROM dictionary_entries"
        )
    }
    next_entry_id = connection.execute(
        "SELECT COALESCE(MAX(id), 0) + 1 FROM dictionary_entries"
    ).fetchone()[0]

    entry_rows: list[str] = []
    sense_rows: list[str] = []
    alias_rows: list[str] = []
    for word in sorted(set(parsed) - existing):
        display, senses = parsed[word]
        entry_id = next_entry_id
        next_entry_id += 1
        entry_rows.append(sql_row([entry_id, display, word, SOURCE_ID]))
        alias_rows.append(sql_row([word, entry_id]))
        if "-" in word:
            alias_rows.append(sql_row([word.replace("-", " "), entry_id]))
        for order, (translation, definition, part_of_speech) in enumerate(senses):
            sense_rows.append(
                sql_row(
                    [
                        entry_id,
                        f"freedict:{order + 1}",
                        SOURCE_ID,
                        part_of_speech,
                        translation,
                        definition,
                        None,
                        100 + order,
                    ]
                )
            )

    with output_path.open("w", encoding="utf-8", newline="\n") as output:
        output.write("-- Add concise missing-headword fallbacks from FreeDict eng-zho.\n")
        write_statement(
            output,
            "INSERT INTO dictionary_sources "
            "(id,name,version,license,url,attribution) VALUES " + sql_row(SOURCE_ROW),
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

    return len(entry_rows), len(sense_rows)


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit("expected SOURCE_TEI OUTPUT_SQL")
    entry_count, sense_count = build_migration(Path(sys.argv[1]), Path(sys.argv[2]))
    print(f"generated {entry_count:,} entries and {sense_count:,} senses")


if __name__ == "__main__":
    main()
