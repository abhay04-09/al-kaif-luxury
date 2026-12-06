/**
 * The short benefit chips under the price on a product page.
 *
 * The first two repeat what the shop already says on its own pages ("quality-
 * checked", "tamper-proof packaging"). The third is left for the shop to word.
 * TODO: replace the placeholder with a benefit the shop can stand behind.
 */
const isPlaceholder = (text: string) => text.startsWith("TODO:");

const BENEFITS: string[] = [
  "Quality-checked",
  "Tamper-proof packaging",
  "TODO: third benefit"
];

/** Placeholders are kept out of the page until the shop has written real text. */
export const PRODUCT_BENEFITS: string[] = BENEFITS.filter((text) => !isPlaceholder(text));

/**
 * Rows of the "Why choose us" table. Each row says what the shop offers; the
 * wording stays a placeholder until the shop supplies what it can stand behind.
 * TODO: the shop to supply every row below.
 */
const ROWS: { label: string; us: string }[] = [
  { label: "TODO: feature 1", us: "TODO: our promise" },
  { label: "TODO: feature 2", us: "TODO: our promise" },
  { label: "TODO: feature 3", us: "TODO: our promise" }
];

/** Rows still holding a placeholder are left out; with none left, the table is not shown. */
export const WHY_CHOOSE_US = ROWS.filter(
  (row) => !isPlaceholder(row.label) && !isPlaceholder(row.us)
);
