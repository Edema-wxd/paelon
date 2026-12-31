"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import { Input } from "@/components/ui/input";
import { track } from "@/lib/analytics/track";
import type { HmoCoverage } from "@/lib/content";
import { searchHmos } from "@/lib/hmo-search";

/** Shortest query counted as a lookup, matching the homepage typeahead. */
const LOOKUP_MIN_LENGTH = 2;

/** Quiet period before a query counts as a deliberate lookup. */
const LOOKUP_IDLE_MS = 700;

/**
 * HMO coverage check (spec §6 `/hmo-check`).
 *
 * A filter over a list rather than the homepage's combobox: each result carries
 * several facts and a combobox option can only be one label. The full list is
 * in the server HTML, so the page answers the question with JavaScript off.
 *
 * Anything Paelon has not recorded is said to be unconfirmed. In particular
 * `copay_applies: false` is the column default, not a promise of no co-pay.
 */
export function HmoCoverageChecker({ hmos }: { hmos: readonly HmoCoverage[] }) {
  const [query, setQuery] = useState("");
  const trimmed = query.trim();
  const searching = trimmed.length > 0;

  const results = useMemo(
    () => (searching ? searchHmos(hmos, trimmed) : hmos),
    [hmos, searching, trimmed],
  );

  // One event per settled query, and nothing about the query is sent.
  const counted = useRef(new Set<string>());
  useEffect(() => {
    const normalised = trimmed.toLowerCase();
    if (normalised.length < LOOKUP_MIN_LENGTH) return;
    if (counted.current.has(normalised)) return;

    const timer = window.setTimeout(() => {
      counted.current.add(normalised);
      track("hmo_lookup_performed");
    }, LOOKUP_IDLE_MS);

    return () => window.clearTimeout(timer);
  }, [trimmed]);

  return (
    <div>
      <div role="search" className="max-w-xl">
        <label htmlFor="hmo-check-query" className="block text-lg font-medium">
          Which HMO are you with?
        </label>
        <div className="relative mt-3">
          <Search
            className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            id="hmo-check-query"
            type="search"
            autoComplete="off"
            aria-describedby="hmo-check-hint"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="h-14 rounded-full bg-surface pl-12 text-base md:text-base"
          />
        </div>
        <p id="hmo-check-hint" className="mt-2 text-sm text-muted-foreground">
          Type the name on your card. A short form such as AXA works too.
        </p>
      </div>

      <p aria-live="polite" className="mt-10 text-base font-medium">
        {searching
          ? results.length === 0
            ? "No match in our list"
            : `${results.length} ${results.length === 1 ? "match" : "matches"}`
          : `All ${hmos.length} HMOs we accept`}
      </p>

      {!searching ? (
        <p className="mt-2 max-w-2xl text-base text-muted-foreground">
          Where no details are shown, please call us to confirm branches, cover
          and co-pay before you visit.
        </p>
      ) : null}

      {results.length > 0 ? (
        <ul className="mt-4 divide-y divide-border border-y border-border">
          {results.map((hmo) => (
            <li
              key={hmo.slug}
              className="grid gap-2 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-8"
            >
              <div>
                <h3 className="text-lg font-medium text-primary">{hmo.name}</h3>
                <p className="text-sm text-muted-foreground">Accepted</p>
              </div>
              <CoverageDetails hmo={hmo} searching={searching} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 max-w-xl text-base">
          We may still be able to help.{" "}
          <Link
            href="/contact"
            className="rounded-md text-accent underline underline-offset-4 hover:no-underline"
          >
            Contact us about your cover
          </Link>
          .
        </p>
      )}
    </div>
  );
}

function CoverageDetails({
  hmo,
  searching,
}: {
  hmo: HmoCoverage;
  searching: boolean;
}) {
  const recorded =
    hmo.branches.length > 0 || hmo.coverage_notes !== null || hmo.copay_applies;

  // While browsing, the note above the list says this once for everyone.
  if (!recorded) {
    return searching ? (
      <p className="text-base text-muted-foreground">
        Please call us to confirm branches, cover and co-pay before you visit.
      </p>
    ) : null;
  }

  return (
    <dl className="space-y-3 text-base">
      <div>
        <dt className="font-medium">Accepted at</dt>
        <dd>
          {hmo.branches.length > 0
            ? hmo.branches.join(", ")
            : "Not confirmed. Please call before you visit."}
        </dd>
      </div>
      <div>
        <dt className="font-medium">Cover</dt>
        <dd className="whitespace-pre-line">
          {hmo.coverage_notes ?? "Not confirmed. Ask us or your HMO."}
        </dd>
      </div>
      <div>
        <dt className="font-medium">Co-pay</dt>
        <dd>
          {hmo.copay_applies
            ? "A co-pay applies."
            : "Not confirmed. Ask us or your HMO."}
        </dd>
      </div>
    </dl>
  );
}
