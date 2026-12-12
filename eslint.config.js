import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({
  baseDirectory: import.meta.dirname,
});

/** @type {import("eslint").Linter.Config[]} */
const config = [
  { ignores: [".next", "node_modules"] },
  ...compat.extends("next/core-web-vitals"),
];

export default config;
