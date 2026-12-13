// Sentry in the browser: errors only, no session replay, no feedback widget.
// See lib/sentry-options.ts.
//
// The SDK is fetched once the page has loaded and the browser is idle, as a
// separate file, so it is not part of what a customer's phone must download
// before the shop appears. An error in the first moment after load, before
// it arrives, is the one thing this misses; server errors are reported by
// instrumentation.ts regardless.
import { sentryOptions } from "@/lib/sentry-options";

if (sentryOptions.enabled) {
  const start = () => {
    void import("@sentry/nextjs").then((Sentry) => Sentry.init(sentryOptions));
  };
  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(start, { timeout: 4000 });
  } else {
    setTimeout(start, 2000);
  }
}
