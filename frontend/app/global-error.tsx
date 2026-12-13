"use client";

import NextError from "next/error";
import { useEffect } from "react";

/**
 * The last-resort page when the root layout itself fails. It reports the
 * error to Sentry and shows Next's plain error page; the App Router does not
 * expose a status code here, so 0 gives the generic message.
 */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    // Fetched only when this page is actually shown, so the SDK is not part
    // of every page's JavaScript.
    void import("@sentry/nextjs").then((Sentry) => Sentry.captureException(error));
  }, [error]);

  return (
    <html lang="en">
      <body>
        <NextError statusCode={0} />
      </body>
    </html>
  );
}
