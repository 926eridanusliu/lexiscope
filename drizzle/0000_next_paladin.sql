CREATE TABLE `dictionary_aliases` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`lookup_key` text NOT NULL,
	`entry_id` integer NOT NULL,
	FOREIGN KEY (`entry_id`) REFERENCES `dictionary_entries`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `dictionary_aliases_lookup_unique` ON `dictionary_aliases` (`lookup_key`);--> statement-breakpoint
CREATE INDEX `dictionary_aliases_entry_idx` ON `dictionary_aliases` (`entry_id`);--> statement-breakpoint
CREATE TABLE `dictionary_entries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`headword` text NOT NULL,
	`normalized_headword` text NOT NULL,
	`source_id` text NOT NULL,
	FOREIGN KEY (`source_id`) REFERENCES `dictionary_sources`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `dictionary_entries_normalized_unique` ON `dictionary_entries` (`normalized_headword`);--> statement-breakpoint
CREATE TABLE `dictionary_senses` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`entry_id` integer NOT NULL,
	`source_sense_id` text NOT NULL,
	`part_of_speech` text NOT NULL,
	`chinese_translation` text NOT NULL,
	`english_definition` text NOT NULL,
	`domain_label` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`entry_id`) REFERENCES `dictionary_entries`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `dictionary_senses_entry_order_idx` ON `dictionary_senses` (`entry_id`,`sort_order`);--> statement-breakpoint
CREATE TABLE `dictionary_sources` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`version` text NOT NULL,
	`license` text NOT NULL,
	`url` text NOT NULL,
	`attribution` text NOT NULL
);
