import type { Metadata } from "next";

/**
 * /query, /contact and /support are one page under three addresses; each
 * carries these words and names /query as the one to index.
 */
export const queryPageMetadata: Metadata = {
  title: "Client Support & Queries | AL-KAIF",
  description:
    "Have a question about your order or jewellery care? Contact the AL-KAIF team or raise a query online.",
  alternates: { canonical: "/query" }
};
