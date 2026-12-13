import type { ReactNode } from "react";
import { queryPageMetadata } from "@/lib/query-metadata";

// The page itself runs in the browser, which cannot export metadata; this
// layout carries it instead.
export const metadata = queryPageMetadata;

export default function QueryLayout({ children }: { children: ReactNode }) {
  return children;
}
