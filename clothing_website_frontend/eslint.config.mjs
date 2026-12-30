// ESLint 10 flat config. eslint-config-next is not used because several of its
// plugins don't support ESLint 10 yet (see research/deps/eslint.md, ADR 0011).
import globals from "globals";
import nextPlugin from "@next/eslint-plugin-next";
import hooksPlugin from "eslint-plugin-react-hooks";

/** Libraries that may only be imported inside src/scenes/ (law 6). */
const SCENE_ONLY = [
  { name: "three", message: "three.js lives only in src/scenes/." },
  { name: "gsap", message: "GSAP scene timelines live only in src/scenes/." },
];
const SCENE_ONLY_PATTERNS = [
  { group: ["three/*", "@react-three/*", "gsap/*"], message: "3D code lives only in src/scenes/." },
  // two public surfaces: B's engine, and the Gallery demo's own entry (ADR 0019),
  // kept apart so B's pages never bundle the Gallery island
  {
    group: ["@/scenes/*", "!@/scenes/index.js", "!@/scenes/gallery", "@/scenes/gallery/*", "!@/scenes/gallery/index.js", "!@/scenes/studio", "@/scenes/studio/*", "!@/scenes/studio/index.js", "!@/scenes/rack", "@/scenes/rack/*", "!@/scenes/rack/index.js", "!@/scenes/closet", "@/scenes/closet/*", "!@/scenes/closet/index.js", "!@/scenes/looks", "@/scenes/looks/*", "!@/scenes/looks/index.js"],
    message: "Import the engine only through @/scenes/index.js (or the Gallery / Studio / Rack / Closet through their own index.js).",
  },
];

export default [
  { ignores: [".next/**", ".next-orbit/**", ".next-shutter/**", ".next-sandbox/**", ".sandbox/**", "node_modules/**", "public/**", "test-results/**", "playwright-report/**"] },
  {
    files: ["**/*.{js,jsx,mjs}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, ...globals.node },
    },
    linterOptions: { reportUnusedDisableDirectives: "error" },
    plugins: {
      "@next/next": nextPlugin,
      "react-hooks": hooksPlugin,
    },
    rules: {
      ...nextPlugin.configs["core-web-vitals"].rules,
      ...hooksPlugin.configs["recommended-latest"].rules,
      "no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "no-restricted-imports": ["error", { paths: SCENE_ONLY, patterns: SCENE_ONLY_PATTERNS }],
      eqeqeq: ["error", "always", { null: "ignore" }],
      "no-var": "error",
      "prefer-const": "error",
    },
  },
  {
    // Unit tests are white-box: they may import engine modules directly (still no 3D libraries).
    files: ["tests/**/*.{js,mjs}"],
    rules: { "no-restricted-imports": ["error", { paths: SCENE_ONLY, patterns: [SCENE_ONLY_PATTERNS[0]] }] },
  },
  {
    // Inside the engine, 3D libraries and deep imports are allowed.
    files: ["src/scenes/**/*.{js,jsx}"],
    rules: { "no-restricted-imports": "off" },
  },
];
