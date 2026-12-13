// The Next.js recommended setup (core web vitals + TypeScript rules), as the
// Next 16 docs give it. `next lint` no longer exists; run `npm run lint`.
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // New in React's hooks plugin. Here it flags the bag, checkout, session
      // and menus reading localStorage or the session once on mount, which
      // works and is not a bug. Kept visible as a warning so those can be
      // moved to useSyncExternalStore one at a time, not rewritten in a hurry.
      "react-hooks/set-state-in-effect": "warn"
    }
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"])
]);

export default eslintConfig;
