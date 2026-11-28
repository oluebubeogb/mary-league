// Renders every email template to HTML files for previews/screenshots (uses real demo content where available).
// Usage: APP_URL=http://localhost:3100 npx tsx scripts/render-emails.tsx <outDir> [relayCoverKey] [albumPhotoKey]
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { activityEmail, digestEmail, passwordChangedEmail, resetLinkEmail, testEmail, welcomeEmail, type Footer, type ActivityItem } from "../src/lib/mail/templates";

const app = (process.env.APP_URL || "http://localhost:3100").replace(/\/$/, "");
const out = process.argv[2] ?? "/tmp/emails"; mkdirSync(out, { recursive: true });
const relay = process.argv[3] ? `${app}/media/${process.argv[3]}?fmt=jpg` : null;
const album = process.argv[4] ? `${app}/media/${process.argv[4]}-md.webp?fmt=jpg` : null;
const activityFoot: Footer = { reason: "You get this because you're a member of St. Theresa's Parish, Umuahia.", prefsUrl: `${app}/account#email`, unsubscribeUrl: `${app}/unsubscribe?t=preview` };
const secFoot = (reason: string): Footer => ({ reason, prefsUrl: `${app}/account#email` });
const inDays = (d: number, h: number) => { const t = new Date(); t.setUTCDate(t.getUTCDate() + d); t.setUTCHours(h - 1, 0, 0, 0); return t; };

const news: ActivityItem = { kind: "news", unitName: "Mary League National", title: "The Rosary Relay: one decade a day for Nigeria", summary: "From this week, Mary League girls everywhere are invited to pray one decade of the rosary each day for our country: for peace, for our schools and for families who are struggling.", url: `${app}/news/1`, imageUrl: relay };
const announcement: ActivityItem = { kind: "announcement", unitName: "Mary League National", title: "Safeguarding first: keeping every girl safe", summary: "Every Mary League girl has the right to feel safe in our meetings and online. This month every unit is asked to go through our simple safeguarding checklist.", url: `${app}/news/2` };
const event: ActivityItem = { kind: "event", unitName: "Diocese of Umuahia", title: "First Saturday rosary and talk", summary: "Bring your rosary and a friend. A short talk on Our Lady of Lourdes follows the rosary.", url: `${app}/umuahia-diocese/events/1`, startsAt: inDays(7, 9), endsAt: inDays(7, 11), venue: "Mater Dei Cathedral hall, Umuahia" };
const reminder: ActivityItem = { ...event, kind: "reminder", startsAt: inDays(1, 9), endsAt: inDays(1, 11) };
const albumItem: ActivityItem = { kind: "album", unitName: "Owerri Ecclesiastical Province", title: "Candlelight and procession", summary: "Photos from our evening procession and candlelight rosary.", url: `${app}/owerri-province/gallery/1`, imageUrl: album, photoCount: 12 };
const rosary: ActivityItem = { kind: "rosary", unitName: "Diocese of Umuahia", title: "Igbo rosary: a new voice by Chiamaka", summary: "A sister has recorded the “Hail Mary” prayer. Pray along with her voice.", url: `${app}/umuahia-diocese/rosary` };

const all = {
  "01-welcome": welcomeEmail(app, { name: "Adaeze", username: "adaeze.mlg", pending: true, footer: secFoot("You get this because you just created a Mary League account.") }),
  "02-reset-link": resetLinkEmail(app, { name: "Adaeze", url: `${app}/reset-password?token=preview-token-preview-token-preview`, minutes: 45, footer: secFoot("You get this because someone asked to reset the password for your account.") }),
  "03-password-changed": passwordChangedEmail(app, { name: "Adaeze", when: new Date(), method: "phone", footer: secFoot("Security notices are always sent to keep your account safe.") }),
  "04-news": activityEmail(app, { name: "Adaeze", item: news, footer: activityFoot }),
  "05-announcement": activityEmail(app, { name: "Adaeze", item: announcement, footer: activityFoot }),
  "06-new-event": activityEmail(app, { name: "Adaeze", item: event, footer: activityFoot }),
  "07-event-reminder": activityEmail(app, { name: "Adaeze", item: reminder, footer: activityFoot }),
  "08-new-photos": activityEmail(app, { name: "Adaeze", item: albumItem, footer: activityFoot }),
  "09-rosary-voice": activityEmail(app, { name: "Adaeze", item: rosary, footer: activityFoot }),
  "10-daily-digest": digestEmail(app, { name: "Adaeze", items: [announcement, news, event, albumItem, rosary], footer: { ...activityFoot, reason: "You get this daily digest because you chose it in your email preferences." } }),
  "11-test": testEmail(app, { to: "oluebube@example.com", when: new Date(), transport: "SMTP smtp.zoho.com:587", footer: secFoot("You asked for this test from the admin settings.") }),
};
for (const [name, m] of Object.entries(all)) {
  writeFileSync(path.join(out, `${name}.html`), m.html);
  writeFileSync(path.join(out, `${name}.txt`), `Subject: ${m.subject}\nPreheader: ${m.preheader}\n\n${m.text}`);
}
console.log(Object.keys(all).length, "emails rendered to", out);
