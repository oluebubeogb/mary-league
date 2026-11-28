import { Newspaper, Megaphone, CalendarHeart, BellRing, Images, Flower2, MailCheck, Zap, Inbox, BellOff, MailWarning, MessagesSquare } from "lucide-react";
import { ActionForm } from "@/components/ActionForm";
import { IconTitle } from "@/components/ui/Label";
import { saveEmailPrefsAction } from "@/app/actions/email";
import { PREF_KEYS, PREF_LABELS, type Prefs } from "@/lib/mail";

const ICONS = { news: Newspaper, announcements: Megaphone, groupAnnouncements: MessagesSquare, events: CalendarHeart, reminders: BellRing, albums: Images, rosary: Flower2 };
const MODES = [
  { v: "instant", label: "Instant", Icon: Zap },
  { v: "digest", label: "Daily digest", Icon: Inbox },
  { v: "off", label: "Off", Icon: BellOff },
] as const;

/** Account → Email updates: per-type instant / daily digest / off, plus a master switch. Works without JS. */
export function EmailPrefs({ prefs, email }: { prefs: Prefs; email: string | null }) {
  return (
    <section id="email" className="card reveal scroll-mt-24 p-5" aria-labelledby="e-h">
      <IconTitle id="e-h" icon={<MailCheck />} className="text-xl">Email updates</IconTitle>
      {email ? <p className="mt-1 text-sm muted">Sent to <strong className="text-navy">{email}</strong> when something is posted in your parish, deanery, diocese, province or nationally. Digests arrive at 6 pm (WAT).</p>
        : <p className="mt-2 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900"><MailWarning className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />Add an email in your profile above to get these updates.</p>}
      <ActionForm action={saveEmailPrefsAction} submit="Save email preferences" className="mt-4 space-y-3">
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl bg-mist px-4 py-3">
          <span className="font-semibold">Send me activity emails</span>
          <input type="checkbox" name="allOn" defaultChecked={!prefs.allOff} className="switch" />
        </label>
        <ul className="divide-y divide-sky/40">
          {PREF_KEYS.map((k) => {
            const Icon = ICONS[k];
            return (
              <li key={k} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
                <span className="flex min-w-0 items-center gap-3">
                  <span className="icon-bubble" aria-hidden="true"><Icon /></span>
                  <span><span className="block font-semibold">{PREF_LABELS[k].label}</span><span className="block text-xs muted">{PREF_LABELS[k].hint}</span></span>
                </span>
                <fieldset className="mode-group" aria-label={`${PREF_LABELS[k].label} emails`}>
                  {MODES.map(({ v, label, Icon: M }) => (
                    <label key={v} className="mode-opt" title={label}>
                      <input type="radio" name={k} value={v} defaultChecked={prefs[k] === v} />
                      <span><M aria-hidden="true" />{label}</span>
                    </label>
                  ))}
                </fieldset>
              </li>
            );
          })}
        </ul>
        <p className="text-xs muted">Security emails (password resets and changes) are always sent.</p>
      </ActionForm>
    </section>
  );
}
