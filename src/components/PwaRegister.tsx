"use client";
import { useEffect, useState } from "react";

type BIP = Event & { prompt: () => Promise<void> };

/** Registers the service worker, shows the offline badge, offers install after a second visit, and remembers recent pages. */
export function PwaRegister() {
  const [installEvt, setInstallEvt] = useState<BIP | null>(null);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    }
    const badge = () => { const b = document.getElementById("offline-badge"); if (b) b.hidden = navigator.onLine; };
    badge();
    window.addEventListener("online", badge); window.addEventListener("offline", badge);
    const visits = Number(localStorage.getItem("mlg-visits") ?? 0) + 1;
    localStorage.setItem("mlg-visits", String(visits));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads localStorage, only available after mount
    setDismissed(visits < 2 || localStorage.getItem("mlg-install-dismissed") === "1");
    const onBip = (e: Event) => { e.preventDefault(); setInstallEvt(e as BIP); };
    window.addEventListener("beforeinstallprompt", onBip);
    // Recently viewed pages, shown on the offline page.
    try {
      const recent: { url: string; title: string; at: number }[] = JSON.parse(localStorage.getItem("mlg-recent") ?? "[]");
      const url = location.pathname;
      if (!/^\/(admin|login|signup|account|offline)/.test(url)) {
        const next = [{ url, title: document.title, at: Date.now() }, ...recent.filter((r) => r.url !== url)].slice(0, 15);
        localStorage.setItem("mlg-recent", JSON.stringify(next));
      }
    } catch {}
    return () => { window.removeEventListener("online", badge); window.removeEventListener("offline", badge); window.removeEventListener("beforeinstallprompt", onBip); };
  }, []);

  if (!installEvt || dismissed) return null;
  return (
    <div role="dialog" aria-label="Install app" className="fixed inset-x-3 bottom-20 z-50 mx-auto max-w-md rounded-2xl bg-navy p-4 text-white shadow-xl md:bottom-6">
      <p className="font-semibold">Add Mary League Girls to your home screen?</p>
      <p className="text-sm text-white/80">Pray the rosary even without data.</p>
      <div className="mt-3 flex gap-2">
        <button className="btn-primary btn-sm" onClick={async () => { await installEvt.prompt(); setInstallEvt(null); }}>Install</button>
        <button className="btn-sm btn text-white/80" onClick={() => { localStorage.setItem("mlg-install-dismissed", "1"); setDismissed(true); }}>Not now</button>
      </div>
    </div>
  );
}
