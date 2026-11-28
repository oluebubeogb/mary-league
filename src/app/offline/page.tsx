import { RecentList } from "./RecentList";
export const metadata = { title: "Offline" };
export default function Offline() {
  return (
    <div className="container-page max-w-xl py-14 text-center">
      <h1 className="text-3xl font-semibold">You&apos;re offline</h1>
      <p className="mt-2 muted">No data connection right now. The rosary still works, and pages you visited recently are saved.</p>
      {/* Full page load on purpose: the service worker serves it while offline. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/rosary" className="btn-primary mt-6">Pray the rosary</a>
      <RecentList />
    </div>
  );
}
