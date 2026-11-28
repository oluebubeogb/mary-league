"use client";
import Link from "next/link";
import { CloudRain, RotateCcw, House } from "lucide-react";

/** Friendly fallback if a page fails to render. */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="container-page max-w-lg py-16">
      <div className="card fade-up p-8 text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-mist text-marian"><CloudRain className="h-7 w-7" aria-hidden="true" /></span>
        <h1 className="mt-4 text-2xl font-semibold">Something went wrong</h1>
        <p className="mt-2 muted">Sorry about that. Please try again in a moment.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={reset} className="btn-primary"><RotateCcw className="h-4 w-4" aria-hidden="true" />Try again</button>
          <Link href="/" className="btn-soft"><House className="h-4 w-4" aria-hidden="true" />Home</Link>
        </div>
      </div>
    </div>
  );
}
