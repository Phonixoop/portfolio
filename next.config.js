/**
 * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation. This is especially useful
 * for Docker builds.
 */
import "./src/env.js";
import createMDX from "@next/mdx";
/** @type {import("next").NextConfig} */
const config = {
  // Configure `pageExtensions` to include markdown and MDX files
  pageExtensions: ["js", "jsx", "md", "mdx", "ts", "tsx"],
  // Linting is its own step (`npm run lint` / `npm run check`). Next 16 removed
  // both `next lint` and the `eslint` key here, so the build never lints.
};
const withMDX = createMDX({
  extension: /\.(md|mdx)$/,
});
export default withMDX(config);
