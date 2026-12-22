"use client";

import Link, { useLinkStatus } from "next/link";

import { useRetryWhile } from "@/components/admin/use-admin-action-state";

/**
 * `next/link` for an admin link that may only change the query of the page it
 * is on: clear filters, a column sort, the next page.
 *
 * Those navigations hit the stall `useAdminActionState` describes. The new list
 * arrives, React suspends the transition that would show it and is never woken,
 * and the old list stays on screen. Measured on 2026-12-19 with Next 15.5.22
 * against a production build: "Clear filters" failed on 5 of 5 presses on
 * `/admin/doctors`, and on `/admin/faqs`, and column sorts failed the same way.
 *
 * The remedy is the same too, run for as long as the link is pending. When an
 * upgrade makes it unnecessary, this becomes a plain `Link` again.
 */
export function AdminLink({ children, ...props }: React.ComponentProps<typeof Link>) {
  return (
    <Link {...props}>
      {children}
      <RetryWhilePending />
    </Link>
  );
}

/** Its own component because `useLinkStatus` reads the `Link` above it. */
function RetryWhilePending() {
  const { pending } = useLinkStatus();
  useRetryWhile(pending);
  return null;
}
