import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const dictionarySources = sqliteTable("dictionary_sources", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  version: text("version").notNull(),
  license: text("license").notNull(),
  url: text("url").notNull(),
  attribution: text("attribution").notNull(),
});

export const dictionaryEntries = sqliteTable(
  "dictionary_entries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    headword: text("headword").notNull(),
    normalizedHeadword: text("normalized_headword").notNull(),
    sourceId: text("source_id")
      .notNull()
      .references(() => dictionarySources.id),
  },
  (table) => [
    uniqueIndex("dictionary_entries_normalized_unique").on(table.normalizedHeadword),
  ],
);

export const dictionaryAliases = sqliteTable(
  "dictionary_aliases",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    lookupKey: text("lookup_key").notNull(),
    entryId: integer("entry_id")
      .notNull()
      .references(() => dictionaryEntries.id, { onDelete: "cascade" }),
  },
  (table) => [
    uniqueIndex("dictionary_aliases_lookup_unique").on(table.lookupKey),
    index("dictionary_aliases_entry_idx").on(table.entryId),
  ],
);

export const dictionarySenses = sqliteTable(
  "dictionary_senses",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    entryId: integer("entry_id")
      .notNull()
      .references(() => dictionaryEntries.id, { onDelete: "cascade" }),
    sourceSenseId: text("source_sense_id").notNull(),
    translationSourceId: text("translation_source_id")
      .notNull()
      .references(() => dictionarySources.id),
    partOfSpeech: text("part_of_speech").notNull(),
    chineseTranslation: text("chinese_translation").notNull(),
    englishDefinition: text("english_definition").notNull(),
    domainLabel: text("domain_label"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [index("dictionary_senses_entry_order_idx").on(table.entryId, table.sortOrder)],
);
