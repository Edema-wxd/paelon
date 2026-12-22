"use client";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * A button that can be switched off without losing keyboard focus.
 *
 * `disabled` drops focus to `<body>`, so a keyboard user who pressed Save
 * started again from the top of the page. While `busy`, this is announced and
 * dimmed as disabled but keeps focus, and a press does nothing. That covers
 * Enter in a text field too: the browser submits by clicking this button.
 *
 * For a button that goes off *because* it was pressed. One that is off for the
 * whole visit should use `disabled`, which also takes it out of the tab order.
 */
export function BusyButton({
  busy,
  className,
  onClick,
  ...props
}: React.ComponentProps<typeof Button> & { busy: boolean }) {
  return (
    <Button
      {...props}
      aria-disabled={busy || undefined}
      className={cn("aria-disabled:cursor-default aria-disabled:opacity-50", className)}
      onClick={(event) => {
        if (busy) event.preventDefault();
        else onClick?.(event);
      }}
    />
  );
}
