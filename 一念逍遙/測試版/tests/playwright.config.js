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
    // 整項總時間：步驟多的在 WebKit 平常就要 20～29 秒，慢的機器會超過預設 30 秒（12-29 實測 33 秒）；每個檢查自己的等待時間不變。
    { name: "webkit", timeout: 60000, use: { ...devices["Desktop Safari"] } },
  ],
});
