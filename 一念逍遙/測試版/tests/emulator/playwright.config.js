"use strict";
const { defineConfig, devices } = require("@playwright/test");
const B = (process.env.PW_BROWSER || "chromium") + (process.env.PW_SHARD_SUFFIX || "");
module.exports = defineConfig({
  testDir: ".", workers: 1, fullyParallel: false, testMatch: ["cross-browser.spec.js", "dialogue-site.spec.js"],
  outputDir: "test-results-" + B,
  reporter: [["list"], ["html", { outputFolder: "playwright-report-" + B, open: "never" }]],
  use: { ignoreHTTPSErrors: true, trace: "retain-on-failure", screenshot: "only-on-failure", video: "retain-on-failure" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], launchOptions: { args: ["--disable-features=BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights,LocalNetworkAccessChecks"] } } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
});
