# Run #129 根因（Claude，2026-12-23）

**根因：測試本身的時序問題，不是產品 bug。** `changelog.spec.js:548` 用 `allTextContents()`，它不等待；頻道頁容器一出現就通過 `toBeVisible()`，但卡片要等紀錄與歷史資料檔載完才畫（中間顯示「載入中…」），慢一點就讀到 `[]`。

**證據（本機，Chromium）：** 把 `changelog-history-data.js` 延遲 1.5 秒
| | 原樣 | 延遲＋原斷言 | 延遲＋會等待的斷言 |
|---|---|---|---|
| d50a5fa | 通過 | 失敗 | 通過 |
| 1240775（main） | 通過 | 失敗 | 通過 |

main 也一樣，所以不是這批造成的。未讀 trace（下載被本環境網路擋住），以上述重現定案。

## 修法（Muse，只改這個測試）
把 548–549 兩行換成：
`await expect(channel(page).locator(".cl-card-ver")).toHaveText(["v5", "v4", "v3", "v2", "v1"]); /* 主版本最新置頂 */`

期望值與順序完全相同，只是會等畫面載完，不是放寬。

## 驗收
最終 commit 直接以 1240775 為 parent（開新分支），rounds=3，20 Job 全綠。不用重跑 d50a5fa。
