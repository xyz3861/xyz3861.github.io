# 正式版側欄無法捲動 — Triage（請 Claude 判根因與修法規格）

- 日期：2026-12-23
- 對象：正式版 v3.1.1（main `2eb3972`）
- 提出：使用者實機發現（管理員登入截圖）＋ Muse 瀏覽器實測
- 狀態：僅查證，**未改任何程式**；根因判級與修法流程請 Claude 定

## 現象

視窗高度不足時，側欄內容比視窗高，底部項目被切掉且**完全無法捲動**：

- 信箱 `jerry10655156@gmail.com` 只露出上半部。
- 「切換亮版／暗版」（☀️／🌙）按鈕在信箱之下、完全在畫面外，**點不到、無法切換亮暗**。

## 重現條件

- 正式版任一頁（側欄為全站共用元件）。
- 視窗高度不足以容納側欄全部項目時觸發；**管理員登入項目最多（多了管理員三項），最容易溢出**。
- 實測視窗約 1293×764 已可重現。

## 實測證據（2026-12-23 01:43）

1. 使用者截圖（管理員登入）：側欄由上而下為「一念逍遙／正式版 v3.1.1、目錄、刷怪計算機、星痕計算機、寵物計算機、萬妖果計算機、管理員（公告設定、問題回報管理、前往測試版）」，最後完整可見的是「前往測試版」，信箱只露上半部，亮暗切換按鈕不在畫面內。
2. 瀏覽器實測（未登入，側欄項目與管理員版相近）：漢堡開啟側欄後，四種方式都無法讓側欄移動——滑鼠滾輪下捲 1 頁／2 頁、拖曳、鍵盤 PageDown／End，側欄完全不動。

## 程式查證（正式版 `一念逍遙/shared/`）

### 結構：沒有內層捲動容器，底部區塊就在側欄本體裡

每頁側欄 markup 相同（以正式版 `index.html` 第 297 行為代表）：

```html
<nav class="sidebar" id="sidebar">
  <div class="brand">一念逍遙 <span class="test-badge">正式版</span></div>
  <a>目錄</a>
  <a class="sub">刷怪計算機／萬妖果計算機／星痕計算機／寵物計算機</a>
  <a class="sub admin-only">管理員／公告設定／問題回報管理／前往測試版</a>
  <div class="side-email" id="side-email"></div>
  <button class="btn-theme" id="btn-theme">🌙</button>  ← 最後一個子元素
</nav>
```

信箱（`.side-email`）與亮暗切換（`.btn-theme`）是側欄 flex column 的最後兩個子元素，**不在任何獨立捲動區內**。

### 關鍵 CSS：正式版 `.sidebar` 完全沒有 overflow 設定

`一念逍遙/shared/common.css` 第 20 行：

```css
.sidebar{position:fixed;top:0;left:0;bottom:0;width:220px;z-index:60;
  background:var(--surface);border-right:1px solid var(--line);
  padding:20px 14px;display:flex;flex-direction:column;gap:4px;
  transform:translateX(-100%);transition:transform .22s ease}
```

- 容器以 `top:0;bottom:0` 固定為視窗高，`display:flex;flex-direction:column`。
- **全檔沒有給 `.sidebar` 任何 `overflow-y`**；全檔唯一的 `overflow-y:auto` 在第 209 行 `.pr-listbox`（問題回報下拉選單，與側欄無關）。
- 後果：內容總高 > 視窗高時，flex 子項直接溢出容器下緣被裁切，容器本身不可捲動 → 底部項目永遠到不了。

### 底部釘底靠 margin-top:auto，內容不溢出時正常、溢出時無解

- 第 33 行：`.sidebar .btn-theme{position:static;margin-top:auto;...}`（亮暗按鈕釘底）
- 第 34 行：`.side-auth{margin-top:auto;...}`
- 第 37–39 行 `@media (max-width:899px)`：`.side-email{display:block;margin-top:auto;...}`、`.sidebar .btn-theme{margin-top:8px}`
- 第 36 行：`.side-email{display:none}`（≥900px 隱藏信箱；<900px 才顯示）

`margin-top:auto` 在有剩餘空間時把底部區塊推到最底（外觀正常），但一旦內容溢出，沒有捲動機制可以補救。

### 其他相關點

- 第 180 行 `.sidebar{touch-action:pan-y}`：觸控垂直手勢有放行，但沒有可捲動的內容區，手勢無效。
- `shared/sidebar.js`：只處理開合／邊緣手勢拖曳開關，沒有任何捲動處理。

## 影響範圍：測試版已修、正式版未同步

`一念逍遙/測試版/shared/common.css` 第 20 行的 `.sidebar` **已經有**捲動宣告：

```css
overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;
-webkit-overflow-scrolling:touch;scrollbar-width:thin;
scrollbar-color:var(--line) transparent
```

Git 歷史佐證：commit `eaa0048`「測試版 v39.1.0：雙向資料匯入、更新日誌圖鑑與**側欄捲動修正（正式版維持 v38）**」——側欄捲動修正當時只進測試版，正式版依當時決策維持舊版，之後未同步升上。

- 受影響：正式版全部頁面（共用同一份 `shared/common.css` 與相同 markup），桌面常駐側欄（≥900px）與手機抽屜（<900px）共用同一份 CSS、同一問題。
- 一般使用者（無管理員三項）項目較少、較不易觸發；管理員項目全開時在 764px 高視窗已溢出。

## 請 Claude 判讀

1. **根因確認**：是否即「正式版 `.sidebar` 缺 `overflow-y:auto`，測試版已有修法但未升正式版」？
2. **修法規格**：是否直接把測試版第 20 行的 overflow 相關宣告同步到正式版？需評估副作用——桌面常駐側欄的捲軸外觀、`overscroll-behavior:contain` 與頁面捲動的互動、`sidebar.js` 手勢拖曳（`.dragging`／transform）是否受影響。
3. **流程定級**：測試版已有此寫法、無新東西可在測試版先行驗證，是否走正式版小修直發？請定分級與驗收方式（建議至少含：矮視窗＋管理員項目全開時 `.btn-theme` 可捲到、可見、可點）。
4. **是否補自動化測試**：例如矮視窗下亮暗切換按鈕可達性的迴歸案例，避免日後又被改掉。

（本檔僅查證與彙整證據，未動任何程式、未推其他分支、未觸發 CI。）
