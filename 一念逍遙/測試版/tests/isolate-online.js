// Run #92 回歸隔離：一般 UI 測試不得連線上 Firebase。
// 線上更新日誌發布後，訪客進站彈窗會非同步覆蓋頁面，攔截特殊名稱、
// 改名、拖曳、寵物複製與側欄手勢等無關測試。預設阻擋 gstatic；
// 需要假 Firebase 的測試在其後註冊 route fulfill，Playwright 後註冊者優先。
// changelog.spec.js / data-import.spec.js 自行注入假 Firebase，不使用本 helper。
"use strict";

/* 方案的新增、改名、寫入失敗還原等規則和登入無關（正式版也共用同一份程式），所以一般測試先關掉「登入才能儲存」；
   「登入才能儲存」本身由 preset-login.spec.js 六台全測，跨裝置測試（emulator）則是真的登入。 */
function isolateOnline(test) {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => { window.__PRESET_LOGIN = false; });
    await page.route(/gstatic\.com\/firebasejs\/.*\.js/, (route) => route.abort());
    await page.addInitScript(() => {
      try {
        // 雙重隔離：即使假 Firebase 被注入且 meta 為已發布狀態，
        // 一般 UI 測試也視為已讀，不讓進站彈窗干擾無關流程。
        // 日誌專屬測試不載入本 helper，彈窗/未讀仍完整驗證。
        localStorage.setItem("changelogRead:test", "999999");
        localStorage.setItem("changelogRead", "999999");
        // 有 popup 的版本每台裝置會通知一次，登入情境只看已讀不夠，需一併標為已通知。
        localStorage.setItem("changelogPopupSeen:test", "999999");
        localStorage.setItem("changelogPopupSeen", "999999");
      } catch (e) {}
    });
  });
}

module.exports = { isolateOnline };
