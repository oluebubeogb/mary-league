/**
 * Email templates: table-based, inline CSS, 600px, mobile and dark-mode friendly, with a plain-text twin.
 * Pure functions (no database), so they can be rendered in tests and previews.
 */
import { fmtDate, fmtTime, fmtDateTime } from "@/lib/format";

export type Rendered = { subject: string; html: string; text: string; preheader: string };
export type Footer = { reason: string; prefsUrl: string; unsubscribeUrl?: string | null; transactional?: boolean };

const C = { navy: "#1B2A41", marian: "#2F62B0", marianDark: "#234C8C", mist: "#EEF4FB", powder: "#BBD3EE", sky: "#A9C8E8", gold: "#C9A227", muted: "#5B6B82" };
const SERIF = "'Lora', Georgia, 'Times New Roman', serif";
const SANS = "'Nunito', 'Segoe UI', Helvetica, Arial, sans-serif";
export const ASSOCIATION = "Mary League Girls Association of Nigeria";

export const esc = (s: string | null | undefined) => (s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const abs = (app: string, p: string) => (/^https?:\/\//.test(p) ? p : `${app.replace(/\/$/, "")}${p.startsWith("/") ? "" : "/"}${p}`);
export const asset = (app: string, name: string) => abs(app, `/email/${name}`);

// ---------- building blocks ----------
export function h1(text: string) {
  return `<h1 class="h1 t-head" style="margin:0 0 12px;font-family:${SERIF};font-size:30px;line-height:1.25;font-weight:600;color:${C.navy};">${text}</h1>`;
}
export function para(html: string, opts: { muted?: boolean; size?: number; center?: boolean } = {}) {
  return `<p class="${opts.muted ? "t-muted" : "t-body"}" style="margin:0 0 16px;font-family:${SANS};font-size:${opts.size ?? 16}px;line-height:1.65;color:${opts.muted ? C.muted : C.navy};${opts.center ? "text-align:center;" : ""}">${html}</p>`;
}
export function button(href: string, label: string, opts: { secondary?: boolean; center?: boolean } = {}) {
  const bg = opts.secondary ? C.mist : C.marian; const fg = opts.secondary ? C.marian : "#ffffff";
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" ${opts.center ? 'align="center"' : ""} style="margin:8px ${opts.center ? "auto" : "0"} 8px;"><tr><td class="${opts.secondary ? "btn2" : "btn"}" bgcolor="${bg}" style="border-radius:999px;background:${bg};${opts.secondary ? "" : "box-shadow:0 6px 16px rgba(47,98,176,.28);"}">
<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" href="${esc(href)}" style="height:48px;v-text-anchor:middle;width:260px;" arcsize="50%" fillcolor="${bg}" stroke="f"><center style="color:${fg};font-family:Arial;font-size:16px;font-weight:bold;">${label}</center></v:roundrect><![endif]-->
<!--[if !mso]><!--><a href="${esc(href)}" style="display:inline-block;padding:14px 30px;font-family:${SANS};font-size:16px;font-weight:700;line-height:20px;color:${fg};text-decoration:none;border-radius:999px;">${label}</a><!--<![endif]-->
</td></tr></table>`;
}
export function iconRow(app: string, icon: string, title: string, textHtml: string, href?: string) {
  const t = href ? `<a href="${esc(href)}" style="color:${C.navy};text-decoration:none;">${title}</a>` : title;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 14px;"><tr>
<td width="56" valign="top" style="padding:2px 14px 0 0;"><img src="${asset(app, `icon-${icon}.png`)}" width="44" height="44" alt="" style="display:block;border:0;border-radius:14px;"></td>
<td valign="top"><p class="t-head" style="margin:0 0 2px;font-family:${SERIF};font-size:18px;font-weight:600;color:${C.navy};">${t}</p>
<p class="t-muted" style="margin:0;font-family:${SANS};font-size:15px;line-height:1.55;color:${C.muted};">${textHtml}</p></td></tr></table>`;
}
export function badge(app: string, icon: string, label: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 14px;"><tr><td class="chip" style="background:${C.mist};border-radius:999px;padding:5px 12px 5px 6px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding-right:6px;"><img src="${asset(app, `icon-${icon}.png`)}" width="22" height="22" alt="" style="display:block;border:0;border-radius:8px;"></td>
<td style="font-family:${SANS};font-size:13px;font-weight:700;color:${C.marian};letter-spacing:.02em;">${label}</td></tr></table></td></tr></table>`;
}
function meta(app: string, icon: string, html: string) {
  return `<tr><td width="28" valign="middle" style="padding:3px 8px 3px 0;"><img src="${asset(app, `icon-${icon}.png`)}" width="20" height="20" alt="" style="display:block;border:0;border-radius:6px;"></td><td class="t-body" style="font-family:${SANS};font-size:15px;color:${C.navy};padding:3px 0;">${html}</td></tr>`;
}
function divider() { return `<div class="hr" style="height:1px;line-height:1px;background:${C.powder};opacity:.7;margin:22px 0;">&nbsp;</div>`; }

/** Full document: header with the rosary logo, optional hero, white card, navy footer. */
export function layout(app: string, o: { preheader: string; title: string; hero?: { src: string; alt: string; href?: string }; body: string; footer: Footer }) {
  const f = o.footer;
  const hero = o.hero ? `<tr><td class="hero" style="padding:0;"><a href="${esc(o.hero.href ?? app)}"><img src="${esc(o.hero.src)}" width="600" alt="${esc(o.hero.alt)}" style="display:block;width:100%;max-width:600px;height:auto;border:0;border-radius:24px 24px 0 0;"></a></td></tr>` : "";
  const links = [`<a href="${esc(f.prefsUrl)}" style="color:#ffffff;text-decoration:underline;">Manage email preferences</a>`];
  if (f.unsubscribeUrl) links.push(`<a href="${esc(f.unsubscribeUrl)}" style="color:#ffffff;text-decoration:underline;">Unsubscribe</a>`);
  return `<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<title>${esc(o.title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Lora:wght@600&family=Nunito:wght@400;700&display=swap" rel="stylesheet">
<style>
  body{margin:0;padding:0;width:100%!important;-webkit-text-size-adjust:100%;}
  img{-ms-interpolation-mode:bicubic;} a{color:${C.marian};}
  @media (max-width:620px){
    .container{width:100%!important;}
    .px{padding-left:22px!important;padding-right:22px!important;}
    .h1{font-size:25px!important;}
    .hero img{border-radius:18px 18px 0 0!important;}
    .stack{display:block!important;width:100%!important;}
    .cover img{height:auto!important;}
  }
  @media (prefers-color-scheme: dark){
    .page{background:#0E1726!important;}
    .card{background:#16233A!important;border-color:#24395C!important;}
    .t-head,.t-head a{color:#F2F6FC!important;} .t-body{color:#DCE6F3!important;} .t-muted{color:#A9BCD6!important;}
    .chip{background:#1E3354!important;} .btn2{background:#1E3354!important;} .btn2 a{color:#CFE0F3!important;}
    .inner{background:#1B2B47!important;border-color:#2A4470!important;}
    .hr{background:#2A4470!important;}
    .brand{color:#F2F6FC!important;}
  }
  [data-ogsc] .page{background:#0E1726!important;} [data-ogsc] .card{background:#16233A!important;}
  [data-ogsc] .t-head, [data-ogsc] .t-head a{color:#F2F6FC!important;} [data-ogsc] .t-body{color:#DCE6F3!important;}
</style>
<!--[if mso]><style>h1,p,td,a{font-family:Georgia,serif!important;}</style><![endif]-->
</head>
<body class="page" style="margin:0;padding:0;background:${C.mist};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(o.preheader)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="page" style="background:${C.mist};">
<tr><td align="center" style="padding:28px 12px 36px;">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" class="container" style="width:600px;max-width:600px;">
    <tr><td style="padding:0 6px 18px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td width="56" valign="middle"><a href="${esc(app)}"><img src="${asset(app, "logo-160.png")}" width="48" height="48" alt="Mary League rosary logo" style="display:block;border:0;border-radius:50%;background:#ffffff;box-shadow:0 2px 8px rgba(47,98,176,.18);"></a></td>
        <td valign="middle" style="padding-left:10px;"><a href="${esc(app)}" class="brand" style="font-family:${SERIF};font-size:19px;font-weight:600;color:${C.navy};text-decoration:none;">Mary League Girls</a><br>
        <span class="t-muted" style="font-family:${SANS};font-size:12px;color:${C.muted};letter-spacing:.08em;text-transform:uppercase;">Association of Nigeria</span></td>
      </tr></table>
    </td></tr>
    <tr><td>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="card" style="background:#ffffff;border:1px solid ${C.powder};border-radius:24px;box-shadow:0 14px 34px rgba(27,42,65,.08);">
        ${hero}
        <tr><td class="px" style="padding:34px 40px 30px;">${o.body}</td></tr>
      </table>
    </td></tr>
    <tr><td style="padding:22px 0 0;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.navy};border-radius:20px;">
        <tr><td class="px" style="padding:24px 32px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="44" valign="top"><img src="${asset(app, "logo-160.png")}" width="34" height="34" alt="" style="display:block;border:0;border-radius:50%;background:#ffffff;"></td>
            <td valign="top" style="padding-left:10px;font-family:${SANS};font-size:13px;line-height:1.6;color:#C9D8EC;">
              <span style="font-family:${SERIF};font-size:15px;color:#ffffff;">${ASSOCIATION}</span><br>
              ${esc(f.reason)}<br>
              ${links.join(" &nbsp;·&nbsp; ")}
            </td></tr></table>
          <p style="margin:14px 0 0;font-family:${SANS};font-size:12px;color:#8FA6C6;">“Do whatever he tells you.” John 2:5 &nbsp;·&nbsp; <a href="${esc(app)}" style="color:#8FA6C6;">${esc(app.replace(/^https?:\/\//, ""))}</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

function textFooter(f: Footer) {
  return `\n\n--\n${ASSOCIATION}\n${f.reason}\nManage email preferences: ${f.prefsUrl}${f.unsubscribeUrl ? `\nUnsubscribe: ${f.unsubscribeUrl}` : ""}\n`;
}

// ---------- templates ----------
export function welcomeEmail(app: string, o: { name: string; username: string; pending: boolean; footer: Footer }): Rendered {
  const subject = `Welcome to the Mary League, ${o.name}! 💙`;
  const preheader = "Your account is ready. Pray the rosary, follow your parish and share prayer intentions.";
  const body = h1(`Welcome to the Mary League, ${esc(o.name)}!`) +
    para(`We are so glad you have joined the <strong>${ASSOCIATION}</strong>, a family of girls in every province, diocese and parish, praying the rosary together and serving with joy.`) +
    para(`Your username is <strong>@${esc(o.username)}</strong>. ${o.pending ? "Your parish admin will confirm your membership soon. Until then you can already pray, read the news and see events." : "You can sign in any time with your username, email or phone."}`, { muted: true, size: 15 }) +
    divider() +
    iconRow(app, "rosary", "Pray the rosary", "Step by step, bead by bead, in English, Igbo, Yoruba or Hausa. It works offline too.", abs(app, "/rosary")) +
    iconRow(app, "church", "Follow your parish", "News, events and photos from your parish, deanery, diocese, province and the whole country.", abs(app, "/account")) +
    iconRow(app, "prayer", "Share a prayer intention", "Your sisters will pray with you. Tap “I prayed” when you pray for theirs.", abs(app, "/prayers")) +
    divider() +
    button(abs(app, "/account"), "Open my account") +
    para(`With love, from all of us in the Mary League. 💙`, { muted: true, size: 15 });
  const html = layout(app, { preheader, title: subject, hero: { src: asset(app, "mary-hero-1200.jpg"), alt: "Our Lady in a blue mantle", href: app }, body, footer: o.footer });
  const text = `Welcome to the Mary League, ${o.name}!\n\nWe are so glad you have joined the ${ASSOCIATION}.\nYour username is @${o.username}.${o.pending ? " Your parish admin will confirm your membership soon." : ""}\n\n- Pray the rosary: ${abs(app, "/rosary")}\n- Follow your parish: ${abs(app, "/account")}\n- Share a prayer intention: ${abs(app, "/prayers")}\n\nOpen my account: ${abs(app, "/account")}` + textFooter(o.footer);
  return { subject, html, text, preheader };
}

export function resetLinkEmail(app: string, o: { name: string; url: string; minutes: number; footer: Footer }): Rendered {
  const subject = "Reset your Mary League password";
  const preheader = `Use this link within ${o.minutes} minutes to choose a new password.`;
  const body = `<img src="${asset(app, "icon-key.png")}" width="64" height="64" alt="" style="display:block;border:0;border-radius:20px;margin:0 0 18px;">` +
    h1("Choose a new password") +
    para(`Hello ${esc(o.name)}, we received a request to reset the password for your Mary League account. Tap the button to choose a new one.`) +
    button(o.url, "Choose a new password") +
    para(`This link works <strong>once</strong> and expires in <strong>${o.minutes} minutes</strong>. Choosing a new password signs you out on other devices.`, { muted: true, size: 15 }) +
    divider() +
    para(`Didn't ask for this? You can ignore this email: your password stays the same. If you keep getting these emails, tell your parish admin.`, { muted: true, size: 14 }) +
    para(`If the button doesn't work, copy this link into your browser:<br><a href="${esc(o.url)}" style="color:${C.marian};word-break:break-all;">${esc(o.url)}</a>`, { muted: true, size: 13 });
  const html = layout(app, { preheader, title: subject, body, footer: o.footer });
  const text = `Hello ${o.name},\n\nWe received a request to reset your Mary League password. Open this link to choose a new one (works once, expires in ${o.minutes} minutes):\n\n${o.url}\n\nDidn't ask for this? Ignore this email: your password stays the same.` + textFooter(o.footer);
  return { subject, html, text, preheader };
}

export function passwordChangedEmail(app: string, o: { name: string; when: Date; method: "email" | "phone" | "account"; footer: Footer }): Rendered {
  const subject = "Your Mary League password was changed";
  const how = o.method === "phone" ? "using your phone number and year of birth" : o.method === "email" ? "using a reset link sent to this email" : "from your account settings";
  const preheader = `Your password was changed on ${fmtDateTime(o.when)}.`;
  const body = `<img src="${asset(app, "icon-shield.png")}" width="64" height="64" alt="" style="display:block;border:0;border-radius:20px;margin:0 0 18px;">` +
    h1("Your password was changed") +
    para(`Hello ${esc(o.name)}, the password for your Mary League account was changed on <strong>${esc(fmtDateTime(o.when))}</strong>, ${how}. You were signed out on other devices.`) +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="inner" style="background:#FFF8E6;border:1px solid #F1DFA6;border-radius:16px;margin:4px 0 18px;"><tr><td style="padding:16px 18px;">` +
    `<p class="t-body" style="margin:0;font-family:${SANS};font-size:15px;line-height:1.6;color:${C.navy};"><strong>Wasn't you?</strong> Reset your password straight away and tell your parish admin or matron.</p></td></tr></table>` +
    button(abs(app, "/forgot-password"), "Reset my password") +
    para(`If it was you, there is nothing more to do. 💙`, { muted: true, size: 15 });
  const html = layout(app, { preheader, title: subject, body, footer: o.footer });
  const text = `Hello ${o.name},\n\nThe password for your Mary League account was changed on ${fmtDateTime(o.when)}, ${how}. You were signed out on other devices.\n\nWasn't you? Reset it now: ${abs(app, "/forgot-password")} and tell your parish admin.` + textFooter(o.footer);
  return { subject, html, text, preheader };
}

export type ActivityKind = "news" | "announcement" | "event" | "reminder" | "album" | "rosary" | "group";
export type ActivityItem = {
  kind: ActivityKind; unitName: string; title: string; summary: string; url: string; imageUrl?: string | null;
  startsAt?: Date | null; endsAt?: Date | null; allDay?: boolean; venue?: string | null; photoCount?: number; when?: Date | null;
  /** Group announcements: who posted it. */
  authorName?: string | null;
};
const KIND: Record<ActivityKind, { icon: string; label: string; verb: string; cta: string }> = {
  news: { icon: "news", label: "News", verb: "New post", cta: "Read the news" },
  announcement: { icon: "announcement", label: "Announcement", verb: "Announcement", cta: "Read the announcement" },
  event: { icon: "event", label: "Event", verb: "New event", cta: "See the event" },
  reminder: { icon: "reminder", label: "Tomorrow", verb: "Reminder", cta: "See the event" },
  album: { icon: "album", label: "Gallery", verb: "New photos", cta: "See the photos" },
  rosary: { icon: "rosary", label: "Rosary", verb: "New rosary voice", cta: "Pray along" },
  group: { icon: "announcement", label: "Group announcement", verb: "Group announcement", cta: "Open the group" },
};
function eventWhen(i: ActivityItem) {
  if (!i.startsAt) return "";
  return i.allDay ? `${fmtDate(i.startsAt, { weekday: "long" })} · all day` : `${fmtDate(i.startsAt, { weekday: "long" })} · ${fmtTime(i.startsAt)}${i.endsAt ? `–${fmtTime(i.endsAt)}` : ""} WAT`;
}

function itemCard(app: string, i: ActivityItem, big: boolean) {
  const k = KIND[i.kind];
  const img = i.imageUrl ? `<tr><td class="cover" style="padding:0;"><a href="${esc(i.url)}"><img src="${esc(i.imageUrl)}" width="${big ? 518 : 480}" alt="" style="display:block;width:100%;height:auto;max-height:${big ? 320 : 240}px;object-fit:cover;border:0;border-radius:16px 16px 0 0;"></a></td></tr>` : "";
  const rows = [
    i.startsAt ? meta(app, "clock", esc(eventWhen(i))) : "",
    i.venue ? meta(app, "pin", esc(i.venue)) : "",
    i.kind === "album" && i.photoCount ? meta(app, "album", `${i.photoCount} photo${i.photoCount === 1 ? "" : "s"}`) : "",
  ].join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="inner" style="background:#ffffff;border:1px solid ${C.powder};border-radius:16px;margin:0 0 16px;">${img}
<tr><td style="padding:18px 20px 16px;">
<p class="t-muted" style="margin:0 0 6px;font-family:${SANS};font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:${C.marian};">${esc(k.label)} · ${esc(i.unitName)}</p>
<p class="t-head" style="margin:0 0 8px;font-family:${SERIF};font-size:${big ? 22 : 18}px;line-height:1.3;font-weight:600;color:${C.navy};"><a href="${esc(i.url)}" style="color:${C.navy};text-decoration:none;">${esc(i.title)}</a></p>
${rows ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 8px;">${rows}</table>` : ""}
${i.summary ? `<p class="t-muted" style="margin:0;font-family:${SANS};font-size:15px;line-height:1.6;color:${C.muted};">${esc(i.summary)}</p>` : ""}
</td></tr></table>`;
}

export function activityEmail(app: string, o: { name: string; item: ActivityItem; footer: Footer }): Rendered {
  const i = o.item; const k = KIND[i.kind];
  const subject = i.kind === "reminder" ? `Tomorrow: ${i.title}` : i.kind === "album" ? `New photos from ${i.unitName}: ${i.title}` : i.kind === "event" ? `New event: ${i.title}` : i.kind === "rosary" ? `A new voice for the rosary in ${i.unitName}` : i.kind === "group" ? `📣 ${i.unitName}: ${i.title}` : `${i.kind === "announcement" ? "📣 " : ""}${i.title}`;
  const intro = i.kind === "reminder" ? `A little reminder, ${esc(o.name)}: this is happening <strong>tomorrow</strong>.`
    : i.kind === "event" ? `${esc(i.unitName)} has added a new event, ${esc(o.name)}. Save the date!`
    : i.kind === "album" ? `${esc(i.unitName)} has shared new photos, ${esc(o.name)}.`
    : i.kind === "rosary" ? `A new recording of the rosary prayers is ready in ${esc(i.unitName)}.`
    : i.kind === "group" ? `${i.authorName ? `${esc(i.authorName)} posted` : "There is"} a new announcement in <strong>${esc(i.unitName)}</strong>, ${esc(o.name)}.`
    : `${i.kind === "announcement" ? "An announcement" : "News"} from ${esc(i.unitName)}, ${esc(o.name)}.`;
  const preheader = i.summary ? i.summary.slice(0, 120) : `${k.verb} from ${i.unitName}`;
  const body = badge(app, k.icon, k.verb) + para(intro) + itemCard(app, i, true) + button(i.url, k.cta);
  const html = layout(app, { preheader, title: subject, body, footer: o.footer });
  const text = `${k.verb} · ${i.unitName}\n\n${i.title}\n${i.startsAt ? eventWhen(i) + "\n" : ""}${i.venue ? i.venue + "\n" : ""}${i.summary ? "\n" + i.summary + "\n" : ""}\n${k.cta}: ${i.url}` + textFooter(o.footer);
  return { subject, html, text, preheader };
}

export function digestEmail(app: string, o: { name: string; items: ActivityItem[]; footer: Footer }): Rendered {
  const n = o.items.length;
  const subject = `Your Mary League digest: ${n} new ${n === 1 ? "update" : "updates"}`;
  const preheader = o.items.slice(0, 3).map((i) => i.title).join(" · ");
  const order: ActivityKind[] = ["announcement", "group", "news", "event", "album", "rosary", "reminder"];
  const groups = order.map((kind) => ({ kind, items: o.items.filter((i) => i.kind === kind) })).filter((g) => g.items.length);
  const body = badge(app, "sparkles", "Your digest") + h1(`Here's what's new, ${esc(o.name)}`) +
    para(`${n} new ${n === 1 ? "update" : "updates"} from your parish, diocese, province and the whole Mary League.`, { muted: true }) +
    groups.map((g) => `<p class="t-head" style="margin:22px 0 10px;font-family:${SERIF};font-size:19px;font-weight:600;color:${C.navy};"><img src="${asset(app, `icon-${KIND[g.kind].icon}.png`)}" width="26" height="26" alt="" style="vertical-align:middle;border:0;border-radius:8px;margin-right:8px;">${g.kind === "album" ? "Photos" : g.kind === "news" ? "News" : g.kind === "event" ? "Events" : g.kind === "announcement" ? "Announcements" : g.kind === "group" ? "Group announcements" : g.kind === "rosary" ? "Rosary" : "Reminders"}</p>` + g.items.map((i) => itemCard(app, { ...i, imageUrl: g.kind === "album" ? i.imageUrl : null }, false)).join("")).join("") +
    button(app, "Visit the Mary League");
  const html = layout(app, { preheader, title: subject, body, footer: o.footer });
  const text = `Here's what's new, ${o.name}\n\n` + o.items.map((i) => `* ${KIND[i.kind].label} · ${i.unitName}: ${i.title}${i.startsAt ? ` (${eventWhen(i)})` : ""}\n  ${i.url}`).join("\n") + textFooter(o.footer);
  return { subject, html, text, preheader };
}

export function testEmail(app: string, o: { to: string; when: Date; transport: string; footer: Footer }): Rendered {
  const subject = "Mary League test email ✔";
  const preheader = "If you can read this, email sending works.";
  const body = `<img src="${asset(app, "icon-check.png")}" width="64" height="64" alt="" style="display:block;border:0;border-radius:20px;margin:0 0 18px;">` +
    h1("Email is working") +
    para(`This test was sent to <strong>${esc(o.to)}</strong> on ${esc(fmtDateTime(o.when))} using <strong>${esc(o.transport)}</strong>.`) +
    para("Welcome emails, password resets and activity updates will look like this. 💙", { muted: true }) +
    button(abs(app, "/admin/settings"), "Back to settings", { secondary: true });
  const html = layout(app, { preheader, title: subject, body, footer: o.footer });
  const text = `Email is working.\n\nSent to ${o.to} on ${fmtDateTime(o.when)} using ${o.transport}.` + textFooter(o.footer);
  return { subject, html, text, preheader };
}
