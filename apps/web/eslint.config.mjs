import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const config = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  { ignores: [".next/**", "next-env.d.ts", "public/**"] },
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "import/no-default-export": "off",
    },
  },
];

export default config;
