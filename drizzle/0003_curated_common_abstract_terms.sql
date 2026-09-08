-- Add reviewed common abstract terms missing from the aligned open lexicon.
INSERT INTO dictionary_sources (id,name,version,license,url,attribution) VALUES
('lexiscope-curated-2','LexiScope Curated Glossary','2','LexiScope project content','https://lexiscope-word-lab.ariana0926-liu.chatgpt.site','Reviewed for LexiScope');
--> statement-breakpoint
INSERT INTO dictionary_entries (id,headword,normalized_headword,source_id) VALUES
(61097,'axiom','axiom','lexiscope-curated-2'),
(61098,'caveat','caveat','lexiscope-curated-2'),
(61099,'rationale','rationale','lexiscope-curated-2');
--> statement-breakpoint
INSERT INTO dictionary_senses (entry_id,source_sense_id,translation_source_id,part_of_speech,chinese_translation,english_definition,domain_label,sort_order) VALUES
(61097,'lexiscope:axiom:1','lexiscope-curated-2','noun','公理；基本原理','a statement or principle accepted as true and used as a basis for reasoning',NULL,-100),
(61098,'lexiscope:caveat:1','lexiscope-curated-2','noun','警告；注意事项','a warning or caution about a particular limitation or condition',NULL,-100),
(61098,'lexiscope:caveat:2','lexiscope-curated-2','noun','限制条件；附带说明','a qualification that limits the meaning or effect of a statement',NULL,-99),
(61099,'lexiscope:rationale:1','lexiscope-curated-2','noun','根本理由；理论依据','the underlying reason or logical basis for a decision, action, or belief',NULL,-100),
(61099,'lexiscope:rationale:2','lexiscope-curated-2','noun','基本原理；逻辑说明','a reasoned explanation of the principles behind something',NULL,-99);
--> statement-breakpoint
INSERT INTO dictionary_aliases (lookup_key,entry_id) VALUES
('axiom',61097),
('caveat',61098),
('rationale',61099);
--> statement-breakpoint
