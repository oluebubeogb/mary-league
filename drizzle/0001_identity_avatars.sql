-- Normalise and de-duplicate contact details before they become unique sign-in identifiers.
UPDATE "users" SET "email" = NULLIF(lower(trim("email")), '');--> statement-breakpoint
UPDATE "users" SET "phone" = NULLIF(trim("phone"), '');--> statement-breakpoint
UPDATE "users" u SET "email" = NULL WHERE "email" IS NOT NULL AND EXISTS (SELECT 1 FROM "users" o WHERE o."email" = u."email" AND (o."created_at", o."id") < (u."created_at", u."id"));--> statement-breakpoint
UPDATE "users" u SET "phone" = NULL WHERE "phone" IS NOT NULL AND EXISTS (SELECT 1 FROM "users" o WHERE o."phone" = u."phone" AND (o."created_at", o."id") < (u."created_at", u."id"));--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "units" ADD COLUMN "avatar_image" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "google_id" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "avatar_image" text;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_email_unique" UNIQUE("email");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_phone_unique" UNIQUE("phone");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_google_id_unique" UNIQUE("google_id");--> statement-breakpoint
-- Name correction: "Mary League Girls Association of Nigeria".
UPDATE "site_settings" SET "value" = replace("value"::text, 'Mary League Girls of Nigeria', 'Mary League Girls Association of Nigeria')::jsonb WHERE "value"::text LIKE '%Mary League Girls of Nigeria%';--> statement-breakpoint
UPDATE "units" SET "name" = 'Mary League Girls Association of Nigeria' WHERE "level" = 'national' AND "name" = 'Mary League Girls of Nigeria';--> statement-breakpoint
UPDATE "pages" SET "title" = replace("title", 'Mary League Girls of Nigeria', 'Mary League Girls Association of Nigeria'), "body" = replace("body", 'Mary League Girls of Nigeria', 'Mary League Girls Association of Nigeria') WHERE "title" LIKE '%Mary League Girls of Nigeria%' OR "body" LIKE '%Mary League Girls of Nigeria%';--> statement-breakpoint
-- New default hero image; the old painting and its credit line are gone.
UPDATE "site_settings" SET "value" = '"/images/mary-hero-1600.webp"'::jsonb WHERE "key" = 'heroImage' AND "value"::text LIKE '%virgin-in-prayer%';--> statement-breakpoint
DELETE FROM "site_settings" WHERE "key" = 'heroCredit';
