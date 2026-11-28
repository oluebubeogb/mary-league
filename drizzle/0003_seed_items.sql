CREATE TABLE "seed_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"batch" text DEFAULT 'demo' NOT NULL,
	"key" text NOT NULL,
	"kind" text NOT NULL,
	"ref" text NOT NULL,
	"meta" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "seed_items_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE INDEX "seed_items_kind" ON "seed_items" USING btree ("kind");