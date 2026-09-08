#!/usr/bin/env python3
"""Add ILI-aligned OMW senses and LexiScope-reviewed fallback entries.

Usage:
  python scripts/build_lexicon_delta_migration.py EN_XML ZH_XML OUTPUT_SQL

The migration is generated against the historical 0000/0001 database state so
an existing Sites D1 database can be expanded without replacing its seed.
"""

from __future__ import annotations

import json
import sqlite3
import sys
from pathlib import Path

from build_lexicon_migration import (
    MAX_SENSES_PER_ENTRY,
    POS_LABELS,
    normalized_word,
    parse_english_definitions,
    parse_english_entries,
    parse_synset_ilis,
    sql_text,
    translations_by_ili,
    write_statement,
)


PROJECT_ROOT = Path(__file__).resolve().parents[1]
BASE_MIGRATIONS = [
    PROJECT_ROOT / "drizzle" / "0000_next_paladin.sql",
    PROJECT_ROOT / "drizzle" / "0001_hard_pete_wisdom.sql",
]
CURATED_ENTRIES = PROJECT_ROOT / "db" / "curated_dictionary_entries.json"


def load_historical_database() -> sqlite3.Connection:
    connection = sqlite3.connect(":memory:")
    for migration in BASE_MIGRATIONS:
        sql = migration.read_text(encoding="utf-8").replace(
            "--> statement-breakpoint", ""
        )
        connection.executescript(sql)
    return connection


def sql_row(values: list[str | int | None]) -> str:
    return "(" + ",".join(
        str(value) if isinstance(value, int) else sql_text(value) for value in values
    ) + ")"


def write_batched_rows(
    output, prefix: str, rows: list[str], batch_size: int
) -> None:
    for start in range(0, len(rows), batch_size):
        write_statement(output, prefix + "\n" + ",\n".join(rows[start : start + batch_size]))


def build_delta(
    english_path: Path, chinese_path: Path, output_path: Path
) -> tuple[int, int, int]:
    translations = translations_by_ili(chinese_path)
    english_synset_ilis = parse_synset_ilis(english_path, "omw-en-")
    entries, display_forms = parse_english_entries(
        english_path, set(translations), english_synset_ilis
    )
    required = {
        synset_id for senses in entries.values() for synset_id, _, _ in senses
    }
    definitions = parse_english_definitions(english_path, required)

    connection = load_historical_database()
    existing_entries = {
        word: entry_id
        for entry_id, word in connection.execute(
            "SELECT id, normalized_headword FROM dictionary_entries"
        )
    }
    existing_senses = {
        (entry_id, source_sense_id)
        for entry_id, source_sense_id in connection.execute(
            "SELECT entry_id, source_sense_id FROM dictionary_senses"
        )
    }
    next_entry_id = max(existing_entries.values()) + 1

    entry_rows: list[str] = []
    sense_rows: list[str] = []
    alias_rows: list[str] = []
    omw_sense_count = 0

    for word in sorted(entries):
        senses = [
            (synset_id, ili, pos)
            for synset_id, ili, pos in entries[word]
            if synset_id in definitions and translations.get(ili)
        ][:MAX_SENSES_PER_ENTRY]
        missing_senses = [
            sense
            for sense in senses
            if (existing_entries.get(word, -1), sense[0]) not in existing_senses
        ]
        if not missing_senses:
            continue
        entry_id = existing_entries.get(word)
        if entry_id is None:
            entry_id = next_entry_id
            next_entry_id += 1
            existing_entries[word] = entry_id
            entry_rows.append(
                sql_row(
                    [
                        entry_id,
                        display_forms[word],
                        word,
                        "omw-en-2.0",
                    ]
                )
            )
            alias_rows.append(sql_row([word, entry_id]))
            if "-" in word:
                alias_rows.append(sql_row([word.replace("-", " "), entry_id]))

        order_by_synset = {
            synset_id: order for order, (synset_id, _, _) in enumerate(senses)
        }
        for synset_id, ili, pos in missing_senses:
            sense_rows.append(
                sql_row(
                    [
                        entry_id,
                        synset_id,
                        "cow-2.0",
                        POS_LABELS.get(pos, "word"),
                        "；".join(translations[ili]),
                        definitions[synset_id],
                        None,
                        order_by_synset[synset_id] + 20,
                    ]
                )
            )
            omw_sense_count += 1

    curated = json.loads(CURATED_ENTRIES.read_text(encoding="utf-8"))
    source = curated["source"]
    curated_sense_count = 0
    for entry in curated["entries"]:
        headword = entry["headword"]
        word = normalized_word(headword)
        entry_id = existing_entries.get(word)
        if entry_id is None:
            entry_id = next_entry_id
            next_entry_id += 1
            existing_entries[word] = entry_id
            entry_rows.append(
                sql_row([entry_id, headword, word, source["id"]])
            )
            alias_rows.append(sql_row([word, entry_id]))
        for order, sense in enumerate(entry["senses"]):
            sense_rows.append(
                sql_row(
                    [
                        entry_id,
                        sense["id"],
                        source["id"],
                        sense["partOfSpeech"],
                        sense["translation"],
                        sense["definition"],
                        sense.get("label"),
                        -100 + order,
                    ]
                )
            )
            curated_sense_count += 1

    with output_path.open("w", encoding="utf-8", newline="\n") as output:
        output.write(
            "-- Add OMW senses aligned through ILI and reviewed LexiScope fallbacks.\n"
        )
        write_statement(
            output,
            "INSERT OR IGNORE INTO dictionary_sources "
            "(id,name,version,license,url,attribution) VALUES "
            + sql_row(
                [
                    source["id"],
                    source["name"],
                    source["version"],
                    source["license"],
                    source["url"],
                    source["attribution"],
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

    return len(entry_rows), omw_sense_count, curated_sense_count


def main() -> None:
    if len(sys.argv) != 4:
        raise SystemExit("expected EN_XML ZH_XML OUTPUT_SQL")
    english_path, chinese_path, output_path = map(Path, sys.argv[1:])
    entry_count, omw_sense_count, curated_sense_count = build_delta(
        english_path, chinese_path, output_path
    )
    print(
        f"generated {entry_count:,} entries, {omw_sense_count:,} ILI-aligned "
        f"senses, and {curated_sense_count:,} curated senses"
    )


if __name__ == "__main__":
    main()
