"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useDeferredValue } from "react";

import { useRetryWhile } from "@/components/admin/use-admin-action-state";

/**
 * Makes the browser's Back and Forward buttons always change the screen.
 *
 * They hit a form of the stall `useAdminActionState` describes. Next commits
 * the new address first and passes the page through `useDeferredValue`, so the
 * page follows in a second render. React suspends that render and is never
 * woken, and the old list and filters stay on screen. Measured on 2026-12-21
 * with Next 15.5.22 against a production build: load a filtered list, press
 * "Clear filters", then Back. That failed on 15 of 16 presses across bookings,
 * contact, corporate enquiries and FAQs.
 *
 * There is no link or form to read a pending state from. This defers the
 * address beside the page, so it is out of date for exactly as long as the page
 * is, and retries until it catches up. Rendered once, by the dashboard layout.
 * Remove it when an upgrade makes `useAdminActionState` unnecessary.
 */
export function HistoryRetry() {
  const address = `${usePathname()}?${useSearchParams()}`;
  useRetryWhile(useDeferredValue(address) !== address);
  return null;
}
