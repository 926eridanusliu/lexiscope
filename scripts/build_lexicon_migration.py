#!/usr/bin/env python3
"""Build the LexiScope D1 seed migration from Open Multilingual Wordnet XML.

Usage:
  python scripts/build_lexicon_migration.py EN_XML ZH_XML OUTPUT_SQL

The English and Chinese packages must be the matching OMW 2.0 releases. Their
synsets are joined through ILI identifiers because English adjective satellites
use an ``-s`` suffix while Chinese Open Wordnet represents the same concepts
with ``-a``. The generated file is a deployment migration; the source XML files
are intentionally not vendored.
"""

from __future__ import annotations

import sys
import xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path


POS_LABELS = {
    "n": "noun",
    "v": "verb",
    "a": "adjective",
    "s": "adjective",
    "r": "adverb",
}
MAX_SENSES_PER_ENTRY = 8
MAX_TRANSLATIONS_PER_SENSE = 5


def local_name(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def sql_text(value: str | None) -> str:
    if value is None:
        return "NULL"
    return "'" + value.replace("'", "''") + "'"


def normalized_word(value: str) -> str:
    return " ".join(value.replace("_", " ").lower().split())


def parse_synset_ilis(path: Path, prefix: str) -> dict[str, str]:
    synset_ilis: dict[str, str] = {}
    for _, element in ET.iterparse(path, events=("end",)):
        if local_name(element.tag) == "Synset":
            synset_id = (element.get("id") or "").removeprefix(prefix)
            ili = element.get("ili") or ""
            if synset_id and ili:
                synset_ilis[synset_id] = ili
        element.clear()
    return synset_ilis


def parse_chinese_lemmas(path: Path) -> dict[str, list[str]]:
    translations: dict[str, list[str]] = defaultdict(list)
    for _, element in ET.iterparse(path, events=("end",)):
        if local_name(element.tag) != "LexicalEntry":
            continue
        lemma = next(
            (
                child.get("writtenForm")
                for child in element
                if local_name(child.tag) == "Lemma"
            ),
            None,
        )
        if lemma:
            lemma = " ".join(lemma.replace("+", "").split())
            for child in element:
                if local_name(child.tag) != "Sense":
                    continue
                synset_id = (child.get("synset") or "").removeprefix("omw-cmn-")
                values = translations[synset_id]
                if lemma not in values and len(values) < MAX_TRANSLATIONS_PER_SENSE:
                    values.append(lemma)
        element.clear()
    return translations


def translations_by_ili(path: Path) -> dict[str, list[str]]:
    synset_ilis = parse_synset_ilis(path, "omw-cmn-")
    translations: dict[str, list[str]] = defaultdict(list)
    for synset_id, lemmas in parse_chinese_lemmas(path).items():
        ili = synset_ilis.get(synset_id)
        if not ili:
            continue
        values = translations[ili]
        for lemma in lemmas:
            if lemma not in values and len(values) < MAX_TRANSLATIONS_PER_SENSE:
                values.append(lemma)
    return translations


def parse_english_entries(
    path: Path, translated_ilis: set[str], synset_ilis: dict[str, str]
) -> tuple[dict[str, list[tuple[str, str, str]]], dict[str, str]]:
    entries: dict[str, list[tuple[str, str, str]]] = defaultdict(list)
    display_forms: dict[str, str] = {}
    for _, element in ET.iterparse(path, events=("end",)):
        if local_name(element.tag) != "LexicalEntry":
            continue
        lemma_element = next(
            (child for child in element if local_name(child.tag) == "Lemma"), None
        )
        if lemma_element is not None:
            written_form = lemma_element.get("writtenForm") or ""
            word = normalized_word(written_form)
            part_of_speech = lemma_element.get("partOfSpeech") or ""
            if word and word[0].isascii() and word[0].isalpha():
                display_forms.setdefault(word, written_form.replace("_", " "))
                for child in element:
                    if local_name(child.tag) != "Sense":
                        continue
                    synset_id = (child.get("synset") or "").removeprefix("omw-en-")
                    ili = synset_ilis.get(synset_id)
                    if ili in translated_ilis:
                        value = (synset_id, ili, part_of_speech)
                        if value not in entries[word]:
                            entries[word].append(value)
        element.clear()
    return entries, display_forms


def parse_english_definitions(path: Path, required: set[str]) -> dict[str, str]:
    definitions: dict[str, str] = {}
    for _, element in ET.iterparse(path, events=("end",)):
        if local_name(element.tag) != "Synset":
            continue
        synset_id = (element.get("id") or "").removeprefix("omw-en-")
        if synset_id in required:
            definition = next(
                (
                    (child.text or "").strip()
                    for child in element
                    if local_name(child.tag) == "Definition"
                ),
                "",
            )
            if definition:
                definitions[synset_id] = " ".join(definition.split())
        element.clear()
    return definitions


def write_statement(output, sql: str) -> None:
    output.write(sql)
    output.write(";\n--> statement-breakpoint\n")


def write_seed(
    output_path: Path,
    translations: dict[str, list[str]],
    entries: dict[str, list[tuple[str, str, str]]],
    display_forms: dict[str, str],
    definitions: dict[str, str],
) -> tuple[int, int]:
    entry_rows: list[str] = []
    sense_rows: list[str] = []
    entry_count = 0
    sense_count = 0

    for word in sorted(entries):
        senses = [
            (synset_id, ili, pos)
            for synset_id, ili, pos in entries[word]
            if synset_id in definitions and translations.get(ili)
        ][:MAX_SENSES_PER_ENTRY]
        if not senses:
            continue
        entry_count += 1
        entry_rows.append(
            f"({entry_count},{sql_text(display_forms[word])},{sql_text(word)},'omw-en-2.0')"
        )
        for order, (synset_id, ili, pos) in enumerate(senses):
            sense_count += 1
            chinese = "；".join(translations[ili])
            sense_rows.append(
                "(" + ",".join(
                    [
                        str(entry_count),
                        sql_text(synset_id),
                        "'cow-2.0'",
                        sql_text(POS_LABELS.get(pos, "word")),
                        sql_text(chinese),
                        sql_text(definitions[synset_id]),
                        "NULL",
                        str(order),
                    ]
                ) + ")"
            )

    with output_path.open("w", encoding="utf-8", newline="\n") as output:
        write_statement(
            output,
            "ALTER TABLE `dictionary_senses` ADD `translation_source_id` text "
            "NOT NULL REFERENCES dictionary_sources(id)",
        )
        output.write("\n-- LexiScope bilingual lexicon seed generated from OMW 2.0.\n")
        write_statement(
            output,
            "INSERT INTO dictionary_sources "
            "(id,name,version,license,url,attribution) VALUES "
            "('omw-en-2.0','OMW English Wordnet','2.0','Princeton WordNet License',"
            "'https://github.com/omwn/omw-data','Based on Princeton WordNet 3.0'),"
            "('cow-2.0','Chinese Open Wordnet','2.0','WordNet-style permissive license',"
            "'https://bond-lab.github.io/cow/','Copyright 2013, 2014 Francis Bond and Shan Wang')",
        )

        for start in range(0, len(entry_rows), 120):
            values = ",\n".join(entry_rows[start : start + 120])
            write_statement(
                output,
                "INSERT INTO dictionary_entries "
                "(id,headword,normalized_headword,source_id) VALUES\n" + values,
            )

        for start in range(0, len(sense_rows), 80):
            values = ",\n".join(sense_rows[start : start + 80])
            write_statement(
                output,
                "INSERT INTO dictionary_senses "
                "(entry_id,source_sense_id,translation_source_id,part_of_speech,"
                "chinese_translation,english_definition,domain_label,sort_order) VALUES\n"
                + values,
            )

        write_statement(
            output,
            "INSERT INTO dictionary_aliases (lookup_key,entry_id) "
            "SELECT normalized_headword,id FROM dictionary_entries",
        )
        write_statement(
            output,
            "INSERT OR IGNORE INTO dictionary_aliases (lookup_key,entry_id) "
            "SELECT replace(normalized_headword,'-',' '),id FROM dictionary_entries "
            "WHERE instr(normalized_headword,'-') > 0",
        )

    return entry_count, sense_count


def main() -> None:
    if len(sys.argv) != 4:
        raise SystemExit("expected EN_XML ZH_XML OUTPUT_SQL")
    english_path, chinese_path, output_path = map(Path, sys.argv[1:])
    translations = translations_by_ili(chinese_path)
    english_synset_ilis = parse_synset_ilis(english_path, "omw-en-")
    entries, display_forms = parse_english_entries(
        english_path, set(translations), english_synset_ilis
    )
    required = {
        synset_id for senses in entries.values() for synset_id, _, _ in senses
    }
    definitions = parse_english_definitions(english_path, required)
    entry_count, sense_count = write_seed(
        output_path, translations, entries, display_forms, definitions
    )
    print(f"generated {entry_count:,} entries and {sense_count:,} senses")


if __name__ == "__main__":
    main()
