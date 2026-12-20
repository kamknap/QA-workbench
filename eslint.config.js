import js from "@eslint/js"
import reactHooks from "eslint-plugin-react-hooks"
import reactRefresh from "eslint-plugin-react-refresh"
import globals from "globals"
import tseslint from "typescript-eslint"

export default tseslint.config(
  // supabase/functions/llm is Deno code, checked by `deno lint` (CI); _shared is linted here.
  { ignores: ["dist", ".wrangler", "node_modules", "supabase/functions/llm"] },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { ecmaVersion: 2023, globals: globals.browser },
    plugins: { "react-hooks": reactHooks, "react-refresh": reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
    },
  },
  {
    // shadcn/ui generated components export variants next to components
    files: ["src/components/ui/**/*.tsx", "src/app/providers/**/*.tsx", "src/app/router.tsx"],
    rules: { "react-refresh/only-export-components": "off" },
  },
)
