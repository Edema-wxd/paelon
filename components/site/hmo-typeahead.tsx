"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { Input } from "@/components/ui/input";
import { track } from "@/lib/analytics/track";
import type { Hmo } from "@/lib/content";
import { searchHmos } from "@/lib/hmo-search";

/** Shortest query counted as a lookup — one character is a mistype. */
const LOOKUP_MIN_LENGTH = 2;

/** Quiet period before a query counts as a deliberate lookup. */
const LOOKUP_IDLE_MS = 700;

interface HmoTypeaheadProps {
  hmos: readonly Hmo[];
}

/**
 * HMO confirmation widget (spec §6). Filters the seeded HMO list as the user
 * types.
 *
 * Absent from the Figma export, which shows only a static logo strip.
 *
 * Implemented as an ARIA 1.2 combobox: the input owns `aria-expanded` and
 * `aria-controls`, results are a `listbox`, and the active result is tracked
 * with `aria-activedescendant` so screen-reader users hear the selection move
 * without focus leaving the input. Result counts are announced via a live
 * region, since a silently-shrinking list is invisible to non-sighted users.
 */
export function HmoTypeahead({ hmos }: HmoTypeaheadProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputId = useId();
  const listId = useId();

  const trimmed = query.trim();

  /**
   * `hmo_lookup_performed` (spec §9) — one event per lookup, not per keystroke.
   *
   * Matching is local, so there is no request to hang the event on. The two
   * guards below make "a lookup" mean what a person would mean by it: settle
   * for `LOOKUP_IDLE_MS` after the last keypress, and never re-fire for a query
   * already counted, so backspacing over a word does not inflate the figure.
   *
   * No part of the query is sent. What someone typed into a health-insurance
   * search box is not a number or a boolean, so `track()` could not accept it
   * even if a call site tried.
   */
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

  /**
   * Matching lives in `lib/hmo-search` so it can be unit tested without a
   * DOM. A plain `includes()` here missed "Leadway Health" and "Avon HMO" —
   * the names printed on the logos directly above this input.
   */
  const matches = useMemo(() => searchHmos(hmos, trimmed), [hmos, trimmed]);

  const expanded = trimmed.length > 0;
  const activeId =
    expanded && matches[activeIndex] ? `${listId}-${activeIndex}` : undefined;

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (!expanded || matches.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((i) => (i + 1) % matches.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((i) => (i - 1 + matches.length) % matches.length);
    } else if (event.key === "Escape") {
      setQuery("");
    }
  }

  return (
    <div className="w-full max-w-lg">
      <label htmlFor={inputId} className="block text-base font-medium">
        Check if we accept your HMO
      </label>

      <div className="relative mt-2">
        <Search
          className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          id={inputId}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-expanded={expanded}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeId}
          aria-describedby={`${inputId}-hint`}
          placeholder="Start typing your HMO name"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={onKeyDown}
          className="h-14 rounded-full pl-11 text-base"
        />
      </div>

      <p id={`${inputId}-hint`} className="mt-2 text-sm text-muted-foreground">
        We work with a range of providers. Search to confirm yours, or{" "}
        <Link
          href="/hmo-check"
          className="rounded-md text-accent underline underline-offset-4 hover:no-underline"
        >
          see every HMO we accept
        </Link>
        .
      </p>

      <div aria-live="polite" className="sr-only">
        {expanded
          ? `${matches.length} ${matches.length === 1 ? "provider" : "providers"} found`
          : ""}
      </div>

      {expanded ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Matching HMOs"
          className="mt-3 overflow-hidden rounded-lg border border-border bg-surface"
        >
          {matches.length > 0 ? (
            matches.map((hmo, index) => (
              <li
                key={hmo.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === activeIndex}
                className={
                  index === activeIndex
                    ? "flex items-center justify-between gap-3 bg-muted px-4 py-3"
                    : "flex items-center justify-between gap-3 px-4 py-3"
                }
              >
                <span className="text-base">{hmo.name}</span>
                {/* No coverage claim here: branches, notes and co-pay are on
                    /hmo-check, linked above. */}
                <span className="text-sm text-muted-foreground">Accepted</span>
              </li>
            ))
          ) : (
            <li className="px-4 py-3 text-base">
              We may still be able to help.{" "}
              <Link
                href="/contact"
                className="text-accent underline underline-offset-4 hover:no-underline"
              >
                Contact us about your cover
              </Link>
              .
            </li>
          )}
        </ul>
      ) : null}
    </div>
  );
}
