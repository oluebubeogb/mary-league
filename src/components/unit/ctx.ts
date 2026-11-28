import type { Unit } from "@/db/schema";
import type { Viewer } from "@/lib/auth";
import type { Settings } from "@/lib/settings";

export interface Ctx {
  unit: Unit; chain: Unit[]; url: string; viewer: Viewer | null; canManage: boolean; settings: Settings;
  rest: string[]; sp: Record<string, string | string[] | undefined>;
  /** From the header filter: include units below this one (default) or only this level. */
  below: boolean;
}
export const spGet = (sp: Ctx["sp"], k: string) => { const v = sp[k]; return Array.isArray(v) ? v[0] : v; };
