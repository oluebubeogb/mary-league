CREATE TABLE "bible_bookmarks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"translation" text DEFAULT 'dra' NOT NULL,
	"book" text NOT NULL,
	"chapter" smallint NOT NULL,
	"verse_start" smallint NOT NULL,
	"verse_end" smallint NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bible_books" (
	"translation" text NOT NULL,
	"code" text NOT NULL,
	"position" smallint NOT NULL,
	"name" text NOT NULL,
	"chapters" smallint NOT NULL,
	"verse_counts" jsonb NOT NULL,
	CONSTRAINT "bible_books_translation_code_pk" PRIMARY KEY("translation","code")
);
--> statement-breakpoint
CREATE TABLE "bible_translations" (
	"code" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"short_name" text NOT NULL,
	"language" text DEFAULT 'en' NOT NULL,
	"license" text NOT NULL,
	"source" text DEFAULT '' NOT NULL,
	"source_url" text,
	"versification" text DEFAULT 'modern' NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"version" text DEFAULT '' NOT NULL,
	"imported_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "bible_verses" (
	"translation" text NOT NULL,
	"book" text NOT NULL,
	"chapter" smallint NOT NULL,
	"verse" smallint NOT NULL,
	"verse_end" smallint,
	"text" text NOT NULL,
	"native" text,
	CONSTRAINT "bible_verses_translation_book_chapter_verse_pk" PRIMARY KEY("translation","book","chapter","verse")
);
--> statement-breakpoint
CREATE TABLE "lectionary_days" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" text NOT NULL,
	"day" date,
	"key" text,
	"cycle" text DEFAULT '' NOT NULL,
	"celebration" text,
	"title" text DEFAULT '' NOT NULL,
	"readings" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lectionary_sources" (
	"code" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"translation" text DEFAULT 'dra' NOT NULL,
	"license" text NOT NULL,
	"attribution" text DEFAULT '' NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"version" text DEFAULT '' NOT NULL,
	"imported_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "lectionary_texts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"day_id" uuid NOT NULL,
	"slot" text NOT NULL,
	"option" smallint DEFAULT 0 NOT NULL,
	"refrain" text,
	"html" text NOT NULL,
	"copyright" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bible_bookmarks" ADD CONSTRAINT "bible_bookmarks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bible_books" ADD CONSTRAINT "bible_books_translation_bible_translations_code_fk" FOREIGN KEY ("translation") REFERENCES "public"."bible_translations"("code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bible_verses" ADD CONSTRAINT "bible_verses_translation_bible_translations_code_fk" FOREIGN KEY ("translation") REFERENCES "public"."bible_translations"("code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lectionary_days" ADD CONSTRAINT "lectionary_days_source_lectionary_sources_code_fk" FOREIGN KEY ("source") REFERENCES "public"."lectionary_sources"("code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lectionary_texts" ADD CONSTRAINT "lectionary_texts_day_id_lectionary_days_id_fk" FOREIGN KEY ("day_id") REFERENCES "public"."lectionary_days"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bible_bookmarks_once" ON "bible_bookmarks" USING btree ("user_id","book","chapter","verse_start","verse_end");--> statement-breakpoint
CREATE INDEX "bible_bookmarks_user" ON "bible_bookmarks" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "lectionary_days_by_date" ON "lectionary_days" USING btree ("source","day") WHERE day is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "lectionary_days_by_key" ON "lectionary_days" USING btree ("source","key","cycle") WHERE key is not null and day is null;--> statement-breakpoint
CREATE UNIQUE INDEX "lectionary_texts_once" ON "lectionary_texts" USING btree ("day_id","slot","option");--> statement-breakpoint-- Full-text search (round 8). Generated tsvector columns are maintained by Postgres; they are kept out of
-- the Drizzle schema on purpose (search queries use them through SQL).
ALTER TABLE "bible_verses" ADD COLUMN "search_tsv" tsvector GENERATED ALWAYS AS (to_tsvector('english', "text")) STORED;--> statement-breakpoint
CREATE INDEX "bible_verses_search" ON "bible_verses" USING gin ("search_tsv");--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "search_tsv" tsvector GENERATED ALWAYS AS (setweight(to_tsvector('english', coalesce("title", '')), 'A') || setweight(to_tsvector('english', regexp_replace(coalesce("body", ''), '<[^>]+>|[#*_>`\[\]()]', ' ', 'g')), 'B')) STORED;--> statement-breakpoint
CREATE INDEX "posts_search" ON "posts" USING gin ("search_tsv");--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "search_tsv" tsvector GENERATED ALWAYS AS (setweight(to_tsvector('english', coalesce("title", '')), 'A') || setweight(to_tsvector('english', coalesce("venue", '')), 'C') || setweight(to_tsvector('english', regexp_replace(coalesce("description", ''), '<[^>]+>|[#*_>`\[\]()]', ' ', 'g')), 'B')) STORED;--> statement-breakpoint
CREATE INDEX "events_search" ON "events" USING gin ("search_tsv");--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "search_tsv" tsvector GENERATED ALWAYS AS (setweight(to_tsvector('english', coalesce("title", '')), 'A') || setweight(to_tsvector('english', regexp_replace(coalesce("body", ''), '<[^>]+>|[#*_>`\[\]()]', ' ', 'g')), 'B')) STORED;--> statement-breakpoint
CREATE INDEX "pages_search" ON "pages" USING gin ("search_tsv");--> statement-breakpoint
ALTER TABLE "units" ADD COLUMN "search_tsv" tsvector GENERATED ALWAYS AS (setweight(to_tsvector('simple', coalesce("name", '') || ' ' || coalesce("short_name", '')), 'A') || setweight(to_tsvector('english', coalesce("patron", '') || ' ' || coalesce("cathedral", '') || ' ' || coalesce("tagline", '')), 'C')) STORED;--> statement-breakpoint
CREATE INDEX "units_search" ON "units" USING gin ("search_tsv");--> statement-breakpoint
CREATE INDEX "units_name_trgm" ON "units" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
ALTER TABLE "interests" ADD COLUMN "search_tsv" tsvector GENERATED ALWAYS AS (setweight(to_tsvector('english', coalesce("name", '')), 'A') || setweight(to_tsvector('english', coalesce("summary", '') || ' ' || regexp_replace(coalesce("body", ''), '<[^>]+>|[#*_>`\[\]()]', ' ', 'g')), 'B')) STORED;--> statement-breakpoint
CREATE INDEX "interests_search" ON "interests" USING gin ("search_tsv");--> statement-breakpoint
ALTER TABLE "albums" ADD COLUMN "search_tsv" tsvector GENERATED ALWAYS AS (setweight(to_tsvector('english', coalesce("title", '')), 'A') || setweight(to_tsvector('english', coalesce("description", '')), 'B')) STORED;--> statement-breakpoint
CREATE INDEX "albums_search" ON "albums" USING gin ("search_tsv");--> statement-breakpoint
ALTER TABLE "groups" ADD COLUMN "search_tsv" tsvector GENERATED ALWAYS AS (setweight(to_tsvector('simple', coalesce("name", '')), 'A') || setweight(to_tsvector('english', coalesce("description", '')), 'B')) STORED;--> statement-breakpoint
CREATE INDEX "groups_search" ON "groups" USING gin ("search_tsv");--> statement-breakpoint
ALTER TABLE "group_messages" ADD COLUMN "search_tsv" tsvector GENERATED ALWAYS AS (to_tsvector('english', regexp_replace(coalesce("body", ''), '<[^>]+>', ' ', 'g'))) STORED;--> statement-breakpoint
CREATE INDEX "group_messages_search" ON "group_messages" USING gin ("search_tsv");--> statement-breakpoint
ALTER TABLE "prayer_requests" ADD COLUMN "search_tsv" tsvector GENERATED ALWAYS AS (to_tsvector('english', coalesce("body", ''))) STORED;--> statement-breakpoint
CREATE INDEX "prayer_requests_search" ON "prayer_requests" USING gin ("search_tsv");--> statement-breakpoint
CREATE INDEX "users_display_name_trgm" ON "users" USING gin ("display_name" gin_trgm_ops);--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS fuzzystrmatch;--> statement-breakpoint
-- Spelling suggestions ("Did you mean ...?") come from words in public text only: the Bible, news, events,
-- pages, interests and unit names. Group chat and prayer requests are left out so a suggestion can never
-- reveal a word from somewhere the searcher can't see. Refreshed after imports and nightly by the worker.
-- Table names are schema-qualified because Postgres 17 builds materialized views with a fixed search_path.
CREATE MATERIALIZED VIEW "search_terms" AS
  SELECT word, ndoc FROM ts_stat($$
    SELECT to_tsvector('simple', text) FROM public.bible_verses
    UNION ALL SELECT to_tsvector('simple', title || ' ' || regexp_replace(body, '<[^>]+>|[#*_>`\[\]()]', ' ', 'g')) FROM public.posts WHERE status = 'published'
    UNION ALL SELECT to_tsvector('simple', title || ' ' || coalesce(venue, '') || ' ' || description) FROM public.events
    UNION ALL SELECT to_tsvector('simple', title || ' ' || body) FROM public.pages
    UNION ALL SELECT to_tsvector('simple', name || ' ' || summary) FROM public.interests WHERE enabled
    UNION ALL SELECT to_tsvector('simple', name || ' ' || coalesce(short_name, '') || ' ' || coalesce(patron, '')) FROM public.units WHERE status = 'active'
  $$) WHERE length(word) BETWEEN 3 AND 30 AND word ~ '^[a-z]+$';--> statement-breakpoint
CREATE UNIQUE INDEX "search_terms_word" ON "search_terms" ("word");--> statement-breakpoint
CREATE INDEX "search_terms_trgm" ON "search_terms" USING gin ("word" gin_trgm_ops);
