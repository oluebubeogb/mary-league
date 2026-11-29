"use client";
import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteBookmarkAction } from "@/app/actions/bible";

export function RemoveBookmark({ id, label }: { id: string; label: string }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" className="btn-ghost btn-sm" disabled={pending} aria-label={`Remove bookmark ${label}`} onClick={() => start(async () => { await deleteBookmarkAction(id); })}>
      <Trash2 className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}
