import type { Unit } from "@/db/schema";
import { buildBundle, menuLanguages } from "@/lib/rosary-server";
import { RosaryPlayer } from "@/app/rosary/RosaryPlayer";
import { getViewer } from "@/lib/auth";
import { canRecordFor } from "@/lib/rosary-perms";

/** The rosary for one unit: its members' recordings first, then those above it, then the platform voices. */
export async function RosaryView({ unit }: { unit: Unit }) {
  const [initial, languages, v] = await Promise.all([buildBundle("en", unit), menuLanguages(), getViewer()]);
  const national = unit.level === "national";
  const canRecord = await canRecordFor(v, unit);
  return (
    <div className="bg-gradient-to-b from-mist to-white">
      <div className="container-page max-w-3xl py-4 sm:py-6">
        <RosaryPlayer initial={initial} languages={languages} unit={national ? null : { id: unit.id, name: unit.name, level: unit.level }}
          recordHref={canRecord ? `/rosary/record${national ? "" : `?unit=${unit.id}`}` : null} />
        <p className="mt-8 text-center text-sm muted">
          Texts in local languages are drafts until checked by a fluent priest or admin.
          {!national && " Recordings by members here are played first; where there are none you hear voices from the diocese or the whole country."}
        </p>
      </div>
    </div>
  );
}
