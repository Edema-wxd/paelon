"use client";

import {
  startTransition,
  useLayoutEffect,
  useRef,
  type FormEvent,
} from "react";

import { useAdminActionState } from "@/components/admin/use-admin-action-state";

/**
 * `useAdminActionState` for a form someone types into: a refused save keeps
 * what they entered, and a successful one shows what was stored.
 *
 * React resets a `<form action={…}>` once its action finishes, including when
 * the action answers with an error, so the old values came back under "Check
 * the highlighted fields." and the change was lost. It does not reset a form
 * whose submit event was handled, so `onSubmit` runs the action itself and the
 * reset happens here, on success only. `useFormStatus` still reports pending.
 *
 * Spread `formProps` on the form. `action` stays on it so a server action
 * passed in directly still posts before the page's JavaScript has loaded.
 *
 * A form with nothing to type or choose can use `useAdminActionState`.
 */
export function useAdminForm<State extends { ok: boolean } | null>(
  action: (state: Awaited<State>, formData: FormData) => State | Promise<State>,
  initialState: Awaited<State>,
) {
  const [state, formAction] = useAdminActionState<State, FormData>(action, initialState);
  // The form last submitted: a staff row has several sharing one result.
  const submitted = useRef<HTMLFormElement>(null);

  // In the commit that brings the result, which also brings the saved values as
  // new defaults. A layout effect, so the old text is never painted.
  useLayoutEffect(() => {
    if (state?.ok) submitted.current?.reset();
  }, [state]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    submitted.current = form;
    const { submitter } = event.nativeEvent as SubmitEvent;
    const formData = new FormData(form, submitter);
    startTransition(() => formAction(formData));
  }

  return { state, formProps: { action: formAction, onSubmit } };
}
