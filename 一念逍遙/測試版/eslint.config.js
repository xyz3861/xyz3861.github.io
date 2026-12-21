// ESLint flat config：檢查共用模組與測試程式的潛在錯誤。
// 執行：npm run lint（只檢查，不自動修改）
"use strict";
const browserGlobals = {
  window: "readonly", document: "readonly", localStorage: "readonly", sessionStorage: "readonly", getComputedStyle: "readonly",
  navigator: "readonly", location: "readonly", history: "readonly",
  console: "readonly", setTimeout: "readonly", clearTimeout: "readonly",
  setInterval: "readonly", clearInterval: "readonly",
  CustomEvent: "readonly", Event: "readonly", MutationObserver: "readonly", URLSearchParams: "readonly",
  IntersectionObserver: "readonly", firebase: "readonly", module: "readonly", __store: "readonly",
};
const nodeGlobals = {
  require: "readonly", module: "readonly", exports: "readonly",
  process: "readonly", console: "readonly", __dirname: "readonly",
  __filename: "readonly", Buffer: "readonly", setTimeout: "readonly",
  clearTimeout: "readonly", setInterval: "readonly", clearInterval: "readonly",
  fetch: "readonly", URL: "readonly",
  // Playwright page.evaluate 回呼在瀏覽器執行
  window: "readonly", document: "readonly", localStorage: "readonly", sessionStorage: "readonly", getComputedStyle: "readonly",
  navigator: "readonly", location: "readonly", firebase: "readonly",
  Storage: "readonly", getComputedStyle: "readonly", CustomEvent: "readonly", Event: "readonly",
};
const rules = {
  "no-undef": "error",
  "no-dupe-keys": "error",
  "no-duplicate-case": "error",
  "no-unreachable": "error",
  "no-constant-condition": ["error", { checkLoops: false }],
  "no-cond-assign": "error",
  "no-self-assign": "error",
  "no-self-compare": "error",
  "no-sparse-arrays": "error",
  "use-isnan": "error",
  "valid-typeof": "error",
  "no-empty": ["error", { allowEmptyCatch: true }],
  "no-unused-vars": ["warn", { args: "none", caughtErrors: "none" }],
};
module.exports = [
  { ignores: ["tests/node_modules/**", "tests/test-results*/**", "tests/playwright-report*/**", "tests/emulator/test-results*/**", "tests/emulator/playwright-report*/**"] },
  {
    files: ["shared/*.js"],
    languageOptions: { ecmaVersion: 2022, sourceType: "script", globals: browserGlobals },
    rules,
  },
  {
    files: ["tests/*.js", "tests/emulator/*.js"],
    languageOptions: { ecmaVersion: 2022, sourceType: "commonjs", globals: nodeGlobals },
    rules,
  },
];
