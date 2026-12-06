"use client";

import { useRouter } from "next/navigation";

export type SortOption = { value: string; label: string };

/**
 * The sort box above the grid. Choosing an order opens the same page with that
 * order in its address, so the result can be shared and the back button works.
 */
export function SortSelect({
  options,
  value,
  hrefs
}: {
  options: SortOption[];
  value: string;
  /** The address to open for each option, keyed by its value. */
  hrefs: Record<string, string>;
}) {
  const router = useRouter();

  return (
    <label className="flex items-center gap-2 text-xs text-brand-muted">
      <span className="hidden uppercase tracking-luxury sm:inline">Sort by</span>
      <select
        aria-label="Sort products"
        className="border border-brand-border bg-brand-surface px-3 py-2 text-xs text-brand-text focus:border-brand-gold focus:outline-none"
        onChange={(event) => router.push(hrefs[event.target.value] ?? hrefs[options[0].value])}
        value={value}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
