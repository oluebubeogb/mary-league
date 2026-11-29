import { db, schema } from "@/db";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { DEFAULT_BLOCKED, DEFAULT_WELLBEING } from "./moderation";

export const DEFAULT_SETTINGS = {
  siteName: "Mary League Girls Association of Nigeria",
  shortName: "Mary League Girls",
  tagline: "Growing in faith, purity and service, with Mary our Mother.",
  heroTitle: "Mary League Girls Association of Nigeria",
  heroSubtitle: "One family of girls in every province, diocese and parish, praying the rosary together and serving with joy.",
  heroImage: "/images/mary-hero-1600.webp",
  motto: "",
  footerText: "Mary League Girls Association of Nigeria, a Catholic girls' association. Photos are shared with consent.",
  prayerWallPublic: false,
  strictModeration: true,
  blockedWords: DEFAULT_BLOCKED,
  wellbeingWords: DEFAULT_WELLBEING,
  aiEnabled: true,
  aiMonthlyBudgetUsd: Number(process.env.AI_MONTHLY_BUDGET_USD ?? 20),
  aiCostPerSecondUsd: 0.0014,
  models: {
    moderation: "meta/meta-llama-3-8b-instruct",
    translate: "meta/meta-llama-3-70b-instruct",
    altText: "yorickvp/llava-13b",
    /** Optional AI answer above search results (built only from results the searcher can see). */
    search: "meta/meta-llama-3-70b-instruct",
    tts: { en: "", ig: "", yo: "", ha: "" } as Record<string, string>,
  },
  lastBackupAt: null as string | null,
};
export type Settings = typeof DEFAULT_SETTINGS;

export const getSettings = cache(async (): Promise<Settings> => {
  try {
    const rows = await db.select().from(schema.siteSettings);
    const s: Record<string, unknown> = { ...DEFAULT_SETTINGS };
    for (const r of rows) s[r.key] = r.value;
    const out = s as Settings;
    // Older installs may still point at the removed painting.
    if (typeof out.heroImage !== "string" || out.heroImage.includes("virgin-in-prayer")) out.heroImage = DEFAULT_SETTINGS.heroImage;
    out.models = { ...DEFAULT_SETTINGS.models, ...(out.models ?? {}), tts: { ...DEFAULT_SETTINGS.models.tts, ...(out.models?.tts ?? {}) } };
    return out;
  } catch {
    return { ...DEFAULT_SETTINGS, models: { ...DEFAULT_SETTINGS.models, tts: { ...DEFAULT_SETTINGS.models.tts } } };
  }
});

export async function setSetting(key: keyof Settings, value: unknown, by?: string) {
  await db.insert(schema.siteSettings).values({ key, value: value as object, updatedBy: by ?? null })
    .onConflictDoUpdate({ target: schema.siteSettings.key, set: { value: value as object, updatedBy: by ?? null, updatedAt: new Date() } });
}

export async function getSettingRaw(key: string) {
  const [r] = await db.select().from(schema.siteSettings).where(eq(schema.siteSettings.key, key));
  return r?.value;
}
