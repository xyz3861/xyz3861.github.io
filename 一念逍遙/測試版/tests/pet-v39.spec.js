// v39 寵物計算機 Playwright 回歸（B-028～B-031、B-033）。
// 以本機 HTTP 靜態伺服器載入測試版寵物頁（同正式站 origin 語意），localStorage 種子模擬本機/舊資料；不連 Firebase 帳號。
// Run #93 根因：file:// 來源 localStorage 在並行 reload 時整體遺失（state+presets 同時消失、session 種子仍在），屬測試環境缺陷。
// 執行：npx playwright test pet-v39.spec.js（需自備 config 或 --config 指向含 testMatch 的設定）
"use strict";
const { test, expect } = require("@playwright/test");
const { isolateOnline } = require('./isolate-online');
isolateOnline(test);
const BASE = (process.env.BASE_URL || "http://127.0.0.1:4173/" + encodeURIComponent("一念逍遙") + "/" + encodeURIComponent("測試版") + "/").replace(/\/?$/, "/");
const PAGE = BASE + encodeURIComponent("寵物計算機") + "/";
const STATE_KEY = "test:guest:chongwu.state.v1";
const PRESETS_KEY = "test:guest:chongwu.presets.v1";

// 登入同步情境用假 firebase：users-test 文件存 localStorage 跨 reload 保留，
// 其餘集合一律空快照；不連線上。寫入紀錄在 window.__petWrites。
function fakeFirebaseInit() {
  const user = { email: "pet@example.test", uid: "u-pet-clear" };
  window.__petWrites = [];
  const emptySnap = { exists: false, metadata: { fromCache: false, hasPendingWrites: false },
    data: () => undefined, forEach: () => {} };
  function docRef(path) {
    return {
      onSnapshot: (...args) => {
        const cb = args.find((a) => typeof a === "function");
        let snap = emptySnap;
        if (path === "users-test/" + user.uid) {
          try {
            const raw = localStorage.getItem("__petCloudDoc");
            if (raw) snap = { exists: true, metadata: { fromCache: false, hasPendingWrites: false },
              data: () => JSON.parse(raw), forEach: () => {} };
          } catch (e) {}
        }
        setTimeout(() => cb(snap), 0);
        return () => {};
      },
      get: () => Promise.resolve(emptySnap),
      set: (v) => {
        window.__petWrites.push({ path, v: JSON.parse(JSON.stringify(v)) });
        if (path === "users-test/" + user.uid) {
          try {
            const prev = JSON.parse(localStorage.getItem("__petCloudDoc") || "{}");
            localStorage.setItem("__petCloudDoc", JSON.stringify(Object.assign(prev, v)));
          } catch (e) {}
        }
        return Promise.resolve();
      },
      update: () => Promise.resolve(),
      delete: () => Promise.resolve(),
    };
  }
  function query() {
    return { where: query, orderBy: query, limit: query,
      onSnapshot: (...args) => { const cb = args.find((a) => typeof a === "function");
        setTimeout(() => cb(emptySnap), 0); return () => {}; },
      get: () => Promise.resolve(emptySnap) };
  }
  const db = { collection: (name) => ({ doc: (id) => docRef(name + "/" + id),
    where: query, orderBy: query, limit: query,
    onSnapshot: (...args) => { const cb = args.find((a) => typeof a === "function");
      setTimeout(() => cb(emptySnap), 0); return () => {}; },
    add: () => Promise.resolve(docRef(name + "/auto")) }) };
  function firestoreFn() { return db; }
  firestoreFn.FieldValue = { serverTimestamp: () => Date.now() };
  function authFn() {
    return { currentUser: user,
      onAuthStateChanged: (cb) => { setTimeout(() => cb(user), 0); return () => {}; },
      getRedirectResult: () => Promise.resolve(null),
      signOut: () => Promise.resolve() };
  }
  authFn.GoogleAuthProvider = function () {};
  window.firebase = { apps: [{}], initializeApp: () => ({}), auth: authFn, firestore: firestoreFn };
}

async function open(page, state, presets, opts) {
  const uid = (opts && opts.uid) || "guest";
  if (opts && opts.mockAuth) {
    await page.route("**gstatic.com/**", (r) => r.abort());
    await page.addInitScript(fakeFirebaseInit);
  }
  // 故障注入與種子合併於同一 addInitScript：注入先於種子守衛執行，
  // 不依賴多個 addInitScript 的註冊順序（opts.faultSession 時啟用）。
  await page.addInitScript(([sk, pk, st, pr, u, fault]) => {
    if (fault) {
      try {
        if (localStorage.getItem("__throwSession")) {
          Object.defineProperty(window, "sessionStorage",
            { get() { throw new Error("SecurityError simulated"); } });
          window.__petFaultInjected = true;
        }
      } catch (e) { window.__petFaultInjected = false; }
    }
    // addInitScript 每次導航（含 reload）都會執行；只種子一次，
    // 否則 reload 驗證會被舊種子覆寫回初始狀態。
    // fail-closed：sessionStorage 存取或寫入驗證任一失敗，一律不種子——
    // 首次載入會因缺種子明確失敗，reload 則保留產品已保存狀態，
    // 絕不吞掉例外後重新種子覆寫清空結果。
    // 根因紀錄區分：已重現機制＝舊邏輯吞 sessionStorage 例外後重新種子，
    // 可精確重現 #89 現象（清空後 reload 回仙品）；#89 實際原因未證實
    // （CI log 無 sessionStorage 例外證據、當時 reload 前未斷言 localStorage），
    // 不宣稱即為該機制。fail-closed＋reload 前斷言使同類失敗可定位。
    try {
      if (sessionStorage.getItem("__petV39Seeded")) return;
      sessionStorage.setItem("__petV39Seeded", "1");
      if (sessionStorage.getItem("__petV39Seeded") !== "1") return;
    } catch (e) { return; }
    localStorage.clear();
    localStorage.setItem("changelogPopupSeen:test", "999999"); // 新版本通知由 changelog.spec.js 驗證，這裡不讓它擋住點擊
    if (u !== "guest") { localStorage.setItem("test:currentUid", u); localStorage.setItem("test:firebaseProject", "yinian-test"); } // 已換過資料庫、登入中的裝置
    if (st) localStorage.setItem(sk, JSON.stringify(st));
    if (pr) localStorage.setItem(pk, JSON.stringify(pr));
  }, ["test:" + uid + ":chongwu.state.v1", "test:" + uid + ":chongwu.presets.v1",
    state || null, presets || null, uid, !!(opts && opts.faultSession)]);
  await page.goto(PAGE);
}

// 清空後、reload 前直接斷言 localStorage 已同步保存（產品 save 為同步寫入，
// 不靠等待）：目前與目標全部恢復預設、已保存方案逐字不變。
async function expectClearedStorage(page, stateKey, presetsKey, presetBefore) {
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), stateKey);
  for (const i of [1, 2, 3]) {
    expect(saved["pet" + i + "-cur-grade"]).toBe("無寵物");
    for (const j of [0, 1, 2]) expect(saved["pet" + i + "-cur-lv" + j]).toBe("未啟動");
  }
  expect(Object.keys(saved).filter((k) => /^bag-/.test(k))).toEqual([]); /* 背包已移除 */
  for (const k of Object.keys(saved).filter((x) => x.includes("-tgt-"))) expect(saved[k], k).toBe("維持原狀");
  expect(await page.evaluate((k) => localStorage.getItem(k), presetsKey)).toBe(presetBefore);
}

// 五階段診斷快照：DOM／記憶體 getState／localStorage／sessionStorage 種子／雲端寫入。
// 任一階段目標遺失時，失敗訊息直接指出遺失層級，不靠猜測。
async function petSnapshot(page, stateKey, presetsKey) {
  return page.evaluate(([sk, pk]) => {
    const saved = JSON.parse(localStorage.getItem(sk) || "null");
    const mem = window.__petV39 && window.__petV39.getState ? window.__petV39.getState() : null;
    const writes = (window.__petWrites || []).filter((w) => w.path.indexOf("users-test/") === 0 && !("changelogReadSeq" in w.v));
    const last = writes[writes.length - 1];
    return {
      dom: { cur: document.getElementById("pet1-cur-grade").value,
        tgt: document.getElementById("pet1-tgt-grade").value,
        tgtLv0: document.getElementById("pet1-tgt-lv0").value,
        p3: document.getElementById("pet3-cur-grade").value },
      memory: mem && { cur: mem["pet1-cur-grade"], tgt: mem["pet1-tgt-grade"], p3: mem["pet3-cur-grade"] },
      local: saved && { cur: saved["pet1-cur-grade"], tgt: saved["pet1-tgt-grade"],
        tgtLv0: saved["pet1-tgt-lv0"], p3: saved["pet3-cur-grade"] },
      presets: localStorage.getItem(pk),
      activePresetId: localStorage.getItem(sk.replace("chongwu.state.v1", "chongwu.activePresetId.v1")),
      sessionSeeded: (() => { try { return sessionStorage.getItem("__petV39Seeded"); } catch (e) { return "throw"; } })(),
      cloud: last ? { cur: last.v.testChongwuSettings["pet1-cur-grade"],
        tgt: last.v.testChongwuSettings["pet1-tgt-grade"],
        presets: last.v.testChongwuPresets } : null,
    };
  }, [stateKey, presetsKey]);
}
async function expectStage(page, stage, stateKey, presetsKey, presetBefore, want) {
  const snap = await petSnapshot(page, stateKey, presetsKey);
  const msg = stage + " " + JSON.stringify(snap);
  expect(snap.dom.cur, msg).toBe(want.cur);
  const cleared = want.cur === "無寵物", tgt = cleared ? "維持原狀" : "仙品+2", tgtLv0 = cleared ? "維持原狀" : "20"; /* 清空＝全部恢復預設 */
  expect(snap.dom.tgt, msg).toBe(tgt);
  expect(snap.dom.p3, msg).toBe(want.p3);
  expect(snap.memory, msg).toEqual({ cur: want.cur, tgt, p3: want.p3 });
  expect(snap.local, msg).toEqual({ cur: want.cur, tgt, tgtLv0, p3: want.p3 });
  expect(snap.presets, msg).toBe(presetBefore);
  return snap;
}

async function expectClearedUI(page) {
  await expect(page.locator("#pet1-cur-grade")).toHaveValue("無寵物");
  await expect(page.locator("#pet1-cur-lv0")).toHaveValue("未啟動");
  await expect(page.locator("#pet3-cur-grade")).toHaveValue("無寵物");
  await expect(page.locator("#pet1-tgt-grade")).toHaveValue("維持原狀");
}

test("預設：未用卡片自動收合、下拉新名與自訂元件標記", async ({ page }) => {
  await open(page);
  await expect(page.locator("#pet1-body")).toBeHidden();
  await expect(page.locator("#pet1-summary")).toContainText("未使用");
  await page.click("#pet1-toggle");
  await expect(page.locator("#pet1-body")).toBeVisible();
  const selects = page.locator("select[data-custom-select]");
  await expect(selects).toHaveCount(24);
  const gradeTexts = await page.$$eval("#pet1-cur-grade option", (os) => os.map((o) => o.textContent));
  expect(gradeTexts).toContain("下品");
  expect(gradeTexts).toContain("珍品+2");
  expect(gradeTexts).not.toContain("未培養");
  expect(gradeTexts).not.toContain("白");
  // 未達靈品：天地人欄位與快捷隱藏、解鎖提示顯示
  await expect(page.locator("#pet1-cur-lv0-field")).toBeHidden();
  await expect(page.locator("#pet1-cur-shortcuts")).toBeHidden();
  await expect(page.locator("#pet1-cur-unlock")).toContainText("無寵物時天地人上限 0");
});

test("仙品+2 30/20/20：不得單降19、快捷一次完整操作", async ({ page }) => {
  await open(page, {
    "pet1-cur-grade": "仙品+2", "pet1-cur-lv2": "30", "pet1-cur-lv1": "20", "pet1-cur-lv0": "20",
  });
  await expect(page.locator("#pet1-body")).toBeVisible();
  const disabled = async (id, v) => page.$eval(`#${id} option[value="${v}"]`, (o) => o.disabled);
  expect(await disabled("pet1-cur-lv0", "19")).toBe(true); // 人靈
  expect(await disabled("pet1-cur-lv1", "19")).toBe(true); // 地靈
  expect(await disabled("pet1-cur-lv2", "19")).toBe(false); // 天靈可降
  const btns = page.locator("#pet1-cur-shortcuts .shortcut-btn");
  await expect(btns).toHaveCount(3);
  // 目前／目標組皆顯示化1/化2/化3，底層 data-level 仍為 10/20/30
  await expect(btns).toHaveText(["化1", "化2", "化3"]);
  expect(await btns.evaluateAll((bs) => bs.map((b) => b.dataset.level))).toEqual(["10", "20", "30"]);
  const tgtBtns = page.locator("#pet1-tgt-shortcuts .shortcut-btn");
  await expect(tgtBtns).toHaveText(["化1", "化2", "化3"]);
  expect(await tgtBtns.evaluateAll((bs) => bs.map((b) => b.dataset.level))).toEqual(["10", "20", "30"]);
  // 手機寬度下化1/化2/化3 仍可見可點（與電腦版同一組按鈕）
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(btns.filter({ hasText: /^化2$/ })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 800 });
  const before = await page.evaluate(() => window.__petV39.renderCount());
  await btns.filter({ hasText: /^化1$/ }).click();
  await expect(btns.filter({ hasText: /^化1$/ })).toHaveClass(/active/);
  await expect(btns.filter({ hasText: /^化1$/ })).toHaveAttribute("aria-pressed", "true");
  const after = await page.evaluate(() => window.__petV39.renderCount());
  expect(after - before).toBe(1); // 中間狀態不計算
  for (const id of ["pet1-cur-lv0", "pet1-cur-lv1", "pet1-cur-lv2"]) {
    await expect(page.locator("#" + id)).toHaveValue("10");
  }
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), STATE_KEY);
  expect(saved["pet1-cur-lv0"]).toBe("10");
});

test("清空設定：二次確認、目前與目標都恢復預設、方案不動、重新整理維持", async ({ page }) => {
  const presets = [{ id: 1, name: "舊方案", state: { "pet1-cur-grade": "仙品" }, updated_at: 1 }];
  await open(page, {
    "pet1-cur-grade": "仙品", "pet1-cur-lv0": "10", "pet1-cur-lv1": "10", "pet1-cur-lv2": "10",
    "pet1-tgt-grade": "仙品+2", "pet1-tgt-lv0": "20", "pet3-cur-grade": "藍",
  }, presets);
  const presetBefore = await page.evaluate((k) => localStorage.getItem(k), PRESETS_KEY);
  await expectStage(page, "階段1清空前", STATE_KEY, PRESETS_KEY, presetBefore, { cur: "仙品", p3: "藍" });
  await page.click("#btn-reset");
  await expect(page.locator("#btn-reset")).toHaveText("確認清空");
  await expect(page.locator("#pet1-cur-grade")).toHaveValue("仙品"); // 按一次不清
  await page.click("#btn-reset");
  await expect(page.locator("#pet1-cur-grade")).toHaveValue("無寵物");
  await expect(page.locator("#pet1-cur-lv0")).toHaveValue("未啟動");
  await expect(page.locator("#pet3-cur-grade")).toHaveValue("無寵物");
  await expect(page.locator("#pet1-tgt-grade")).toHaveValue("維持原狀"); // 目標也恢復預設
  await expect(page.locator("#reset-notice")).toContainText("已清空目前輸入，方案未變更。");
  expect(await page.evaluate((k) => localStorage.getItem(k), PRESETS_KEY)).toBe(presetBefore);
  // reload 前先證明 localStorage 已是清空狀態，區分產品保存與測試種子問題
  await expectClearedStorage(page, STATE_KEY, PRESETS_KEY, presetBefore);
  const s2 = await expectStage(page, "階段2清空後", STATE_KEY, PRESETS_KEY, presetBefore, { cur: "無寵物", p3: "無寵物" });
  expect(s2.cloud).toBeNull(); // 訪客無雲端寫入
  expect(s2.activePresetId).toBe("null"); // 解除方案關聯、方案列表不變
  // 立即重新整理
  await page.reload();
  await expectClearedUI(page);
  await expectClearedStorage(page, STATE_KEY, PRESETS_KEY, presetBefore);
  await expectStage(page, "階段3立即reload", STATE_KEY, PRESETS_KEY, presetBefore, { cur: "無寵物", p3: "無寵物" });
  // 延遲重新整理（跨過雲端寫入 debounce 窗口後再 reload，情境本身非修正手段）
  await page.waitForTimeout(1100);
  await page.reload();
  await expectClearedUI(page);
  await expectClearedStorage(page, STATE_KEY, PRESETS_KEY, presetBefore);
  await expectStage(page, "階段4延遲reload跨debounce", STATE_KEY, PRESETS_KEY, presetBefore, { cur: "無寵物", p3: "無寵物" });
  // 關閉重開：同 context 新分頁（無種子 init script）讀同一 localStorage
  const page2 = await page.context().newPage();
  await page2.goto(PAGE);
  await expectClearedUI(page2);
  await expectClearedStorage(page2, STATE_KEY, PRESETS_KEY, presetBefore);
  await expectStage(page2, "階段5關閉重開", STATE_KEY, PRESETS_KEY, presetBefore, { cur: "無寵物", p3: "無寵物" });
  await page2.close();
});

test("清空後 sessionStorage 例外：fail-closed 不重新種子（Run #89 回歸）", async ({ page }) => {
  // 故障注入與種子在 open() 同一 addInitScript 內依序執行（注入→守衛），
  // 無註冊順序依賴。flag 存在時 sessionStorage 存取丟例外，模擬守衛失效
  // 情境：舊邏輯吞例外後重新種子仙品，fail-closed 必須保留清空狀態。
  // 此為已重現機制之回歸，不宣稱為 #89 實際原因（見 open() 根因紀錄）。
  const presets = [{ id: 1, name: "舊方案", state: { "pet1-cur-grade": "仙品" }, updated_at: 1 }];
  await open(page, {
    "pet1-cur-grade": "仙品", "pet1-cur-lv0": "10", "pet1-cur-lv1": "10", "pet1-cur-lv2": "10",
    "pet1-tgt-grade": "仙品+2", "pet1-tgt-lv0": "20", "pet3-cur-grade": "藍",
  }, presets, { faultSession: true });
  // 首次載入 flag 未設：注入未生效、種子正常（防注入誤觸發假通過）
  expect(await page.evaluate(() => window.__petFaultInjected)).toBeUndefined();
  await expect(page.locator("#pet1-cur-grade")).toHaveValue("仙品");
  const presetBefore = await page.evaluate((k) => localStorage.getItem(k), PRESETS_KEY);
  await page.click("#btn-reset");
  await page.click("#btn-reset");
  await expectClearedStorage(page, STATE_KEY, PRESETS_KEY, presetBefore);
  await page.evaluate(() => localStorage.setItem("__throwSession", "1"));
  await page.reload();
  // 注入確實生效：標記為 true 且 sessionStorage 存取實際丟例外
  expect(await page.evaluate(() => window.__petFaultInjected)).toBe(true);
  expect(await page.evaluate(() => {
    try { sessionStorage.getItem("__petV39Seeded"); return "no-throw"; }
    catch (e) { return e.message; }
  })).toBe("SecurityError simulated");
  await expectClearedUI(page);
  await expectClearedStorage(page, STATE_KEY, PRESETS_KEY, presetBefore);
});

test("清空設定登入同步：雲端寫入清空狀態、方案不變、reload 維持", async ({ page }) => {
  const uid = "u-pet-clear";
  const stateKey = "test:" + uid + ":chongwu.state.v1";
  const presetsKey = "test:" + uid + ":chongwu.presets.v1";
  const presets = [{ id: 1, name: "舊方案", state: { "pet1-cur-grade": "仙品" }, updated_at: 1 }];
  await open(page, {
    "pet1-cur-grade": "仙品", "pet1-cur-lv0": "10", "pet1-cur-lv1": "10", "pet1-cur-lv2": "10",
    "pet1-tgt-grade": "仙品+2", "pet1-tgt-lv0": "20", "pet3-cur-grade": "藍",
  }, presets, { uid, mockAuth: true });
  await expect(page.locator("#pet1-cur-grade")).toHaveValue("仙品");
  await expect(page.locator("#btn-reset")).toBeEnabled(); // 首次雲端快照完成解鎖
  const presetBefore = await page.evaluate((k) => localStorage.getItem(k), presetsKey);
  await page.click("#btn-reset");
  await page.click("#btn-reset");
  await expectClearedUI(page);
  await expectClearedStorage(page, stateKey, presetsKey, presetBefore);
  // 雲端寫入（debounce 後）必須是清空後狀態，不得回填舊仙品或動方案
  await expect.poll(async () => {
    const writes = await page.evaluate(() => window.__petWrites.filter((w) => w.path.indexOf("users-test/") === 0 && !("changelogReadSeq" in w.v)));
    const last = writes[writes.length - 1];
    return last && last.v.testChongwuSettings && last.v.testChongwuSettings["pet1-cur-grade"];
  }).toBe("無寵物");
  const writes = await page.evaluate(() => window.__petWrites.filter((w) => w.path.indexOf("users-test/") === 0 && !("changelogReadSeq" in w.v)));
  const last = writes[writes.length - 1].v;
  expect(last.testChongwuSettings["pet3-cur-grade"]).toBe("無寵物"); expect("bag-body" in last.testChongwuSettings).toBe(false);
  expect(last.testChongwuSettings["pet1-tgt-grade"]).toBe("維持原狀");
  expect(last.testChongwuSettings["pet1-tgt-lv0"]).toBe("維持原狀");
  expect(last.testChongwuPresets).toEqual(presets);
  const ls = await expectStage(page, "登入階段debounce雲端寫入後", stateKey, presetsKey, presetBefore, { cur: "無寵物", p3: "無寵物" });
  expect(ls.cloud).toEqual({ cur: "無寵物", tgt: "維持原狀", presets });
  await page.reload();
  await expectClearedUI(page);
  await expectClearedStorage(page, stateKey, presetsKey, presetBefore);
  await expectStage(page, "登入階段reload", stateKey, presetsKey, presetBefore, { cur: "無寵物", p3: "無寵物" });
});

test("目前非法舊資料：保留原始、標示該隻、暫停整體計算", async ({ page }) => {
  await open(page, {
    "pet1-cur-grade": "仙品", "pet1-cur-lv2": "10", "pet1-cur-lv1": "10", "pet1-cur-lv0": "9",
  });
  await expect(page.locator("#pet1-body")).toBeVisible();
  await expect(page.locator("#pet1-summary")).toContainText("需修正");
  await expect(page.locator("#pet1-errors")).toContainText("突破仙品須天地人全部達 10 級");
  await expect(page.locator("#out-summary")).toContainText("禁止計算");
  await expect(page.locator("#out-summary")).not.toContainText("尚缺");
  await expect(page.locator("#pet1-cur-lv0")).toHaveValue("9"); // 原始值未被改寫
});

test("未達靈品舊靈脈：隱藏欄位＋設0二次確認修正入口", async ({ page }) => {
  await open(page, { "pet1-cur-grade": "紫", "pet1-cur-lv2": "5" });
  await expect(page.locator("#pet1-cur-lv2-field")).toBeHidden();
  await expect(page.locator("#pet1-cur-fix0")).toBeVisible();
  await expect(page.locator("#out-summary")).toContainText("禁止計算");
  await page.click("#pet1-cur-fix0");
  await expect(page.locator("#pet1-cur-fix0")).toHaveText("確認將天地人設為 0");
  await expect(page.locator("#pet1-cur-lv2")).toHaveValue("5");
  await page.click("#pet1-cur-fix0");
  await expect(page.locator("#pet1-cur-lv2")).toHaveValue("未啟動");
  await expect(page.locator("#out-summary")).not.toContainText("禁止計算");
});

test("目標補齊明細與化形依有效等級（案例A）", async ({ page }) => {
  await open(page, {
    "pet1-cur-grade": "靈品+5", "pet1-cur-lv2": "6", "pet1-cur-lv1": "7", "pet1-cur-lv0": "8",
    "pet1-tgt-grade": "仙品", "pet1-tgt-lv2": "6", "pet1-tgt-lv1": "7", "pet1-tgt-lv0": "8",
  });
  await expect(page.locator("#hint-pet1")).toContainText("一階化形");
  await page.click("#result-details summary");
  await expect(page.locator("#out-body")).toContainText("需要");
  /* 本體明細三隻同一排、不超出框（宇澤 2026-12-25） */
  for (const width of [320, 360, 411, 1200]) {
    await page.setViewportSize({ width, height: 800 });
    const at = await page.locator("#out-body .stat").evaluateAll((l) => l.map((e) => ({ y: Math.round(e.getBoundingClientRect().y), fit: e.scrollWidth <= e.clientWidth, lines: e.querySelector(".v").innerText.split("\n").length })));
    expect(at.length).toBe(3); expect(new Set(at.map((x) => x.y)).size).toBe(1); expect(at.every((x) => x.fit && x.lines === 3)).toBe(true);
  }
  await expect(page.locator("#result-details")).not.toContainText("前置補齊");
  await expect(page.locator("#out-summary")).toContainText("尚缺");
});

test("目標沒改就跟著目前、未培養舊值顯示下品", async ({ page }) => {
  await open(page, {
    "pet1-cur-grade": "靈品", "pet1-cur-lv0": "10", "pet1-cur-lv1": "10", "pet1-cur-lv2": "10",
    "pet2-cur-grade": "未培養",
  });
  expect(await page.$eval("#pet1-tgt-grade", (s) => s.options[s.selectedIndex].textContent)).toBe("靈品");
  expect(await page.$eval("#pet1-tgt-lv0", (s) => s.options[s.selectedIndex].textContent)).toBe("10");
  await page.evaluate(() => document.getElementById("pet1-tgt-lv0").dispatchEvent(new Event("input", { bubbles: true })));
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), STATE_KEY);
  expect(saved["pet2-cur-grade"]).toBe("未培養"); // 原始代碼保留
  await page.click("#pet2-toggle");
  const shown = await page.$eval("#pet2-cur-grade", (s) => s.options[s.selectedIndex].textContent);
  expect(shown).toBe("下品");
  // hidden 舊值選項不進自訂清單：下品恰一項，選它對應原始「白」不偏移
  if (await page.locator("#pet2-body").evaluate((el) => el.hidden)) {
    await page.click("#pet2-toggle");
  }
  await expect(page.locator("#pet2-body")).toBeVisible();
  await page.locator("#pet2-cur-grade").dispatchEvent("mousedown");
  const opts = page.locator("#pet2-cur-grade-cs-list .cs-option");
  await expect(opts.filter({ hasText: "下品" })).toHaveCount(1);
  await opts.filter({ hasText: "下品" }).click();
  await expect(page.locator("#pet2-cur-grade")).toHaveValue("白");
});
