# Mary League Girls of Nigeria

The website and installable app (PWA) for the Mary League Girls of Nigeria. It covers the national body, every ecclesiastical province and diocese, and drills down to deaneries, parishes and stations.

- **Every unit gets its own pages at a clean address:** home, about/history/patron, news, events calendar, photo galleries, prayer requests, and Chaplain and Matron details.
  - Examples: `/owerri-province`, `/aba-diocese`, `/aba-diocese/aba-central-deanery/st-michael-parish/st-jude-station`.
  - A unit can also be reached by its short address, e.g. `/st-jude-station`, which redirects to the full path.
- **Admins edit content in the app.** Text, hero images, news, events, galleries, rosary texts and audio, interests, site settings, chaplains and matrons are all edited through the site; the code only holds seed defaults.
- **Rosary player in English, Igbo, Yoruba and Hausa:**
  - Mysteries follow the day of the week, with bead-by-bead progress.
  - Each prayer has text and audio in each language.
  - It works offline once saved.
- **Self sign-up through a short chat:**
  - Year of birth is asked and kept private.
  - Under-18s get safer defaults, and their posts are reviewed first.
  - There are no public member profiles.
- **Admins appoint the admins one level below them.** Membership requests go to the parish admins, and move up a level when the parish has no admin or after 7 days without action.
- **Optional AI via Replicate:** moderation flags, translation drafts, photo alt text and text-to-speech drafts. A person always approves, and the site works fully without it.

## Stack

| Part | Choice |
| --- | --- |
| Web | Next.js 16 (App Router, server actions), React 19, TypeScript, Tailwind CSS 4 |
| Data | PostgreSQL 16 + Drizzle ORM (migrations in `drizzle/`) |
| Jobs | Redis 7 + BullMQ, with a separate **worker** process (`src/worker`) for image variants, audio normalisation, AI jobs and hourly approval escalation |
| Media | Local disk volume (default), or any S3-compatible store (`STORAGE_DRIVER=s3`) |
| Images | sharp: WebP 480/1200/2048 px, EXIF/GPS removed, blur placeholder |
| Audio | ffmpeg: silence trim, loudness normalised to -16 LUFS, AAC 64k (`.m4a`) + Opus 48k (`.ogg`) |
| Auth | Username + password (argon2id), HTTP-only session cookie, rate-limited |
| PWA | `public/sw.js` + `src/app/manifest.ts` |

## Run locally

Requirements: Node 24, PostgreSQL 16+, Redis 7, and ffmpeg (for audio).

```bash
cp .env.example .env     # then set DATABASE_URL, REDIS_URL, APP_URL=http://localhost:3000, SUPER_ADMIN_PASSWORD
npm install
npm run db:migrate       # create tables
npm run db:seed          # national + 9 provinces + 59 dioceses, pages, interests, rosary texts, feasts, super-admin
npm run db:seed:demo     # optional local sample data (deanery, parish, station, users with password demo-password-123)
npm run dev              # http://localhost:3000
npm run worker           # in a second terminal
```

Without Redis, background jobs run inline in the web process. That is fine for development, but use the worker in production.

### Tests

```bash
npm test                         # unit tests + database integration tests (needs DATABASE_URL; SKIP_DB_TESTS=1 to skip)
npm run build && npm start       # then, with the worker running and the demo seed loaded:
node scripts/e2e.mjs             # browser walkthrough + screenshots into /workspace/maryleague-shots
node scripts/e2e-audio.mjs       # recording -> processing -> approval -> rosary bundle
node scripts/e2e-offline.mjs     # service worker: offline rosary, cached pages, offline fallback
```

The browser scripts use Playwright with the installed Google Chrome (`channel: "chrome"`).

## Deploy on Coolify (VPS)

1. **DNS.** Add an `A` record for `mary.beuden.com.ng` pointing at the VPS IP (plus an `AAAA` record if the VPS has IPv6).
2. **Create the resource.** In Coolify: *Project → New → Resource → Docker Compose* (from your Git repository). Use `docker-compose.yml` from the repo root and the build pack *Docker Compose*.
3. **Set the domain.** On the `web` service, set the domain to `https://mary.beuden.com.ng:3000` (Coolify routes 443 to the container's port 3000 and issues the TLS certificate). Leave the other services without domains.
4. **Set environment variables** (*Environment Variables* tab). See `.env.example`.
   - Required:
     - `POSTGRES_PASSWORD`: a long random value.
     - `APP_URL=https://mary.beuden.com.ng`
     - `SUPER_ADMIN_USERNAME=oluebube`
   - `SUPER_ADMIN_PASSWORD`: a strong temporary password. Change it after the first sign-in at */account*, then remove it from Coolify. Alternatively, leave it empty and sign up as `oluebube` first; that sign-up becomes the super-admin.
   - Optional: `REPLICATE_API_TOKEN`, `AI_MONTHLY_BUDGET_USD` (default 20), `STORAGE_DRIVER` + `S3_*`.
5. **Deploy.**
   - The `web` container runs migrations and the idempotent seed on every start, then serves on port 3000. Its health check is `/api/health`.
   - The `worker` starts after `web` is healthy.
6. **Check:**
   - `https://mary.beuden.com.ng/api/health` should return `{"ok":true,"db":true,...}`.
   - Sign in as `oluebube`, open **Admin**, and appoint the first province and diocese admins from each unit's **Manage** tab.

Local check of the compose file: `docker compose --env-file .env up -d --build` (publish port 3000 with an override file if you want to reach it outside Coolify).

Updates: push to the repository and press *Redeploy*. Migrations run automatically.

Sizing: a 2 vCPU / 4 GB VPS is comfortable. Postgres, Redis, web and worker together use about 1 GB at rest.

### Media storage

The default `STORAGE_DRIVER=local` keeps all photos and recordings on the `media` Docker volume, which the web and worker containers share. This is the simplest choice for a single VPS and is easy to back up.

To use S3-compatible object storage instead (Cloudflare R2, Backblaze B2, or a self-hosted Garage/SeaweedFS), set:

- `STORAGE_DRIVER=s3`
- `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_REGION`

Media is always served through the app at `/media/...`, so the bucket can stay private.

> MinIO is not included. Its community edition is no longer published as a Docker image (removed from Docker Hub in September 2026) and no longer receives security fixes.

## Backups (manual runbook)

Back up **weekly**, and before every upgrade. Keep the **last 4 weekly copies**, with at least one copy off the VPS (your laptop, Google Drive, etc.).

On the VPS (find container names with `docker ps | grep maryleague`):

```bash
cd /root/maryleague-backups && STAMP=$(date +%F)
# 1. Database
docker exec <postgres-container> pg_dump -U maryleague -d maryleague -Fc > db-$STAMP.dump
# 2. Media (local driver): photos + rosary audio
docker run --rm -v <project>_media:/media -v "$PWD":/out alpine tar czf /out/media-$STAMP.tgz -C /media .
#    (S3 driver instead: rclone sync r2:<bucket> ./media-$STAMP)
# 3. Keep the 4 newest of each
ls -1t db-*.dump | tail -n +5 | xargs -r rm; ls -1t media-*.tgz | tail -n +5 | xargs -r rm
# 4. Copy off the server (from your computer)
#    scp root@<vps>:/root/maryleague-backups/*-$STAMP.* ~/MaryLeagueBackups/
```

Then, in the site, go to **Admin → Dashboard → "Backup taken on"**, pick the date and press *Record backup*. The dashboard warns when the last recorded backup is more than 8 days old.

**Monthly restore test:** restore into a scratch database and check that the row counts look right.

```bash
docker exec <postgres-container> createdb -U maryleague restore_test
docker exec -i <postgres-container> pg_restore -U maryleague -d restore_test < db-$STAMP.dump
docker exec <postgres-container> psql -U maryleague -d restore_test -c "select count(*) from units; select count(*) from users;"
docker exec <postgres-container> dropdb -U maryleague restore_test
```

**Full restore after a disaster:**

1. Stop `web` and `worker`.
2. Restore the database: `pg_restore --clean --if-exists -d maryleague`.
3. Restore the media: `tar xzf media-…tgz` into the `media` volume.
4. Start the services again.

## AI (Replicate)

AI is off until `REPLICATE_API_TOKEN` is set. It runs only in the worker. Every output is a **draft** that a person approves.

| Feature | Default model (change in *Admin → Settings*) |
| --- | --- |
| Moderation flags on comments and prayer requests | `meta/meta-llama-3-8b-instruct` |
| Translation drafts for rosary texts (ig/yo/ha) | `meta/meta-llama-3-70b-instruct` |
| Photo alt text drafts | `yorickvp/llava-13b` |
| Text-to-speech fallback audio | *empty*: set a TTS model per language in Admin → Settings → AI models |

How AI use is controlled:

- **Spending:** estimated from prediction time and capped by `AI_MONTHLY_BUDGET_USD` (default $20). Admins get a warning at 80%, and AI pauses at 100%.
- **Repeat requests** reuse earlier results, so they are not billed twice.
- **When AI is unavailable**, posts fall back to keyword checks and human review.

## Roles and rules (summary)

- **Super-admin** (`SUPER_ADMIN_USERNAME`):
  - Appoints national and province admins.
  - Is the only one who adds provinces and dioceses.
  - Edits site settings.
- **Admins at each level** appoint the admins of the level directly below. If a level is empty, the admin above can fill it.
- **Deaneries, parishes and stations** cannot be created without naming their admin, and their last admin cannot be removed without a replacement.
- **Visibility:**
  - Anonymous visitors and members waiting for approval can view public pages.
  - Only **verified** members can comment, post prayer requests, suggest photos or record audio.
- **Memberships:** a member can belong to several parishes, with one primary. The parish admin approves, with escalation as described above.
- **Chaplain and Matron** are optional at every level, and each contact field has its own visibility setting (public / members / admins). Linking either to an account sends them wellbeing alerts.

## Project layout

```
src/app/[[...path]]   unit pages (catch-all resolver for the hierarchy)
src/app/admin         admin console (approvals, moderation, rosary, AI, settings, users, audit)
src/app/actions       server actions (all permission checks happen here)
src/lib               permissions, approval routing, moderation, storage, AI, rosary logic
src/worker            BullMQ worker and jobs
src/seed              units.json (provinces/dioceses), rosary texts, seed scripts
tests                 vitest unit + integration tests
```
