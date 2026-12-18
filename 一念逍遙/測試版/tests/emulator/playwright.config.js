// 跨裝置整合測試失敗紀錄保存（run.sh cross 以 --config 指定本檔）。
// Trace/截圖/影片僅失敗時保留；HTML 報告供 CI Artifacts 上傳。
// 僅 demo Emulator 假帳號，不含真實使用者資料或憑證。
"use strict";
const { defineConfig } = require("@playwright/test");
module.exports = defineConfig({
  testDir: ".",
  testMatch: "cross-browser.spec.js",
  outputDir: "test-results",
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  use: {
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
});
