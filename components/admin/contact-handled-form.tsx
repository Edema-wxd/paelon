"use client";

import { useFormStatus } from "react-dom";

import { markHandledAction, type ContactState } from "@/lib/admin/contact-actions";
import { BusyButton } from "@/components/admin/busy-button";
import { useAdminActionState } from "@/components/admin/use-admin-action-state";

/**
 * Toggle a contact submission's handled state. Mirrors the shape of
 * `booking-assign-form.tsx` — one field, one submit, one `aria-live` result.
 */

function SubmitButton({ handled }: { handled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <BusyButton type="submit" variant="outline" size="sm" busy={pending}>
      {pending ? "Saving…" : handled ? "Mark not handled" : "Mark handled"}
    </BusyButton>
  );
}

export function ContactHandledForm({
  submissionId,
  handled,
}: {
  submissionId: string;
  handled: boolean;
}) {
  const [state, formAction] = useAdminActionState<ContactState, FormData>(
    async (prev, formData) => markHandledAction(prev, formData),
    null,
  );

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="submissionId" value={submissionId} />
      <input type="hidden" name="handled" value={String(!handled)} />

      <div aria-live="polite" className="empty:hidden">
        {state?.ok ? (
          <p className="rounded-md bg-secondary px-3 py-2 text-sm text-primary">
            {state.data.message}
          </p>
        ) : null}
        {state && !state.ok ? (
          <p
            role="alert"
            className="rounded-md bg-secondary px-3 py-2 text-sm text-destructive"
          >
            {state.error}
          </p>
        ) : null}
      </div>

      <SubmitButton handled={handled} />
    </form>
  );
}
