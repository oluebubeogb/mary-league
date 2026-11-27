"use client";
import { useEffect, useState } from "react";

export function RecentList() {
  const [items, setItems] = useState<{ url: string; title: string }[]>([]);
  useEffect(() => {
    (async () => {
      const recent: { url: string; title: string }[] = JSON.parse(localStorage.getItem("mlg-recent") ?? "[]");
      const cache = await caches.open("mlg-pages").catch(() => null);
      const ok: { url: string; title: string }[] = [];
      for (const r of recent) if (!cache || (await cache.match(r.url, { ignoreVary: true, ignoreSearch: true }))) ok.push(r);
      setItems(ok);
    })();
  }, []);
  if (!items.length) return null;
  return (
    <section className="mt-10 text-left">
      <h2 className="font-serif text-xl">Saved for offline</h2>
      <ul className="mt-2 divide-y divide-sky/40">{items.map((i) => <li key={i.url} className="py-2"><a href={i.url}>{i.title.split("·")[0].trim() || i.url}</a></li>)}</ul>
    </section>
  );
}
