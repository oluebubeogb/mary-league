import Link from "next/link";
export default function NotFound() {
  return (
    <div className="container-page max-w-xl py-20 text-center">
      <h1 className="text-3xl font-semibold">Page not found</h1>
      <p className="mt-2 muted">We couldn&apos;t find that page. The address may have changed.</p>
      <Link href="/" className="btn-primary mt-6">Go home</Link>
    </div>
  );
}
