import type { Metadata, Viewport } from "next";
import { Lora, Nunito_Sans } from "next/font/google";
import "./globals.css";
import { Header } from "@/components/Header";
import { BottomNav } from "@/components/BottomNav";
import { getSettings } from "@/lib/settings";
import { getViewer } from "@/lib/auth";
import { PwaRegister } from "@/components/PwaRegister";
import { db, schema } from "@/db";
import { and, eq, isNull, count } from "drizzle-orm";

const lora = Lora({ subsets: ["latin", "latin-ext"], variable: "--font-lora", display: "swap" });
const nunito = Nunito_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-nunito", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  return {
    metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
    title: { default: s.siteName, template: `%s · ${s.shortName}` },
    description: s.tagline,
    applicationName: s.shortName,
    appleWebApp: { capable: true, title: s.shortName, statusBarStyle: "default" },
    icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
    openGraph: { siteName: s.siteName, images: ["/images/virgin-in-prayer-1200.jpg"] },
  };
}

export const viewport: Viewport = { themeColor: "#2F62B0", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [s, viewer] = await Promise.all([getSettings(), getViewer()]);
  let unread = 0;
  if (viewer) {
    const [r] = await db.select({ n: count() }).from(schema.notifications).where(and(eq(schema.notifications.userId, viewer.id), isNull(schema.notifications.readAt)));
    unread = Number(r?.n ?? 0);
  }
  return (
    <html lang="en" className={`${lora.variable} ${nunito.variable}`}>
      <body className="min-h-screen bg-white pb-20 md:pb-0">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:p-2">Skip to content</a>
        <Header siteName={s.shortName} viewer={viewer ? { name: viewer.user.displayName, admin: viewer.isSuperAdmin || viewer.adminPaths.length > 0, status: viewer.status } : null} unread={unread} />
        <main id="main">{children}</main>
        <footer className="mt-16 bg-navy text-white/80">
          <div className="container-page grid gap-6 py-10 text-sm sm:grid-cols-3">
            <div>
              <div className="font-serif text-lg text-white">{s.siteName}</div>
              <p className="mt-2">{s.footerText}</p>
            </div>
            <nav aria-label="Footer" className="flex flex-col gap-1.5">
              <a className="text-white/80 hover:text-white" href="/about">About us</a>
              <a className="text-white/80 hover:text-white" href="/rosary">Pray the rosary</a>
              <a className="text-white/80 hover:text-white" href="/interests">Interests</a>
              <a className="text-white/80 hover:text-white" href="/privacy">Privacy and safeguarding</a>
            </nav>
            <p className="text-xs text-white/60">Default image: {s.heroCredit}</p>
          </div>
        </footer>
        <BottomNav signedIn={!!viewer} />
        <PwaRegister />
      </body>
    </html>
  );
}
