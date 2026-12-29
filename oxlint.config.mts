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
    "typescript/no-misused-promises": "error",
    "typescript/no-namespace": "error",
    "typescript/no-require-imports": "error",
    "typescript/no-unnecessary-type-constraint": "error",
    // Type-aware rules outside `correctness`. ADR-0032 explains what is off.
    "typescript/no-unnecessary-condition": "error",
    "typescript/no-mixed-enums": "error",
    "typescript/no-unnecessary-boolean-literal-compare": "error",
    "typescript/no-unnecessary-template-expression": "error",
    "typescript/no-unnecessary-type-arguments": "error",
    "typescript/no-unnecessary-type-assertion": "error",
    "typescript/no-unnecessary-type-conversion": "error",
    "typescript/no-unnecessary-type-parameters": "error",
    "typescript/no-unsafe-argument": "error",
    "typescript/no-unsafe-assignment": "error",
    "typescript/no-unsafe-call": "error",
    "typescript/no-unsafe-class-instance-assignment": "error",
    "typescript/no-unsafe-enum-assignment": "error",
    "typescript/no-unsafe-enum-comparison": "error",
    "typescript/no-unsafe-member-access": "error",
    "typescript/no-unsafe-return": "error",
    "typescript/no-unsafe-type-assertion": "error",
    "typescript/only-throw-error": "error",
    "typescript/prefer-promise-reject-errors": "error",
    "typescript/related-getter-setter-pairs": "error",
    "typescript/restrict-plus-operands": "error",
    "typescript/return-await": "error",
    "typescript/switch-exhaustiveness-check": "error",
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
      // Mocks and parsed fixtures are `any` by nature. A redundant check in a
      // test does no harm.
      files: ["**/*.{test,spec}.{ts,tsx}", "e2e/**"],
      rules: {
        "typescript/no-unnecessary-condition": "off",
        "typescript/no-unsafe-argument": "off",
        "typescript/no-unsafe-assignment": "off",
        "typescript/no-unsafe-member-access": "off",
        "typescript/no-unsafe-return": "off",
        "typescript/no-unsafe-type-assertion": "off",
      },
    },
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
