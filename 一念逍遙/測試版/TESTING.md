# 分級驗收

> **版本狀態（統一口徑）**：測試版 **v5.1.0 已上線**（main 81adc3d 起）；公開更新日誌玩家視角整理（46 筆：37 公開、9 隱藏／合併，移除原版號與管理員／工程內容，搜尋只認新版號）快取 20261222h。正式版原 v38 新編號 v3.0.0，正式站未改。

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

## Run #93 修正後計數（2026-12-21）
- npm 1516/1516、lint 0；UI 128 項 Chromium 127 passed/1 skipped、Firefox 127 passed/1 skipped。
- 側欄觸控＋寵物清空兩案例各 repeat-each=20、workers=2、retries=0：40 passed 零失敗零重試。
- WebKit 本機缺系統函式庫無法啟動（原始 log 隨交付），待 CI，不標通過。Emulator 每輪 479 不變（未改 Rules/匯入）。

## T-095 日誌分頁返回修正後計數（2026-12-22）
- changelog Playwright 新增 1 項（17→18）：第一批進詳細返回恢復「載入更多」、再載入無重複、無更多返回保持隱藏；修正前單項重現失敗、修正後通過。
- UI 總計 128→129 項（預期 128 passed / 1 skipped，既有 skip 不變）；npm 1516/1516、lint 0。
- 側欄觸控＋寵物清空兩案例各 repeat-each=20、workers=2、retries=0：40 passed 零失敗零重試。
- Emulator 每輪 479 不變（未改 Rules/匯入），待授權 R3 CI；未推送、未部署。


## 新編號定案（2026-12-22，測試版離線）

- 46 筆映射：正式原 v38=v3.0.0（修 Bug v3.0.1）、測試原 v39.1=v5.1.0；正式/測試獨立編號，日誌新號主顯示、原號追溯，新舊搜尋，圖鑑依新號主版本分組。
- 已讀只看 seq、環境隔離不變；正式站未改、未推送，待複審與使用者授權。
