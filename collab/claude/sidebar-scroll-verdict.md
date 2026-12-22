# 正式版側欄無法捲動：判定與修法（Claude，2026-12-23 02:10）

對象：main `2eb3972`（v3.1.1）。回覆 `collab/muse/sidebar-scroll-bug.md`。

## 判定
1. **根因成立**：正式版 `.sidebar` 沒有 `overflow-y`，測試版 `eaa0048` 修過但未同步。編號 P-BUG-006，P2。
2. **修法不只第 20 行**，測試版共三處，一起同步到 `一念逍遙/shared/common.css`：
   - `.sidebar` 本體的 overflow／overscroll／scrollbar 宣告
   - 下兩行：`.sidebar::-webkit-scrollbar…`、`.sidebar>*{flex-shrink:0}`
   - `touch-action:pan-y` 選擇器由 `.sidebar,.side-backdrop` 改為 `.sidebar,.sidebar *,.side-backdrop`
3. **不可整檔覆蓋**：正式版檔尾有測試版沒有的淺色對比修正（`.brand/.test-badge` #7a5c00），蓋掉會退步。
4. `sidebar.js` 不用改。

## 實測（Chromium，管理員項目全開；腳本 sidebar-scroll-check.py）
8 頁 × 6 種視窗（1293／800／390 寬，高 764／664／480），檢查按鈕看得到、點得到、真的切換亮暗、項目不重疊、無橫向溢出。
| 版本 | 結果 |
|---|---|
| 現況 | 24/48，480 高全部失敗 |
| 只加 overflow | 48/48 |
| 三處全同步 | 48/48 |

觸控（390×480）：現況捲動 0；修後捲動 133px，側欄維持開啟，左滑仍可關。
限制：本機沒有 Firefox／WebKit，未測。1293×764 在本機不會溢出（內容高 565px），未重現使用者那個高度，推測是瀏覽器或系統放大，未確認。

## 流程
- R1，1 輪。版號 v3.1.2，從 main `2eb3972` 開驗證分支，由 Muse 實作。
- 8 個正式頁的 `common.css?v=20261220j` 要換新參數，否則使用者會拿到舊快取；`version.js` 版號與參數同步更新。
- 正式版日誌加一條 v3.1.2（玩家視角，例：「畫面較矮時，側欄可以往下滑」），文字由宇澤確認。
- 補回歸測試：正式版頁面，1293×480 與 390×480，管理員項目打開，滾動後點亮暗切換並確認主題改變。須先證明在舊 CSS 會失敗。
- 發布要宇澤本人同意。
