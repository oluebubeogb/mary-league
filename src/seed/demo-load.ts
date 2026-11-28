/** `npm run seed:demo`: load the realistic demo content (idempotent). `npm run seed:demo:remove` removes exactly what it created. */
import { sql } from "@/db";
import { loadDemoSeed, removeDemoSeed, demoSeedStatus } from "@/lib/seed-demo";
import { SEED_PASSWORD } from "@/seed/demo-data";

const mode = process.argv[2] === "remove" ? "remove" : process.argv[2] === "status" ? "status" : "load";
try {
  const r = mode === "remove" ? await removeDemoSeed(null) : mode === "status" ? { message: "", status: await demoSeedStatus() } : await loadDemoSeed(null);
  if (r.message) console.log(`[seed:demo] ${r.message}`);
  console.log(`[seed:demo] state: ${r.status.state}`);
  for (const [k, v] of Object.entries(r.status.counts)) if (v) console.log(`  ${k}: ${v}`);
  if (mode === "load" && r.status.users.length) {
    console.log(`\nSeed accounts (password ${SEED_PASSWORD}):`);
    for (const u of r.status.users) console.log(`  ${u.username.padEnd(14)} ${u.email.padEnd(40)} ${u.role} · ${u.unit}`);
  }
  if ("kept" in r && r.kept?.length) for (const k of r.kept) console.log(`  kept: ${k}`);
} catch (e) {
  console.error(`[seed:demo] ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
