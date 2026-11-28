import Link from "next/link";
import { db, schema } from "@/db";
import { eq, inArray } from "drizzle-orm";
import type { Ctx } from "./ctx";
import { getChildren, childUrl, adminCounts } from "@/lib/units";
import { carersFor } from "@/lib/content";
import { canAppointAdmin, canCreateChild, childLevel, requiresAdmin, LEVEL_LABEL } from "@/lib/permissions";
import { mediaUrl } from "@/lib/storage";
import { ActionForm } from "@/components/ActionForm";
import { ImageField } from "@/components/fields";
import { EditPanel } from "@/components/Edit";
import { saveUnitDetailsAction, createChildUnitAction, appointAdminAction, removeAdminAction, saveCarerAction, deleteCarerAction } from "@/app/actions/units";
import type { Carer } from "@/db/schema";
import { AvatarField } from "@/components/fields";
import { UnitAvatar, UserAvatar } from "@/components/ui/Avatar";
import { IconLabel, IconTitle } from "@/components/ui/Label";
import { Church, Link2, Sparkles, Quote, Landmark, ShieldCheck, AtSign, UsersRound, HeartHandshake, Phone, Mail, StickyNote, UserRound, BadgeCheck, Wrench } from "lucide-react";

function VisSelect({ name, value }: { name: string; value: string }) {
  return (
    <select name={name} defaultValue={value} className="input py-1.5 text-sm" aria-label="Who can see this">
      <option value="public">Everyone</option><option value="members">Members only</option><option value="admins">Admins only</option>
    </select>
  );
}

function CarerForm({ unitId, carer, role }: { unitId: string; carer?: Carer; role: "chaplain" | "matron" }) {
  return (
    <ActionForm action={saveCarerAction} className="grid gap-3 sm:grid-cols-2" submit={carer ? "Save" : `Add ${role}`}>
      <input type="hidden" name="unitId" value={unitId} />{carer && <input type="hidden" name="id" value={carer.id} />}<input type="hidden" name="role" value={role} />
      <div><IconLabel htmlFor={`ct-${carer?.id ?? role}`} icon={<BadgeCheck />}>Title</IconLabel><input id={`ct-${carer?.id ?? role}`} name="title" defaultValue={carer?.title ?? (role === "chaplain" ? "Rev. Fr." : "Mrs")} className="input" /></div>
      <div><IconLabel htmlFor={`cn-${carer?.id ?? role}`} icon={<UserRound />}>Name</IconLabel><input id={`cn-${carer?.id ?? role}`} name="name" required defaultValue={carer?.name} className="input" /></div>
      <div><IconLabel htmlFor={`cp-${carer?.id ?? role}`} icon={<Phone />}>Phone</IconLabel><input id={`cp-${carer?.id ?? role}`} name="phone" defaultValue={carer?.phone ?? ""} className="input" /><VisSelect name="visPhone" value={carer?.visibility.phone ?? "members"} /></div>
      <div><IconLabel htmlFor={`ce-${carer?.id ?? role}`} icon={<Mail />}>Email</IconLabel><input id={`ce-${carer?.id ?? role}`} name="email" type="email" defaultValue={carer?.email ?? ""} className="input" /><VisSelect name="visEmail" value={carer?.visibility.email ?? "members"} /></div>
      <div className="sm:col-span-2"><IconLabel htmlFor={`cno-${carer?.id ?? role}`} icon={<StickyNote />}>Short note</IconLabel><input id={`cno-${carer?.id ?? role}`} name="note" defaultValue={carer?.note ?? ""} className="input" placeholder="e.g. Available after Sunday Mass" /><VisSelect name="visNote" value={carer?.visibility.note ?? "public"} /></div>
      <ImageField name="photo" label="Photo (optional)" current={mediaUrl(carer?.photo)} removeName="removePhoto" />
      <div><IconLabel htmlFor={`cl-${carer?.id ?? role}`} icon={<Link2 />} hint="(optional)">Linked account</IconLabel><input id={`cl-${carer?.id ?? role}`} name="linkedUsername" className="input" placeholder="username, if they have one" /><p className="mt-1 text-xs muted">Linked chaplains and matrons get wellbeing alerts for this unit. No account is needed otherwise.</p></div>
    </ActionForm>
  );
}

export async function ManageView({ ctx }: { ctx: Ctx }) {
  const { unit, url, viewer } = ctx;
  const children = await getChildren(unit.id);
  const counts = await adminCounts([unit.id, ...(unit.parentId ? [unit.parentId] : []), ...children.map((c) => c.id)]);
  const admins = await db.select({ ua: schema.unitAdmins, u: schema.users }).from(schema.unitAdmins).innerJoin(schema.users, eq(schema.users.id, schema.unitAdmins.userId)).where(eq(schema.unitAdmins.unitId, unit.id));
  const childAdmins = children.length ? await db.select({ ua: schema.unitAdmins, u: schema.users }).from(schema.unitAdmins).innerJoin(schema.users, eq(schema.users.id, schema.unitAdmins.userId)).where(inArray(schema.unitAdmins.unitId, children.map((c) => c.id))) : [];
  const carers = await carersFor(unit.id);
  const canAppointHere = canAppointAdmin(viewer, unit, counts[unit.parentId ?? ""] ?? 0);
  const create = canCreateChild(viewer, unit);
  const cl = childLevel(unit.level);
  return (
    <div className="container-page max-w-4xl space-y-8 py-8">
      <div className="fade-up flex items-center gap-4"><UnitAvatar unit={unit} size={64} /><IconTitle as="h1" icon={<Wrench />} className="section-title">Manage {unit.name}</IconTitle></div>

      <section className="card reveal p-5" aria-labelledby="det-h">
        <IconTitle id="det-h" icon={<Church />} className="text-xl">Details and pictures</IconTitle>
        <ActionForm action={saveUnitDetailsAction} className="mt-3 grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="unitId" value={unit.id} />
          <div className="sm:col-span-2"><AvatarField name="avatar" removeName="removeAvatar" current={unit.avatarImage} label="Profile picture" fallback={<UnitAvatar unit={{ ...unit, avatarImage: null }} size={80} />} help="Shown in the round circle beside the name everywhere on the site. A photo of the church, the parish logo or the cathedral works well. Without one we show a church emblem." /></div>
          <div><IconLabel htmlFor="u-name" icon={<Church />}>Name</IconLabel><input id="u-name" name="name" defaultValue={unit.name} className="input" /></div>
          {unit.level !== "national" && <div><IconLabel htmlFor="u-slug" icon={<Link2 />}>Web address</IconLabel><div className="flex items-center gap-1"><span className="text-sm muted">…/</span><input id="u-slug" name="slug" defaultValue={unit.slug} className="input" /></div><p className="mt-1 text-xs muted">Old links keep working after a change.</p></div>}
          <div><IconLabel htmlFor="u-patron" icon={<Sparkles />}>Patron saint</IconLabel><input id="u-patron" name="patron" defaultValue={unit.patron ?? ""} className="input" /></div>
          <div><IconLabel htmlFor="u-cath" icon={<Landmark />}>{unit.level === "diocese" ? "Cathedral" : "Church / meeting place"}</IconLabel><input id="u-cath" name="cathedral" defaultValue={unit.cathedral ?? ""} className="input" /></div>
          <div className="sm:col-span-2"><IconLabel htmlFor="u-tag" icon={<Quote />}>Tagline</IconLabel><input id="u-tag" name="tagline" defaultValue={unit.tagline ?? ""} className="input" /></div>
          <ImageField name="cover" label="Cover photo" current={mediaUrl(unit.coverImage)} removeName="removeCover" />
        </ActionForm>
      </section>

      <section className="card reveal p-5" aria-labelledby="adm-h">
        <IconTitle id="adm-h" icon={<ShieldCheck />} className="text-xl">Admins of {unit.shortName ?? unit.name}</IconTitle>
        <p className="text-sm muted">Admins are appointed by the level above. We recommend two admins per unit, at least one an adult.</p>
        <ul className="mt-3 divide-y divide-sky/40">
          {admins.map(({ u }) => (
            <li key={u.id} className="flex items-center gap-3 py-2">
              <UserAvatar src={u.avatarImage} name={u.displayName} size={38} />
              <span>{u.displayName} <span className="muted">@{u.username}</span>{u.isSuperAdmin && <span className="chip-gold ml-2">Super-admin</span>}</span>
              {canAppointHere && !u.isSuperAdmin && (
                <ActionForm action={removeAdminAction} submit="Remove" submitClass="btn-danger btn-sm" className="ml-auto flex items-center gap-2">
                  <input type="hidden" name="unitId" value={unit.id} /><input type="hidden" name="userId" value={u.id} />
                </ActionForm>
              )}
            </li>
          ))}
          {!admins.length && <li className="py-2 text-sm muted">No admin yet.{unit.level === "province" || unit.level === "diocese" ? " Until one is appointed, admins above can act here." : ""}</li>}
        </ul>
        {canAppointHere && (
          <ActionForm action={appointAdminAction} submit="Appoint admin" resetOnSuccess className="mt-3 flex flex-wrap items-end gap-2">
            <input type="hidden" name="unitId" value={unit.id} />
            <div className="flex-1"><IconLabel htmlFor="ap-u" icon={<AtSign />}>Username</IconLabel><input id="ap-u" name="username" required className="input" placeholder="e.g. ada.mlg" /></div>
          </ActionForm>
        )}
      </section>

      {cl && (
        <section className="card reveal p-5" aria-labelledby="ch-h" id="add-child">
          <IconTitle id="ch-h" icon={<UsersRound />} className="text-xl">{LEVEL_LABEL[cl]} units and their admins</IconTitle>
          <ul className="mt-3 divide-y divide-sky/40">
            {children.map((c) => {
              const ca = childAdmins.filter((a) => a.ua.unitId === c.id);
              return (
                <li key={c.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <UnitAvatar unit={c} size={34} /><Link href={childUrl(url, c)} className="font-semibold">{c.name}</Link>
                    {ca.length ? <span className="text-sm muted">{ca.map((a) => `${a.u.displayName} (@${a.u.username})`).join(", ")}</span> : <span className="chip-warn">No admin</span>}
                  </div>
                  {canAppointAdmin(viewer, c, counts[unit.id] ?? 0) && (
                    <ActionForm action={appointAdminAction} submit="Appoint" submitClass="btn-soft btn-sm" resetOnSuccess className="mt-2 flex flex-wrap items-center gap-2">
                      <input type="hidden" name="unitId" value={c.id} />
                      <label className="sr-only" htmlFor={`ap-${c.id}`}>Username for {c.name}</label>
                      <input id={`ap-${c.id}`} name="username" required className="input max-w-xs py-1.5 text-sm" placeholder={`Admin username for ${c.shortName ?? c.name}`} />
                    </ActionForm>
                  )}
                </li>
              );
            })}
            {!children.length && <li className="py-2 text-sm muted">None yet.</li>}
          </ul>
          {create.ok ? (
            <EditPanel label={`Add a ${LEVEL_LABEL[cl].toLowerCase()}`} className="mt-4" open={!children.length}>
              <ActionForm action={createChildUnitAction} submit={`Create ${LEVEL_LABEL[cl].toLowerCase()}`} resetOnSuccess className="grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="parentId" value={unit.id} />
                <div><IconLabel htmlFor="nc-name" icon={<Church />}>Name</IconLabel><input id="nc-name" name="name" required className="input" placeholder={cl === "parish" ? "St Michael's Parish" : cl === "deanery" ? "Aba Central Deanery" : ""} /></div>
                <div><IconLabel htmlFor="nc-slug" icon={<Link2 />} hint="(optional)">Web address</IconLabel><input id="nc-slug" name="slug" className="input" placeholder="made from the name" /></div>
                <div><IconLabel htmlFor="nc-patron" icon={<Sparkles />}>Patron saint</IconLabel><input id="nc-patron" name="patron" className="input" /></div>
                <div><IconLabel htmlFor="nc-admin" icon={<AtSign />} hint={requiresAdmin(cl) ? "(required)" : "(optional)"}>Admin username</IconLabel><input id="nc-admin" name="adminUsername" required={requiresAdmin(cl)} className="input" /></div>
                {requiresAdmin(cl) && <p className="text-xs muted sm:col-span-2">A {cl} can&apos;t exist without an admin. She must already have an account; naming her verifies her.</p>}
              </ActionForm>
            </EditPanel>
          ) : <p className="mt-3 text-sm muted">{create.reason}</p>}
        </section>
      )}

      <section className="card reveal p-5" aria-labelledby="car-h">
        <IconTitle id="car-h" icon={<HeartHandshake />} className="text-xl">Chaplain and Matron (optional)</IconTitle>
        <p className="text-sm muted">They don&apos;t need an account. Choose who can see each contact detail.</p>
        <div className="mt-3 space-y-3">
          {carers.map((c) => (
            <EditPanel key={c.id} label={`${c.role === "chaplain" ? "Chaplain" : "Matron"}: ${[c.title, c.name].filter(Boolean).join(" ")}`}>
              <CarerForm unitId={unit.id} carer={c} role={c.role} />
              <form action={deleteCarerAction} className="mt-3"><input type="hidden" name="unitId" value={unit.id} /><input type="hidden" name="id" value={c.id} /><button className="btn-danger btn-sm">Remove</button></form>
            </EditPanel>
          ))}
          {!carers.some((c) => c.role === "chaplain") && <EditPanel label="Add chaplain"><CarerForm unitId={unit.id} role="chaplain" /></EditPanel>}
          {!carers.some((c) => c.role === "matron") && <EditPanel label="Add matron"><CarerForm unitId={unit.id} role="matron" /></EditPanel>}
        </div>
      </section>
    </div>
  );
}
