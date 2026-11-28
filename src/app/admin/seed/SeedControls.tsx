"use client";
import { useRef } from "react";
import { DatabaseZap, Trash2, TriangleAlert, X } from "lucide-react";
import { ActionForm } from "@/components/ActionForm";
import { loadSeedAction, removeSeedAction } from "@/app/actions/seed";

export function SeedControls({ state }: { state: "not-loaded" | "partial" | "loaded" }) {
  const dlg = useRef<HTMLDialogElement>(null);
  return (
    <div className="flex flex-wrap items-start gap-3">
      <ActionForm action={async () => loadSeedAction()} submit={<><DatabaseZap className="h-4 w-4" aria-hidden="true" />{state === "loaded" ? "Load again (adds nothing twice)" : state === "partial" ? "Finish loading" : "Load demo content"}</>}
        pendingText="Loading… this takes a few seconds" submitClass="btn-primary" className="space-y-3">{null}</ActionForm>
      {state !== "not-loaded" && <button type="button" className="btn-danger" onClick={() => dlg.current?.showModal()} data-testid="seed-remove-open"><Trash2 className="h-4 w-4" aria-hidden="true" />Remove demo content</button>}
      {(
        <>
          <dialog ref={dlg} aria-labelledby="seed-remove-h" className="m-auto w-[min(92vw,30rem)] rounded-2xl border border-sky bg-white p-0 shadow-xl backdrop:bg-navy/40">
            <div className="p-6">
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-red-50 text-red-700"><TriangleAlert className="h-5 w-5" aria-hidden="true" /></span>
                <div>
                  <h2 id="seed-remove-h" className="font-serif text-xl font-semibold">Remove all demo content?</h2>
                  <p className="mt-2 text-sm">This deletes the demo accounts, news, events, albums, photos and prayer requests, and any units the demo created. Your own units and content are not touched. This cannot be undone.</p>
                </div>
              </div>
              <ActionForm action={async () => removeSeedAction()} submit={<><Trash2 className="h-4 w-4" aria-hidden="true" />Yes, remove it</>} submitClass="btn-danger" pendingText="Removing…" className="mt-5 flex flex-wrap items-center gap-3">
                <button type="button" className="btn-soft" onClick={() => dlg.current?.close()}><X className="h-4 w-4" aria-hidden="true" />Close</button>
              </ActionForm>
            </div>
          </dialog>
        </>
      )}
    </div>
  );
}
