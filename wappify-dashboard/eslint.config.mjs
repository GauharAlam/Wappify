import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

const config = [
  { ignores: [".next/**", "next-env.d.ts"] },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      // Product photos are merchant-supplied URLs on any host, which next/image can't allow-list.
      "@next/next/no-img-element": "off",
    },
  },
];

export default config;
