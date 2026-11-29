/**
 * A button that reloads the current page, for a notice the visitor can retry.
 * @module ReloadButton
 */
"use client";

import { STATUS_PRIMARY } from "@/components/ui/StatusScreen";

/**
 * Renders a primary action that reloads the page.
 *
 * @param children - The button's label.
 * @returns The button.
 */
export default function ReloadButton({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className={STATUS_PRIMARY}
    >
      {children}
    </button>
  );
}
