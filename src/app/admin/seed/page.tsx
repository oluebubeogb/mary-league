import Link from "next/link";
import { requireEnvSuperPage } from "@/lib/admin-page";
import { demoSeedStatus } from "@/lib/seed-demo";
import { SEED_PASSWORD } from "@/seed/demo-data";
import { SeedControls } from "./SeedControls";
import { CircleCheck, CircleDashed, CircleDot, DatabaseZap } from "lucide-react";
import { PageHeading } from "@/components/ui/PageHeading";

export const metadata = { title: "Demo content · Admin" };

const STATE = {
  "not-loaded": { label: "Not loaded", icon: <CircleDashed className="h-5 w-5" aria-hidden="true" />, cls: "bg-mist text-navy" },
  partial: { label: "Partly loaded", icon: <CircleDot className="h-5 w-5" aria-hidden="true" />, cls: "bg-gold/20 text-navy" },
  loaded: { label: "Loaded", icon: <CircleCheck className="h-5 w-5" aria-hidden="true" />, cls: "bg-green-50 text-green-800" },
} as const;

export default async function SeedPage() {
  const v = await requireEnvSuperPage("/admin/seed"); if (!v) return null;
  const st = await demoSeedStatus();
  const s = STATE[st.state];
  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <PageHeading icon={<DatabaseZap />}>Demo content</PageHeading>
        <p className="mt-1 muted">Fill the site with realistic sample content so you can see how it looks and try the admin tools. Only you, as an env super-admin, can see this page.</p>
      </div>

      <section className="card p-5" aria-labelledby="seed-status-h">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="seed-status-h" className="font-serif text-xl font-semibold">Status</h2>
          <span data-testid="seed-state" data-state={st.state} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ${s.cls}`}>{s.icon}{s.label}</span>
        </div>
        {st.state !== "not-loaded" && (
          <dl data-testid="seed-counts" className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {Object.entries(st.counts).map(([k, n]) => (
              <div key={k} className="rounded-xl bg-mist p-3"><dt className="text-xs muted">{k}</dt><dd className="text-xl font-semibold text-navy">{n}</dd></div>
            ))}
          </dl>
        )}
        <p className="mt-4 text-sm">Fills <strong>the national page</strong>, <strong>Owerri Ecclesiastical Province</strong> and <strong>Diocese of Umuahia</strong>, plus a sample deanery and two parishes in Umuahia: news, events, photo albums, prayer requests, a chaplain and matron, unit pictures and an Igbo (Umuahia) rosary dialect. All names are invented. Photos come from Wikimedia Commons (credits in <code>public/seed/CREDITS.md</code>).</p>
        <div className="mt-4"><SeedControls state={st.state} /></div>
      </section>

      <section className="card p-5" aria-labelledby="seed-accounts-h">
        <h2 id="seed-accounts-h" className="font-serif text-xl font-semibold">Demo accounts</h2>
        <p className="mt-1 text-sm muted">Sign in with the username or the email. Password for all of them: <code className="rounded bg-mist px-1.5 py-0.5 font-mono">{SEED_PASSWORD}</code>. {st.state === "not-loaded" ? "They are created when you load the demo content." : "Admins can manage their own unit and the units below it."}</p>
        {st.users.length > 0 && (
          <div className="mt-3 overflow-x-auto">
            <table data-testid="seed-accounts" className="w-full text-left text-sm">
              <thead><tr className="border-b border-sky"><th className="py-2 pr-3">Username</th><th className="pr-3">Email</th><th className="pr-3">Role</th><th>Unit</th></tr></thead>
              <tbody>{st.users.map((u) => <tr key={u.username} className="border-b border-sky/30"><td className="py-2 pr-3 font-mono">{u.username}</td><td className="pr-3">{u.email}</td><td className="pr-3">{u.role}</td><td>{u.unit}</td></tr>)}</tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card p-5" aria-labelledby="seed-units-h">
        <h2 id="seed-units-h" className="font-serif text-xl font-semibold">Where to look</h2>
        <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
          <li><Link href="/">National home</Link></li>
          <li><Link href="/owerri-province">Owerri Ecclesiastical Province</Link></li>
          <li><Link href="/umuahia-diocese">Diocese of Umuahia</Link></li>
          <li><Link href="/umuahia-diocese/umuahia-urban-deanery/mater-dei-cathedral-parish">Mater Dei Cathedral Parish</Link></li>
        </ul>
        <p className="mt-3 text-xs muted">Remove deletes exactly what the demo created (accounts, units it made, content, photos and files). Anything the demo only filled in on an existing unit, such as a picture or tagline, goes back to how it was.</p>
      </section>
    </div>
  );
}
