"use server";
import { refresh } from "next/cache";
import { attempt, requireEnvSuper, type ActionState } from "@/lib/guard";
import { loadDemoSeed, removeDemoSeed } from "@/lib/seed-demo";

/** Demo content: env super-admins only (live SUPER_ADMIN_USERNAME check on every call). */
export async function loadSeedAction(): Promise<ActionState> {
  return attempt(async () => {
    const v = await requireEnvSuper();
    const r = await loadDemoSeed(v.id);
    refresh();
    return { ok: true, message: r.message };
  });
}

export async function removeSeedAction(): Promise<ActionState> {
  return attempt(async () => {
    const v = await requireEnvSuper();
    const r = await removeDemoSeed(v.id);
    refresh();
    return { ok: true, message: r.message + (r.kept?.length ? " " + r.kept.join(" ") : "") };
  });
}
