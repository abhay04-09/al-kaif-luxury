import type { Metadata } from "next";
import type { ReactNode } from "react";

// The page itself runs in the browser, which cannot export metadata; this
// layout carries it instead. /contact and /support redirect here.
export const metadata: Metadata = {
  title: "Client Support & Queries | AL-KAIF",
  description:
    "Have a question about your order or jewellery care? Contact the AL-KAIF team or raise a query online.",
  alternates: { canonical: "/query" }
};

export default function QueryLayout({ children }: { children: ReactNode }) {
  return children;
}
