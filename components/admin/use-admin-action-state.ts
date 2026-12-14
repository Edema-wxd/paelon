"use client";

import { useActionState, useEffect, useState } from "react";

/** How often a pending action re-renders its form. Quick enough to pass unnoticed. */
const NUDGE_MS = 200;

/**
 * `useActionState` for admin forms, whose result always reaches the screen.
 *
 * Most admin actions revalidate a path or a tag, so Next answers with the
 * refreshed page and applies it in the same transition as the action's result.
 * In a production build React sometimes suspends that transition and is never
 * woken to finish it. The save has landed, but no message appears and the old
 * rows stay on screen until something else on the page updates. Measured on
 * 2026-12-14 with Next 15.5.22 and 15.5.29: about half of presses on the
 * bookings and contact screens over a fast connection, and none in `next dev`.
 *
 * Any state update makes React retry its suspended work, so `useRetryWhile`
 * makes one now and then until the transition commits. Use this in place of
 * `useActionState` for anything under `/admin` that calls `adminAction`. To see
 * whether an upgrade has fixed the cause, remove it and repeat the presses
 * against `next build && next start`.
 */
export function useAdminActionState<State, Payload>(
  action: (state: Awaited<State>, payload: Payload) => State | Promise<State>,
  initialState: Awaited<State>,
) {
  const result = useActionState(action, initialState);
  useRetryWhile(result[2]);
  return result;
}

/** The same remedy for an action run inside `useTransition`. */
export function useRetryWhile(pending: boolean): void {
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => setTick((tick) => tick + 1), NUDGE_MS);
    return () => clearInterval(timer);
  }, [pending]);
}
