import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { canContribute } from "@/lib/permissions";
import { buildBundle } from "@/lib/rosary-server";
import { LANGUAGES } from "@/lib/rosary";
import { Recorder } from "./Recorder";

export const metadata = { title: "Record a prayer" };

export default async function RecordPage() {
  const v = await getViewer();
  if (!v) redirect("/login?next=/rosary/record");
  if (!canContribute(v.user)) redirect("/account");
  const bundles = await Promise.all(LANGUAGES.map((l) => buildBundle(l.code)));
  const texts = Object.fromEntries(bundles.map((b) => [b.language, Object.values(b.texts).map((t) => ({ key: t.key, title: t.title, text: t.text, hasAudio: !!b.audio[t.key] }))]));
  return (
    <div className="container-page max-w-2xl py-8">
      <h1 className="section-title">Lend your voice to the rosary</h1>
      <p className="mt-2 muted">Read one prayer at a time in a quiet place. A national admin listens before it is used. You are credited by first name only.</p>
      <Recorder texts={texts} />
    </div>
  );
}
