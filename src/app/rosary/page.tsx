import { buildBundle } from "@/lib/rosary-server";
import { RosaryPlayer } from "./RosaryPlayer";
import Link from "next/link";
import { getViewer } from "@/lib/auth";
import { canContribute } from "@/lib/permissions";

export const metadata = { title: "Pray the rosary", description: "The Holy Rosary in English, Igbo, Yoruba and Hausa, with audio. Works offline." };

export default async function RosaryPage() {
  const [initial, v] = await Promise.all([buildBundle("en"), getViewer()]);
  return (
    <div className="bg-gradient-to-b from-mist to-white">
      <div className="container-page max-w-3xl py-6">
        <RosaryPlayer initial={initial} />
        <p className="mt-8 text-center text-sm muted">
          Igbo, Yoruba and Hausa texts are drafts until checked by a fluent priest or admin.
          {v && canContribute(v.user) && <> Can you read a prayer aloud in your language? <Link href="/rosary/record">Record your voice</Link>.</>}
        </p>
      </div>
    </div>
  );
}
