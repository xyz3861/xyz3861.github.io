"use strict";
const { defineConfig, devices } = require("@playwright/test");
const B = process.env.PW_BROWSER || "chromium";
const externalBase = process.env.BASE_URL;
module.exports = defineConfig({
  testDir: ".", testMatch: ["ui-playwright.spec.js", "menu-order-drag.spec.js", "pet-v39.spec.js", "changelog.spec.js", "data-import.spec.js", "dual-project.spec.js", "auth-admin.spec.js", "formal-pet.spec.js", "first-login-presets.spec.js", "sidebar-scroll.spec.js", "equip.spec.js", "calc-tools.spec.js", "calc-ui.spec.js", "sidebar-desktop.spec.js", "gift.spec.js", "preset-login.spec.js"], workers: 2, fullyParallel: true,
  outputDir: "test-results-" + B,
  reporter: [["list"], ["html", { outputFolder: "playwright-report-" + B, open: "never" }]],
  // 預設測本次 checkout 的本機靜態站，避免 push 後 Pages 尚未部署時拿舊版跑新測試（Actions #41 競態）。
  webServer: externalBase ? undefined : {
    command: "python3 -m http.server 4173 --bind 127.0.0.1 --directory ../../..",
    url: "http://127.0.0.1:4173/" + encodeURIComponent("一念逍遙") + "/" + encodeURIComponent("測試版") + "/",
    reuseExistingServer: !process.env.CI,
    timeout: 120000, stdout: "ignore", stderr: "pipe",
  },
  use: { ignoreHTTPSErrors: true, trace: "retain-on-failure", screenshot: "only-on-failure", video: "retain-on-failure" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], launchOptions: { args: ["--disable-features=BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights,LocalNetworkAccessChecks"] } } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
});
