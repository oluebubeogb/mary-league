CREATE TABLE "rosary_languages" (
	"code" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"native_name" text,
	"parent_code" text,
	"aliases" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "rosary_audio" ADD COLUMN "unit_id" uuid;--> statement-breakpoint
ALTER TABLE "rosary_audio" ADD CONSTRAINT "rosary_audio_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "rosary_audio_lookup" ON "rosary_audio" USING btree ("language","prayer_key","status");--> statement-breakpoint
INSERT INTO "rosary_languages" ("code", "name", "native_name", "parent_code", "aliases", "sort_order") VALUES
  ('en', 'English', 'English', NULL, '["english","eng","en-ng","en-gb","en-us"]'::jsonb, 0),
  ('ig', 'Igbo', 'Asụsụ Igbo', NULL, '["igbo","ibo","asusu igbo","asụsụ igbo"]'::jsonb, 1),
  ('yo', 'Yoruba', 'Èdè Yorùbá', NULL, '["yoruba","yorùbá","yor","ede yoruba","èdè yorùbá"]'::jsonb, 2),
  ('ha', 'Hausa', 'Harshen Hausa', NULL, '["hausa","hau","harshen hausa"]'::jsonb, 3)
ON CONFLICT ("code") DO NOTHING;--> statement-breakpoint
INSERT INTO "interests" ("slug", "name", "icon", "summary", "body", "sort_order") VALUES
  ('faith', 'Faith', '✝️', 'Grow closer to God with Mary: the rosary, the Mass, Scripture and the saints.', '<p>Our faith is the heart of the Mary League. Pray the rosary together, love the Holy Mass, read Scripture and learn from the saints, with Mary our Mother leading us to Jesus.</p><p><em>Admins: edit this page to add retreats, catechism classes and prayer programmes.</em></p>', -1)
ON CONFLICT ("slug") DO NOTHING;
