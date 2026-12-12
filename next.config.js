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
  // Linting is its own step (`npm run check`), not part of the deploy. Keeping
  // it out of `next build` means a tooling problem in the lint step can never
  // fail a production build; `next lint` is also removed in Next 16.
  eslint: {
    ignoreDuringBuilds: true,
  },
  // Optionally, add any other Next.js config below
  experimental: {
    viewTransition: true,
  },
};
const withMDX = createMDX({
  extension: /\.(md|mdx)$/,
});
export default withMDX(config);
