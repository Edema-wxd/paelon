import { AdminLink } from "@/components/admin/admin-link";

import { Button } from "@/components/ui/button";

/**
 * The `<form method="get">` shell every admin list-view filter bar uses.
 *
 * Extracted from `booking-filters.tsx`: a plain GET form so the filtered view
 * is a URL — bookmarkable, shareable, working with the back button, no client
 * state (CLAUDE.md: no state library). Resource-specific fields are `children`;
 * this owns only the shell, the "Apply filters" submit and the conditional
 * "Clear filters" link.
 *
 * The fields are keyed on the applied filters, so they remount when those
 * change. "Clear filters" and the back button change the URL without reloading
 * the page, and React ignores a new `defaultValue` on a select or a new
 * `defaultChecked` on a checkbox it has already mounted: the list cleared and
 * the fields kept the old choice. Only the fields remount, so the buttons keep
 * keyboard focus, and a sort or page change leaves unapplied choices alone.
 */
export function AdminFilterBar({
  action,
  hidden,
  filters,
  isFiltered,
  clearHref,
  inline = false,
  children,
}: {
  /** The list route this filter form submits to, e.g. `/admin/contact`. */
  action: string;
  /** Query state to carry through unchanged — e.g. the current sort. */
  hidden?: { name: string; value: string }[];
  /** The applied filters the fields show, without the sort or the page. */
  filters: object;
  isFiltered: boolean;
  /** Where "Clear filters" goes — normally just `action`. */
  clearHref: string;
  /**
   * Put the buttons on the same row as the fields, for a bar with one or two
   * controls where a row of its own for "Apply" is mostly empty space.
   */
  inline?: boolean;
  children: React.ReactNode;
}) {
  return (
    <form
      method="get"
      action={action}
      className="rounded-lg border border-border bg-surface p-4"
    >
      {(hidden ?? []).map((field) => (
        <input key={field.name} type="hidden" name={field.name} value={field.value} />
      ))}

      <div className={inline ? "flex flex-wrap items-end gap-x-4 gap-y-3" : undefined}>
        <div
          key={JSON.stringify(filters)}
          className={inline ? "min-w-0 flex-1" : undefined}
        >
          {children}
        </div>

        <div className={inline ? "flex h-9 items-center gap-3" : "mt-4 flex items-center gap-3"}>
          <Button type="submit" size="sm">
            Apply filters
          </Button>
          {isFiltered ? (
            <AdminLink
              href={clearHref}
              className="text-sm text-accent underline underline-offset-4 hover:no-underline"
            >
              Clear filters
            </AdminLink>
          ) : null}
        </div>
      </div>
    </form>
  );
}
