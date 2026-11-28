import { db, schema } from "@/db";
import { and, eq } from "drizzle-orm";
import { getRoot } from "@/lib/units";
import { getViewer } from "@/lib/auth";
import { canManageUnit } from "@/lib/permissions";
import { renderMarkdown } from "@/lib/markdown";
import { EditPanel } from "@/components/Edit";
import { ActionForm } from "@/components/ActionForm";
import { MarkdownField } from "@/components/fields";
import { savePageAction } from "@/app/actions/units";
import { Heading as LiHeading } from "lucide-react";

export const metadata = { title: "Privacy and safeguarding" };

const DEFAULT = `**Who we are.** The Mary League Girls Association of Nigeria website is run by the national executive of the association.

**What we keep.** Your first name, username, year of birth (private, used only to set safety settings), your parish memberships, and anything you post. Email and phone are optional.

**What others see.** Only your first name and parish. There are no public profiles, member lists or private messages. Contact details of members are never shown.

**Keeping everyone safe.** Every comment and prayer request is checked (keyword list and, when switched on, an AI safety check) before it appears. Posts by members under 18, and anything flagged, wait for an admin. Three reports hide an item until it is reviewed. Wellbeing concerns are passed to the unit's admins, chaplain and matron.

**Photos.** Uploaders confirm consent. Location data is removed. Admins approve every photo. Ask any admin to take a photo down and it will be removed within 48 hours.

**AI.** When enabled, short texts or photos (never names or contact details) are sent to Replicate for safety checks, alt text and draft translations. AI never publishes anything on its own.

**Your rights.** Under the Nigeria Data Protection Act 2023 you can ask to see, correct or delete your data. Speak to your parish admin or the national admins.`;

export default async function Privacy() {
  const root = await getRoot();
  const [page] = await db.select().from(schema.pages).where(and(eq(schema.pages.unitId, root.id), eq(schema.pages.kind, "privacy")));
  const v = await getViewer();
  return (
    <div className="container-page max-w-3xl py-10">
      <h1 className="text-3xl font-semibold">{page?.title ?? "Privacy and safeguarding"}</h1>
      <div className="prose-mlg mt-4" dangerouslySetInnerHTML={{ __html: renderMarkdown(page?.body ?? DEFAULT) }} />
      {canManageUnit(v, root) && (
        <EditPanel label="Edit this page" className="mt-8">
          <ActionForm action={savePageAction}>
            <input type="hidden" name="unitId" value={root.id} /><input type="hidden" name="kind" value="privacy" />
            <div><label className="label icon-label" htmlFor="pt"><span className="icon-chip" aria-hidden="true"><LiHeading /></span>Title</label><input id="pt" name="title" defaultValue={page?.title ?? "Privacy and safeguarding"} className="input" /></div>
            <MarkdownField name="body" defaultValue={page?.body ?? DEFAULT} rows={18} />
          </ActionForm>
        </EditPanel>
      )}
    </div>
  );
}
