import { defineConfig } from "oxlint";

export default defineConfig({
  plugins: [
    "eslint",
    "typescript",
    "unicorn",
    "oxc",
    "react",
    // Adds no rule by itself: all of its rules are in the `perf` category, and
    // React Compiler already memoizes what they warn about.
    "react-perf",
    "nextjs",
    "jsx-a11y",
    "import",
  ],
  // Alpha feature: keep oxlint pinned to an exact version (ADR-0032).
  jsPlugins: ["./lint/booking-plugin.mts"],
  options: {
    typeAware: true,
    reportUnusedDisableDirectives: "error",
  },
  categories: { correctness: "error" },
  rules: {
    // eslint-config-next enabled these, but oxlint puts them outside
    // `correctness`: without an explicit entry they are silently off.
    "no-array-constructor": "error",
    "no-var": "error",
    "prefer-const": "error",
    "prefer-rest-params": "error",
    "prefer-spread": "error",
    "typescript/ban-ts-comment": "error",
    "typescript/no-empty-object-type": "error",
    "typescript/no-explicit-any": "error",
    "typescript/no-namespace": "error",
    "typescript/no-require-imports": "error",
    "typescript/no-unnecessary-type-constraint": "error",
    "typescript/no-unsafe-function-type": "error",
    "react/display-name": "error",
    "react/jsx-no-comment-textnodes": "error",
    "react/no-unescaped-entities": "error",
    "react/require-render-return": "error",
    "react/rules-of-hooks": "error",
    "react/unsupported-syntax": "error",
    "import/no-anonymous-default-export": "error",

    // next/image needs alt text too.
    "jsx-a11y/alt-text": ["error", { img: ["Image"] }],
    // Its native suggestions don't fit: Popover-based comboboxes, a star rating
    // of several SVGs, and shadcn's Field, which must stay a styleable div.
    "jsx-a11y/prefer-tag-over-role": "off",
  },
  overrides: [
    {
      files: ["src/**/*.{ts,tsx}", "scripts/**/*.mts"],
      excludeFiles: ["src/lib/booking/lifecycle.ts"],
      rules: { "booking/no-direct-status-write": "error" },
    },
    {
      // Rendered to a PNG by next/og, which has no next/image.
      files: ["src/app/apple-icon.tsx"],
      rules: { "nextjs/no-img-element": "off" },
    },
  ],
  // On top of .gitignore, which oxlint already honours.
  ignorePatterns: ["**/.next/**", "**/out/**", "**/build/**", ".claude/**"],
});
