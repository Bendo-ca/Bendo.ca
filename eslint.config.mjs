import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextCoreWebVitals.map((config, index) =>
    index === 0
      ? {
          ...config,
          rules: {
            ...config.rules,
            "react/no-unescaped-entities": "warn",
            "jsx-a11y/alt-text": "warn",
            "@next/next/no-img-element": "warn",
            "react-hooks/exhaustive-deps": "warn",
          },
        }
      : config,
  ),
  ...nextTypescript.map((config, index) =>
    index === 0
      ? {
          ...config,
          rules: {
            ...config.rules,
            "@typescript-eslint/no-explicit-any": "warn",
            "@typescript-eslint/no-unused-vars": "warn",
            "@typescript-eslint/no-unsafe-function-type": "warn",
            "@typescript-eslint/ban-ts-comment": "warn",
            "@typescript-eslint/no-require-imports": "warn",
            "prefer-const": "warn",
          },
        }
      : config,
  ),
];

export default eslintConfig;
