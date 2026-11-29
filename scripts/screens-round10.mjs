// Round 10 screenshots: missalette readings, psalm R. / Alleluia, calendar, custom
// dropdowns, avatar menu (no chevron), plain cross icon, footer RSS + Sitemap.
// Usage: DATABASE_URL=... [E2E_SUPER_USER=.. E2E_SUPER_PASSWORD=..] node scripts/screens-round10.mjs [baseUrl] [outDir]
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.argv[2] ?? "http://localhost:3100";
const OUT = process.argv[3] ?? "/workspace/deliverables/screens-round10";
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const STILL = ".reveal,.fade-up,.fade-in{opacity:1!important;transform:none!important;animation:none!important} .menu-panel[data-open=false]{display:none}";

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "chrome", headless: true });
const TZ = { timezoneId: "Africa/Lagos", locale: "en-GB" };
const sizes = {
  desktop: { ...TZ, viewport: { width: 1280, height: 860 } },
  mobile: { ...TZ, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

async function shot(p, name, full = false) {
  await p.addStyleTag({ content: STILL });
  await sleep(400);
  await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: full });
  console.log("  ", name);
}

async function login(c) {
  const id = process.env.E2E_SUPER_USER ?? "chiamaka";
  const pw = process.env.E2E_SUPER_PASSWORD ?? "lovely-pass-123";
  const p = await c.newPage();
  await p.goto(`${BASE}/login`);
  await p.fill("#identifier", id);
  await p.fill("#password", pw);
  await Promise.all([
    p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 }),
    p.click("button[type=submit]:has-text('Sign in')"),
  ]);
  return p;
}

try {
  for (const [size, opts] of Object.entries(sizes)) {
    const c = await browser.newContext(opts);
    const p = await login(c);

    await p.goto(`${BASE}/readings/2026-11-29`);
    await p.waitForSelector("[data-testid=psalm-r]");
    await shot(p, `01-readings-advent-sunday-${size}`);
    await p.locator("[data-testid=psalm]").scrollIntoViewIfNeeded();
    await shot(p, `01b-readings-psalm-${size}`);
    await p.locator("[data-testid=acclamation]").scrollIntoViewIfNeeded();
    await shot(p, `02-readings-alleluia-${size}`);
    if (size === "desktop") await shot(p, "02b-readings-advent-sunday-full-desktop", true);

    await p.locator("[data-testid=readings-date]").click();
    await p.waitForSelector("[data-testid=calendar-pop]");
    await shot(p, `03-calendar-open-${size}`);
    await p.keyboard.press("Escape");

    await p.goto(`${BASE}/readings/2026-02-26`);
    await p.waitForSelector("[data-testid=acclamation]");
    await p.locator("[data-testid=acclamation]").scrollIntoViewIfNeeded();
    await shot(p, `04-readings-lent-acclamation-${size}`);

    await p.goto(`${BASE}/bible`);
    await shot(p, `05-bible-home-${size}`, size === "desktop");

    await p.goto(`${BASE}/rosary`);
    await p.waitForSelector("#r-set");
    const setBtn = p.locator("#r-set").locator("xpath=following-sibling::button");
    await setBtn.click();
    await p.waitForSelector("[data-testid=select-panel]");
    await shot(p, `06-mysteries-dropdown-${size}`);
    await p.keyboard.press("Escape");
    const langBtn = p.locator("#r-lang").locator("xpath=following-sibling::button");
    await langBtn.click();
    await p.waitForSelector("[data-testid=select-panel]");
    await shot(p, `07-language-dropdown-${size}`);
    await p.keyboard.press("Escape");

    await p.goto(`${BASE}/`);
    await p.locator("button[aria-haspopup=menu][aria-label^='Open your menu']").click();
    await p.waitForSelector("[role=menu][data-open=true]");
    await shot(p, `08-avatar-menu-${size}`);
    await p.keyboard.press("Escape");

    await shot(p, `09-home-cross-nav-${size}`);
    await p.locator("footer").scrollIntoViewIfNeeded();
    await shot(p, `10-footer-rss-sitemap-${size}`);
    if (size === "desktop") await shot(p, "10b-home-full-desktop", true);

    await p.goto(`${BASE}/news`);
    await shot(p, `11-news-no-inpage-rss-${size}`);

    await c.close();
  }
  console.log("wrote", OUT);
} finally {
  await browser.close();
}
