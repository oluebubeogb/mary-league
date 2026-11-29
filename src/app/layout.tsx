import type { Metadata, Viewport } from "next";
import { Lora, Nunito_Sans } from "next/font/google";
import "./globals.css";
import Link from "next/link";
import { Header, Logo } from "@/components/Header";
import { Info, Sparkles, ShieldCheck, Rss, Waypoints } from "lucide-react";
import { Cross } from "@/components/icons/Cross";
import { BottomNav } from "@/components/BottomNav";
import { getSettings } from "@/lib/settings";
import { getViewer } from "@/lib/auth";
import { PwaRegister } from "@/components/PwaRegister";
import { NavProgress } from "@/components/NavProgress";
import { db, schema } from "@/db";
import { and, eq, isNull, count } from "drizzle-orm";
import { headers } from "next/headers";
import { NavProvider } from "@/components/nav/NavProvider";
import { navInfoFor, getScope } from "@/lib/unit-context";
import { myGroups, unreadCounts } from "@/lib/groups";
import { getRoot } from "@/lib/units";

const lora = Lora({ subsets: ["latin", "latin-ext"], variable: "--font-lora", display: "swap" });
const nunito = Nunito_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-nunito", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const [s, root] = await Promise.all([getSettings(), getRoot()]);
  return {
    metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
    title: { default: s.siteName, template: `%s · ${s.shortName}` },
    description: s.tagline,
    applicationName: s.shortName,
    appleWebApp: { capable: true, title: s.shortName, statusBarStyle: "default" },
    // Favicon, icon.png and apple-icon.png (the rosary) live in src/app and are picked up automatically.
    openGraph: { siteName: s.siteName, images: ["/images/mary-og-1200.jpg"] },
    alternates: { types: { "application/rss+xml": [{ url: `/api/feed/${root.id}/rss`, title: `${s.siteName} news` }] } },
  };
}

export const viewport: Viewport = { themeColor: "#2F62B0", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get("x-mlg-path") ?? "/";
  const [s, viewer, nav, scope, root] = await Promise.all([getSettings(), getViewer(), navInfoFor(path), getScope(), getRoot()]);
  let unread = 0, groupUnread = 0;
  if (viewer) {
    const [r] = await db.select({ n: count() }).from(schema.notifications).where(and(eq(schema.notifications.userId, viewer.id), isNull(schema.notifications.readAt)));
    unread = Number(r?.n ?? 0);
    const gs = await myGroups(viewer);
    const counts = await unreadCounts(viewer.id, gs.map((g) => g.id));
    groupUnread = Object.values(counts).reduce((a, b) => a + b, 0);
  }
  return (
    <html lang="en" className={`${lora.variable} ${nunito.variable}`}>
      <body className="min-h-screen bg-white pb-20 md:pb-0">
        <NavProgress />
        <NavProvider initial={nav} initialScope={scope}>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:p-2">Skip to content</a>
        <Header siteName={s.shortName} viewer={viewer ? { name: viewer.user.displayName, username: viewer.user.username, avatar: viewer.user.avatarImage, admin: viewer.isSuperAdmin || viewer.adminPaths.length > 0, status: viewer.status } : null} unread={unread} groupUnread={groupUnread} />
        <main id="main">{children}</main>
        <footer className="mt-16 bg-navy text-white/80">
          <div className="bead-line opacity-30" aria-hidden="true" />
          <div className="container-page grid gap-8 py-10 text-sm sm:grid-cols-[1.4fr_1fr]">
            <div className="flex items-start gap-3">
              <Logo size={48} />
              <div>
                <div className="font-serif text-lg text-white">{s.siteName}</div>
                <p className="mt-2 max-w-md">{s.footerText}</p>
              </div>
            </div>
            <nav aria-label="Footer" className="grid grid-cols-2 gap-2">
              <Link className="footer-link" href="/about"><Info aria-hidden="true" />About us</Link>
              <Link className="footer-link" href="/rosary"><Cross aria-hidden="true" />Pray the rosary</Link>
              <Link className="footer-link" href="/interests"><Sparkles aria-hidden="true" />Interests</Link>
              <Link className="footer-link" href="/privacy"><ShieldCheck aria-hidden="true" />Privacy and safeguarding</Link>
              <a className="footer-link" href={`/api/feed/${root.id}/rss`}><Rss aria-hidden="true" />RSS</a>
              <Link className="footer-link" href="/sitemap.xml"><Waypoints aria-hidden="true" />Sitemap</Link>
            </nav>
          </div>
        </footer>
        <BottomNav signedIn={!!viewer} />
        </NavProvider>
        <PwaRegister />
      </body>
    </html>
  );
}
