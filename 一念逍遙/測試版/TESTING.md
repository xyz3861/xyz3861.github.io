# 分級驗收
- 一般功能介面 1輪
- 資料儲存同步 2輪
- Rules/重大安全/偶發錯誤 3輪
不減少測試不降低標準，不穩定增加次數。

<!-- 安全修正第二輪驗收 2026-12-19 -->

<!-- v34 雙向對話第三輪驗收 2026-12-19 -->

<!-- v34 安全驗收第三輪 2026-12-20 -->

## 測試冗餘審查（v35，僅分析，未移除任何測試）

原則：Node 層約 770 項僅數秒，耗時主因是 Playwright／跨裝置「四計算機 × 三瀏覽器」矩陣與重複安裝。依覆蓋、風險、耗時分類，待 ChatGPT 與使用者確認後才調整頻率或合併。

1. **必須保留（每次 push）**：ESLint、Node 全部（health/cache/preset-sync/ui-regression/storage/menu/property/calc-precision）、Emulator Rules（emulator+dialogue-rules）、Chromium UI 與跨裝置、新 Rules 真實網站對話（dialogue-site）。
2. **可以合併**：health-check 字串斷言與 ui-playwright 行為測試重疊處（如版本/快取/文案）保留 Node 字串層、行為層只留關鍵流程；preset-sync 模擬與 cross-browser 真實同步重疊處保留兩者（模擬快、真實權威），不刪。
3. **可以獨立執行一次**：純數學 calc-precision、property fast-check、ESLint 已僅 chromium 執行一次，維持。
4. **可以降低頻率（建議，待確認）**：Firefox/WebKit 全套 UI+跨裝置、四計算機完整矩陣，於一般介面變更可降為 nightly／發布前；Rules/同步/安全變更與三輪驗收仍全跑三瀏覽器，不降低門檻。
5. **建議移除**：既有佔位 test.skip（由 cross-browser 覆蓋）；假覆蓋（測試內重寫邏輯驗自己：health 公式模擬、menu-order 自創 key、storage-failure 本地 persist、ui-regression 假 renderRows）與完全重複（八頁存在兩處、歷史版本字串）——僅建議，待確認後才移除。跨裝置固定等待約 73.5 秒/瀏覽器為最大單項成本，負向驗證保留。

效率優化（v35）：workflow 範本加入 npm cache（setup-node cache）、Playwright 瀏覽器 cache、Firebase Emulator cache；實際 workflow 由使用者手動維護，須貼上 `tests/emulator/github-actions.yml` 後才生效，生效前耗時不宣稱改善。固定等待多為「延遲回寫不得復活」類負向驗證，保留；其餘以條件等待為主。

## Run #92 修正後計數（2026-12-21）
- UI 總計 128 項（127 passed / 1 skipped，既有 Emulator 刪除紀錄 skip 不變）。
- Emulator 每輪 479 項：45+69+29+14+125+183+14（data-import 14，EXPECTED_TOTAL 守衛）。
- 一般 UI 測試以 tests/isolate-online.js 隔離線上 Firebase/日誌彈窗；changelog/data-import 專屬假 Firebase 測試不受影響。
- WebKit 本機缺系統函式庫無法啟動，待 CI 實跑，不標通過。
