"use client";
import { useActionState } from "react";
import { UserPlus, Clock } from "lucide-react";
import { requestJoinAction } from "@/app/actions/groups";

/** Compact "Ask to join" button for the Discover list. */
export function JoinButton({ groupId }: { groupId: string }) {
  const [state, action, pending] = useActionState(requestJoinAction, null);
  if (state?.ok) return <span className="chip-warn" role="status"><Clock className="h-3.5 w-3.5" aria-hidden="true" />Requested</span>;
  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="groupId" value={groupId} />
      <button className="btn-soft btn-sm" disabled={pending} aria-busy={pending} data-testid="join-group"><UserPlus className="h-4 w-4" aria-hidden="true" />Ask to join</button>
      {state?.error && <span role="alert" className="max-w-40 text-right text-xs text-red-700">{state.error}</span>}
    </form>
  );
}
