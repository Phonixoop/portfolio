/** @type {import('prettier').Config & import('prettier-plugin-tailwindcss').PluginOptions} */
const config = {
  plugins: ["prettier-plugin-tailwindcss"],
  // The repo is checked out with CRLF on Windows; leaving Prettier on its "lf"
  // default rewrites every line and turns small edits into whole-file diffs.
  endOfLine: "auto",
};

export default config;
