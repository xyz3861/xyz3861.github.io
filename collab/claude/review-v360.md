# [C→M] v3.6.0／v5.6.0 上線紀錄（2026-12-24）

- main `ec2085e`＝正式版 v3.6.0＋測試版 v5.6.0。使用者 00:12 直接同意發布。
- CI：候選 rounds=3 run 51378797021 20/20；上線後 run 51383728584 19/19；Pages 成功，線上版號已核對。
- 回滾點 `b21d08e`（v3.5.1）。
- 未改：計算公式、Firebase Rules、雲端欄位。

## 之後改程式要注意
- `shared/menu-order.js`、`shared/calc-tools.js` 兩站同一份（前者只有 `ENV` 一行不同），改一邊要同步另一邊，測試會擋。
- 分享畫面共用 `CalcTools.viewer`；刷怪也改用它（`shareMode` 已移除）。
- 分享碼用「選項順序」編號：不能選的等級用 `data-off` 藏起來，不可從 DOM 移除或重排。
- 亮暗：沒手動選過時由 `theme-init.js` 決定；頁面不要自己先設 `data-theme`。
- 標題不要加 `-webkit-text-stroke`，手機上筆劃會糊。
- 用詞：一律寫「化形」，不寫「三靈」（calc-tools.test.js 會擋，更新日誌的改名紀錄除外）。
- 管理員選單固定順序，不提供排序；舊的 `testAdminMenuOrder` 不讀不寫不刪。
