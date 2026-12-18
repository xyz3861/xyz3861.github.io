// Playwright 失敗紀錄保存：Trace、截圖、影片僅失敗時保留，HTML 報告供 CI Artifacts 上傳。
// 報告只含假帳號/本機測試資料，不含真實使用者資料或憑證。
"use strict";
const { defineConfig } = require("@playwright/test");
module.exports = defineConfig({
  testDir: ".",
  testMatch: "ui-playwright.spec.js",
  outputDir: "test-results",
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  use: {
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
});
