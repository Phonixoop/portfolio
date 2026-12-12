import nextCoreWebVitals from "eslint-config-next/core-web-vitals";

// The React Compiler rules that ship with eslint-config-next 16 are about
// safe auto-memoization, not correctness. Setting derived state from an effect
// is one pattern they flag; the places this repo does it are mount-time reads
// of browser state (localStorage, window size, a mount flag) where there is no
// render-time equivalent, so the rule is left as a warning.
const compilerRulesAsWarnings = {
  "react-hooks/set-state-in-effect": "warn",
  // motion.create(customElement) is looked up through a cached helper
  // (src/lib/motion-component.ts). The rule's analysis cannot see through the
  // call and still reports it as render-time construction.
  "react-hooks/static-components": "warn",
  "react-hooks/refs": "warn",
  "react-hooks/immutability": "warn",
};

/** @type {import("eslint").Linter.Config[]} */
const config = [
  { ignores: [".next", "node_modules"] },
  // eslint-config-next 16 ships native flat config, so it spreads directly;
  // wrapping it in FlatCompat chokes on its plugin objects.
  ...nextCoreWebVitals,
  { rules: compilerRulesAsWarnings },
];

export default config;
