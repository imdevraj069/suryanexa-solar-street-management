import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const TRADER_ISOLATION_PATTERNS = [
  {
    group: ["@/features/management", "@/features/management/*", "**/features/management/**"],
    message:
      "Boundary violation: Trader modules must stay strictly isolated from features/management.",
  },
  {
    group: ["@/services/management", "@/services/management/*", "**/services/management/**"],
    message:
      "Boundary violation: Trader modules must stay strictly isolated from services/management.",
  },
  {
    group: ["@/features/vendor", "@/features/vendor/*", "**/features/vendor/**"],
    message:
      "Boundary violation: Trader modules must stay strictly isolated from features/vendor.",
  },
  {
    group: ["@/services/vendor", "@/services/vendor/*", "**/services/vendor/**"],
    message:
      "Boundary violation: Trader modules must stay strictly isolated from services/vendor.",
  },
];

const MANAGEMENT_ISOLATION_PATTERNS = [
  {
    group: ["@/features/trader", "@/features/trader/*", "**/features/trader/**"],
    message:
      "Boundary violation: Management modules must stay strictly isolated from features/trader.",
  },
  {
    group: ["@/services/trader", "@/services/trader/*", "**/services/trader/**"],
    message:
      "Boundary violation: Management modules cannot import services/trader; use services/shared.",
  },
  {
    group: ["@/features/vendor", "@/features/vendor/*", "**/features/vendor/**"],
    message:
      "Boundary violation: Management modules must stay strictly isolated from features/vendor.",
  },
  {
    group: ["@/services/vendor", "@/services/vendor/*", "**/services/vendor/**"],
    message:
      "Boundary violation: Management modules cannot import services/vendor; use services/shared.",
  },
];

const VENDOR_ISOLATION_PATTERNS = [
  {
    group: ["@/features/trader", "@/features/trader/*", "**/features/trader/**"],
    message:
      "Boundary violation: Vendor modules must stay strictly isolated from features/trader.",
  },
  {
    group: ["@/services/trader", "@/services/trader/*", "**/services/trader/**"],
    message:
      "Boundary violation: Vendor modules cannot import services/trader; use services/shared.",
  },
  {
    group: ["@/features/management", "@/features/management/*", "**/features/management/**"],
    message:
      "Boundary violation: Vendor modules must stay strictly isolated from features/management.",
  },
  {
    group: ["@/services/management", "@/services/management/*", "**/services/management/**"],
    message:
      "Boundary violation: Vendor modules cannot import services/management; use services/shared.",
  },
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          destructuredArrayIgnorePattern: "^_",
        },
      ],
    },
  },
  {
    files: [
      "src/features/trader/**/*.{ts,tsx}",
      "src/services/trader/**/*.{ts,tsx}",
      "src/app/(trader)/**/*.{ts,tsx}",
      "src/app/login/**/*.{ts,tsx}",
      "src/app/signup/**/*.{ts,tsx}",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: TRADER_ISOLATION_PATTERNS },
      ],
    },
  },
  {
    files: [
      "src/features/management/**/*.{ts,tsx}",
      "src/services/management/**/*.{ts,tsx}",
      "src/app/(management)/**/*.{ts,tsx}",
      "src/app/management/**/*.{ts,tsx}",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: MANAGEMENT_ISOLATION_PATTERNS },
      ],
    },
  },
  {
    files: [
      "src/features/vendor/**/*.{ts,tsx}",
      "src/services/vendor/**/*.{ts,tsx}",
      "src/app/(vendor)/**/*.{ts,tsx}",
      "src/app/vendor/**/*.{ts,tsx}",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: VENDOR_ISOLATION_PATTERNS },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
