# CI 安裝優化合併版 Workflow（B-035 ＋ ci-speed ①②）— 待 Claude 核對

- 日期：2026-12-22
- 狀態：**未上線、未推送至任何 workflow 位置**。本檔只是合併提案，workflow 本體在同目錄 `ci-speed-emulator-tests.yml`。
- 背景：Run #122 的 cross round 2 firefox Job 卡在「安裝 firefox」（`playwright install --with-deps` 的 apt 相依安裝）逾 14 分鐘。使用者指示不等 #122、直接先做安裝優化，照 Claude 的 ci-speed 草稿執行；workflow 檔案之後由 Claude 用 GitHub App 權限推送。
- 來源三份：
  1. 現行 workflow：repo `xyz3861/xyz3861.github.io` 的 `.github/workflows/emulator-tests.yml`（自本機 worktree `verify/v3.1.0` 讀，與 main 現行版同內容）。
  2. B-035 CI 安裝優化最終版：`~/workspace/total-delivery/pkg/03-CI-YAML最終版/emulator-tests.yml`（含同目錄說明檔與差異 diff）。
  3. Claude ci-speed 草稿：collab/review 分支 `collab/claude/ci-speed/`（`README.md`、`emulator-tests.proposed.yml`、`cross-order.patch`、`ci_sim.py`、`ci_sim2.py`）。
- 合併原則：**以 B-035 為底**（安裝步驟、runner 固定、快取 key、逾時全套），**疊加 ci-speed ①②**（WebKit UI 分片、Rules 移 checks）。ci-speed ③ 是測試檔 patch（`cross-order.patch`），不是 YAML，未併入本檔，見「待 Claude 判讀」第 2 點。
- 不動的東西：rounds 語意（1／3）不變、push 觸發條件（main ＋ 路徑）不變、測試與斷言不刪不放寬、Job 總數不變（19 並行上限內）。

## 合併版 YAML 全文

同目錄另存本體 `ci-speed-emulator-tests.yml`，以下內容與該檔逐字相同：

```yaml
# CI 合併版（2026-12-22，Muse 合併，未上線）：B-035 安裝優化最終版為底 ＋ Claude ci-speed 草稿 ①②。
# B-035：固定 ubuntu-24.04、cache 精確瀏覽器、安裝 step timeout 8 分、
# cache 命中先 smoke（30 秒 timeout）成功略過 apt、安裝耗時 log。
# ci-speed：① WebKit UI 切三片，第 3 片交同輪 chromium Job；② Emulator Rules 移至 checks 依輪數執行。
# ci-speed ③（cross 測試順序調整）是測試檔 patch，不在本 YAML，另行處理。
# 待 Claude 核對後由 Claude 推送至 .github/workflows/emulator-tests.yml。
name: 一念逍遙自動化驗收

on:
  workflow_dispatch:
    inputs:
      rounds:
        description: '驗收輪數（3 = 同一 Commit 三輪十八 Job 平行）'
        type: choice
        options: ['1', '3']
        default: '3'
  push:
    branches: [main]
    paths:
      - '一念逍遙/測試版/**'
      - '.github/workflows/emulator-tests.yml'

permissions:
  contents: read

# push：新 Commit 取消過時同 ref CI；workflow_dispatch 手動驗收獨立 group（含 run_id），不互相取消、不被 push 取消
concurrency:
  group: ${{ github.event_name == 'workflow_dispatch' && format('manual-acceptance-{0}', github.run_id) || format('push-ci-{0}', github.ref) }}
  cancel-in-progress: ${{ github.event_name == 'push' }}

# v36 第二階段（方案 A＋部分 D）：UI 與 cross 拆獨立平行 Job。
# rounds=3 時共 18 個測試 Job（3 輪 × 3 瀏覽器 × UI/cross）＋ checks 1 個＋彙總 1 個；
# checks 與 18 個測試 Job 同時執行（最多 19 個並行，在免費方案上限 20 內），彙總最後執行。
# ESLint、npm audit 只執行一次（checks）；Node 測試維持每輪執行（每輪 UI chromium Job）；
# Emulator Rules 改在 checks 依輪數重複執行，總次數不變（ci-speed ②）。每輪每瀏覽器覆蓋不變：
# UI 142 項（含既有跳過 1）、cross 25 項、dialogue-site 1 項。
# 並行數仍為 19（上限 20）：不新增 Job，只重新配對長短工作（ci-speed ①）。
jobs:
  checks:
    name: checks (ESLint + npm audit 一次；Emulator Rules 依輪數執行)
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    defaults:
      run:
        working-directory: 一念逍遙/測試版/tests
    steps:
      - uses: actions/checkout@v4
      - name: 量測基準（Runner 規格）
        run: |
          echo "suite=checks commit=$GITHUB_SHA" >> "$GITHUB_STEP_SUMMARY"
          echo "nproc=$(nproc)" >> "$GITHUB_STEP_SUMMARY"
          free -m | head -2 >> "$GITHUB_STEP_SUMMARY"
          date +%s > /tmp/job-start
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
          cache-dependency-path: 一念逍遙/測試版/tests/package-lock.json
      - uses: actions/setup-java@v4
        with: { distribution: temurin, java-version: 17 }
      - name: 快取 Firebase Emulator
        uses: actions/cache@v4
        with:
          path: ~/.cache/firebase/emulators
          key: firebase-emulators-${{ runner.os }}-${{ hashFiles('一念逍遙/測試版/tests/package-lock.json') }}
      - name: 安裝測試套件
        timeout-minutes: 5
        run: npm ci --prefer-offline --no-audit --no-fund
      - name: ESLint 程式碼檢測（只執行一次）
        run: time npm run lint
      - name: npm audit（僅報告，不阻擋、不自動升級，只執行一次）
        continue-on-error: true
        run: npm audit --audit-level=high || true
      - name: Firebase Emulator Rules 測試（每輪一次，次數＝驗收輪數）
        if: ${{ !cancelled() }}
        env:
          ROUNDS: ${{ github.event_name == 'workflow_dispatch' && inputs.rounds == '3' && '3' || '1' }}
        run: |
          STATUS=0
          for r in $(seq 1 "$ROUNDS"); do
            echo "=== Rules 第 $r / $ROUNDS 輪 ==="
            time npm run test:emulator || STATUS=1
          done
          exit $STATUS
      - name: Job 耗時彙總
        if: always()
        run: echo "job-seconds=$(( $(date +%s) - $(cat /tmp/job-start) ))" >> "$GITHUB_STEP_SUMMARY"

  ui:
    name: test (ui, round ${{ matrix.round }}, ${{ matrix.browser }})
    runs-on: ubuntu-24.04
    timeout-minutes: 25
    strategy:
      fail-fast: false
      matrix:
        round: ${{ github.event_name == 'workflow_dispatch' && inputs.rounds == '3' && fromJSON('[1,2,3]') || fromJSON('[1]') }}
        browser: [chromium, firefox, webkit]
    defaults:
      run:
        working-directory: 一念逍遙/測試版/tests
    steps:
      - uses: actions/checkout@v4
      - name: 量測基準（Runner 規格）
        run: |
          echo "suite=ui round=${{ matrix.round }} browser=${{ matrix.browser }} commit=$GITHUB_SHA" >> "$GITHUB_STEP_SUMMARY"
          echo "nproc=$(nproc)" >> "$GITHUB_STEP_SUMMARY"
          free -m | head -2 >> "$GITHUB_STEP_SUMMARY"
          date +%s > /tmp/job-start
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
          cache-dependency-path: 一念逍遙/測試版/tests/package-lock.json
      # UI Job 不需要 Java 與 Firebase Emulator，不初始化（方案 D）
      - name: 安裝測試套件
        timeout-minutes: 5
        run: npm ci --prefer-offline --no-audit --no-fund
      - name: Node 自動化測試（含 fast-check，每輪 chromium 執行）
        if: matrix.browser == 'chromium'
        run: time npm test
      - name: 快取 Playwright 瀏覽器
        id: pw-cache
        uses: actions/cache@v4
        with:
          path: ~/.cache/ms-playwright
          key: playwright-ubuntu24.04-${{ runner.arch }}-${{ matrix.browser }}-lock-${{ hashFiles('一念逍遙/測試版/tests/package-lock.json') }}
      - name: 安裝 ${{ matrix.browser }}（精確瀏覽器＋逾時＋耗時 log）
        timeout-minutes: 8
        env:
          DEBIAN_FRONTEND: noninteractive
          PW_BROWSER: ${{ matrix.browser }}
          PW_CACHE_HIT: ${{ steps.pw-cache.outputs.cache-hit }}
        run: |
          set -euo pipefail
          START=$(date +%s)
          finish() { rc=$?; echo "[install] exit=$rc seconds=$(( $(date +%s) - START )) browser=$PW_BROWSER" | tee -a "$GITHUB_STEP_SUMMARY" || true; exit "$rc"; }
          trap finish EXIT
          echo "[install] start=$(date -u +%FT%TZ) browser=$PW_BROWSER cache-hit=$PW_CACHE_HIT playwright=$(npx playwright --version)" | tee -a "$GITHUB_STEP_SUMMARY"
          smoke() { timeout --signal=TERM --kill-after=5s 30s node -e "const pw=require('@playwright/test'); const b=pw[process.env.PW_BROWSER]; if(!b) process.exit(2); b.launch().then(async x=>{await x.close(); console.log('[install] smoke ok')}).catch(e=>{console.error('[install] smoke fail:',e.stack||e.message); process.exit(1)})"; }
          run_smoke() {
            local label="$1" s rc
            s=$(date +%s)
            set +e
            smoke 2>&1 | tee -a "$GITHUB_STEP_SUMMARY"
            rc=${PIPESTATUS[0]}
            set -e
            echo "[install] smoke label=$label exit=$rc seconds=$(( $(date +%s) - s )) timeout=30s" | tee -a "$GITHUB_STEP_SUMMARY"
            if [ "$rc" -eq 124 ]; then echo "::error::smoke 逾時(30s) label=$label browser=$PW_BROWSER" | tee -a "$GITHUB_STEP_SUMMARY"; fi
            return "$rc"
          }
          if [ "$PW_CACHE_HIT" = "true" ] && run_smoke cache-hit; then
            echo "[install] cache hit + smoke ok，略過 apt install-deps" | tee -a "$GITHUB_STEP_SUMMARY"
          elif [ "$PW_CACHE_HIT" = "true" ]; then
            echo "[install] cache hit 但 smoke 失敗，補裝系統相依" | tee -a "$GITHUB_STEP_SUMMARY"
            set +e
            timeout 360 npx playwright install-deps "$PW_BROWSER" 2>&1 | tee -a "$GITHUB_STEP_SUMMARY"
            rc=${PIPESTATUS[0]}
            set -e
            if [ "$rc" -ne 0 ]; then echo "::error::install-deps 逾時或失敗 browser=$PW_BROWSER exit=$rc" | tee -a "$GITHUB_STEP_SUMMARY"; exit "$rc"; fi
            run_smoke after-install-deps || { rc=$?; echo "::error::smoke after-install-deps 失敗 browser=$PW_BROWSER exit=$rc" | tee -a "$GITHUB_STEP_SUMMARY"; exit "$rc"; }
          else
            echo "[install] cache miss，安裝精確瀏覽器 $PW_BROWSER" | tee -a "$GITHUB_STEP_SUMMARY"
            set +e
            timeout 420 npx playwright install --with-deps "$PW_BROWSER" 2>&1 | tee -a "$GITHUB_STEP_SUMMARY"
            rc=${PIPESTATUS[0]}
            set -e
            if [ "$rc" -ne 0 ]; then echo "::error::playwright install 逾時(420s)或失敗 browser=$PW_BROWSER exit=$rc" | tee -a "$GITHUB_STEP_SUMMARY"; exit "$rc"; fi
            run_smoke after-install || { rc=$?; echo "::error::smoke after-install 失敗 browser=$PW_BROWSER exit=$rc" | tee -a "$GITHUB_STEP_SUMMARY"; exit "$rc"; }
          fi
          echo "[install] done cache-size=$(du -sh ~/.cache/ms-playwright 2>/dev/null | cut -f1)" | tee -a "$GITHUB_STEP_SUMMARY"
      - name: Playwright 瀏覽器測試（UI workers=2）
        env:
          BASE_URL: http://127.0.0.1:8765/一念逍遙/測試版/
        run: |
          python3 -m http.server 8765 --bind 127.0.0.1 --directory "$GITHUB_WORKSPACE" > /tmp/yinian-server.log 2>&1 &
          SERVER_PID=$!
          trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT
          curl --fail --retry 5 --retry-connrefused http://127.0.0.1:8765/
          if [ "${{ matrix.browser }}" != "webkit" ]; then
            time npm run test:ui:${{ matrix.browser }}
            exit $?
          fi
          # WebKit 分三片：第 1、2 片在此，第 3 片在同輪 chromium Job。
          # PW_BROWSER 只影響輸出目錄名稱，分開才不會蓋掉前一片的失敗紀錄。
          STATUS=0
          for n in 1 2; do
            PW_BROWSER=webkit-p$n npm run test:ui -- --project=webkit --shard=$n/3 || STATUS=1
          done
          exit $STATUS
      - name: 快取 Playwright WebKit（chromium Job 代跑第 3 片）
        if: ${{ !cancelled() && matrix.browser == 'chromium' }}
        id: wk-cache
        uses: actions/cache@v4
        with:
          path: ~/.cache/ms-playwright-webkit
          key: playwright-p3-${{ runner.os }}-webkit-${{ hashFiles('一念逍遙/測試版/tests/package-lock.json') }}
      # Muse 補充（待 Claude 核對）：ci-speed 草稿此步為無條件 npx playwright install --with-deps webkit，
      # 正是 Run #122 卡死的 apt 路徑；改套 B-035 同款 smoke 模式並拆成獨立安裝 step，測試 step 只跑測試。
      - name: 安裝 WebKit（第 3 片用；精確瀏覽器＋逾時＋耗時 log）
        if: ${{ !cancelled() && matrix.browser == 'chromium' }}
        timeout-minutes: 8
        env:
          DEBIAN_FRONTEND: noninteractive
          PW_BROWSER: webkit
          PW_CACHE_HIT: ${{ steps.wk-cache.outputs.cache-hit }}
          PLAYWRIGHT_BROWSERS_PATH: /home/runner/.cache/ms-playwright-webkit
        run: |
          set -euo pipefail
          START=$(date +%s)
          finish() { rc=$?; echo "[install] exit=$rc seconds=$(( $(date +%s) - START )) browser=$PW_BROWSER" | tee -a "$GITHUB_STEP_SUMMARY" || true; exit "$rc"; }
          trap finish EXIT
          echo "[install] start=$(date -u +%FT%TZ) browser=$PW_BROWSER cache-hit=$PW_CACHE_HIT playwright=$(npx playwright --version)" | tee -a "$GITHUB_STEP_SUMMARY"
          smoke() { timeout --signal=TERM --kill-after=5s 30s node -e "const pw=require('@playwright/test'); const b=pw[process.env.PW_BROWSER]; if(!b) process.exit(2); b.launch().then(async x=>{await x.close(); console.log('[install] smoke ok')}).catch(e=>{console.error('[install] smoke fail:',e.stack||e.message); process.exit(1)})"; }
          run_smoke() {
            local label="$1" s rc
            s=$(date +%s)
            set +e
            smoke 2>&1 | tee -a "$GITHUB_STEP_SUMMARY"
            rc=${PIPESTATUS[0]}
            set -e
            echo "[install] smoke label=$label exit=$rc seconds=$(( $(date +%s) - s )) timeout=30s" | tee -a "$GITHUB_STEP_SUMMARY"
            if [ "$rc" -eq 124 ]; then echo "::error::smoke 逾時(30s) label=$label browser=$PW_BROWSER" | tee -a "$GITHUB_STEP_SUMMARY"; fi
            return "$rc"
          }
          if [ "$PW_CACHE_HIT" = "true" ] && run_smoke cache-hit; then
            echo "[install] cache hit + smoke ok，略過 apt install-deps" | tee -a "$GITHUB_STEP_SUMMARY"
          elif [ "$PW_CACHE_HIT" = "true" ]; then
            echo "[install] cache hit 但 smoke 失敗，補裝系統相依" | tee -a "$GITHUB_STEP_SUMMARY"
            set +e
            timeout 360 npx playwright install-deps "$PW_BROWSER" 2>&1 | tee -a "$GITHUB_STEP_SUMMARY"
            rc=${PIPESTATUS[0]}
            set -e
            if [ "$rc" -ne 0 ]; then echo "::error::install-deps 逾時或失敗 browser=$PW_BROWSER exit=$rc" | tee -a "$GITHUB_STEP_SUMMARY"; exit "$rc"; fi
            run_smoke after-install-deps || { rc=$?; echo "::error::smoke after-install-deps 失敗 browser=$PW_BROWSER exit=$rc" | tee -a "$GITHUB_STEP_SUMMARY"; exit "$rc"; }
          else
            echo "[install] cache miss，安裝精確瀏覽器 $PW_BROWSER" | tee -a "$GITHUB_STEP_SUMMARY"
            set +e
            timeout 420 npx playwright install --with-deps "$PW_BROWSER" 2>&1 | tee -a "$GITHUB_STEP_SUMMARY"
            rc=${PIPESTATUS[0]}
            set -e
            if [ "$rc" -ne 0 ]; then echo "::error::playwright install 逾時(420s)或失敗 browser=$PW_BROWSER exit=$rc" | tee -a "$GITHUB_STEP_SUMMARY"; exit "$rc"; fi
            run_smoke after-install || { rc=$?; echo "::error::smoke after-install 失敗 browser=$PW_BROWSER exit=$rc" | tee -a "$GITHUB_STEP_SUMMARY"; exit "$rc"; }
          fi
          echo "[install] done cache-size=$(du -sh "$PLAYWRIGHT_BROWSERS_PATH" 2>/dev/null | cut -f1)" | tee -a "$GITHUB_STEP_SUMMARY"
      - name: WebKit UI 第 3 片（同輪；第 1、2 片在 webkit Job）
        if: ${{ !cancelled() && matrix.browser == 'chromium' }}
        env:
          BASE_URL: http://127.0.0.1:8765/一念逍遙/測試版/
          PLAYWRIGHT_BROWSERS_PATH: /home/runner/.cache/ms-playwright-webkit
        run: |
          python3 -m http.server 8765 --bind 127.0.0.1 --directory "$GITHUB_WORKSPACE" > /tmp/yinian-server-wk.log 2>&1 &
          SERVER_PID=$!
          trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT
          curl --fail --retry 5 --retry-connrefused http://127.0.0.1:8765/
          PW_BROWSER=webkit-p3 npm run test:ui -- --project=webkit --shard=3/3
      - name: Job 耗時彙總
        if: always()
        run: echo "job-seconds=$(( $(date +%s) - $(cat /tmp/job-start) ))" >> "$GITHUB_STEP_SUMMARY"
      - name: 保存測試失敗紀錄
        if: failure()
        uses: actions/upload-artifact@v4
        with:
          name: test-failure-records-ui-round${{ matrix.round }}-${{ matrix.browser }}
          retention-days: 14
          if-no-files-found: ignore
          path: |
            一念逍遙/測試版/tests/test-results-*
            一念逍遙/測試版/tests/playwright-report-*
            /tmp/yinian-server.log
            /tmp/yinian-server-wk.log

  cross:
    name: test (cross, round ${{ matrix.round }}, ${{ matrix.browser }})
    runs-on: ubuntu-24.04
    timeout-minutes: 25
    strategy:
      fail-fast: false
      matrix:
        round: ${{ github.event_name == 'workflow_dispatch' && inputs.rounds == '3' && fromJSON('[1,2,3]') || fromJSON('[1]') }}
        browser: [chromium, firefox, webkit]
    defaults:
      run:
        working-directory: 一念逍遙/測試版/tests
    steps:
      - uses: actions/checkout@v4
      - name: 量測基準（Runner 規格）
        run: |
          echo "suite=cross round=${{ matrix.round }} browser=${{ matrix.browser }} commit=$GITHUB_SHA" >> "$GITHUB_STEP_SUMMARY"
          echo "nproc=$(nproc)" >> "$GITHUB_STEP_SUMMARY"
          free -m | head -2 >> "$GITHUB_STEP_SUMMARY"
          date +%s > /tmp/job-start
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
          cache-dependency-path: 一念逍遙/測試版/tests/package-lock.json
      - uses: actions/setup-java@v4
        with: { distribution: temurin, java-version: 17 }
      - name: 安裝測試套件
        timeout-minutes: 5
        run: npm ci --prefer-offline --no-audit --no-fund
      - name: 快取 Playwright 瀏覽器
        id: pw-cache
        uses: actions/cache@v4
        with:
          path: ~/.cache/ms-playwright
          key: playwright-ubuntu24.04-${{ runner.arch }}-${{ matrix.browser }}-lock-${{ hashFiles('一念逍遙/測試版/tests/package-lock.json') }}
      - name: 快取 Firebase Emulator
        id: fb-cache
        uses: actions/cache@v4
        with:
          path: ~/.cache/firebase/emulators
          key: firebase-emulators-${{ runner.os }}-${{ hashFiles('一念逍遙/測試版/tests/package-lock.json') }}
      - name: 安裝 ${{ matrix.browser }}（精確瀏覽器＋逾時＋耗時 log）
        timeout-minutes: 8
        env:
          DEBIAN_FRONTEND: noninteractive
          PW_BROWSER: ${{ matrix.browser }}
          PW_CACHE_HIT: ${{ steps.pw-cache.outputs.cache-hit }}
        run: |
          set -euo pipefail
          START=$(date +%s)
          finish() { rc=$?; echo "[install] exit=$rc seconds=$(( $(date +%s) - START )) browser=$PW_BROWSER" | tee -a "$GITHUB_STEP_SUMMARY" || true; exit "$rc"; }
          trap finish EXIT
          echo "[install] start=$(date -u +%FT%TZ) browser=$PW_BROWSER cache-hit=$PW_CACHE_HIT playwright=$(npx playwright --version)" | tee -a "$GITHUB_STEP_SUMMARY"
          smoke() { timeout --signal=TERM --kill-after=5s 30s node -e "const pw=require('@playwright/test'); const b=pw[process.env.PW_BROWSER]; if(!b) process.exit(2); b.launch().then(async x=>{await x.close(); console.log('[install] smoke ok')}).catch(e=>{console.error('[install] smoke fail:',e.stack||e.message); process.exit(1)})"; }
          run_smoke() {
            local label="$1" s rc
            s=$(date +%s)
            set +e
            smoke 2>&1 | tee -a "$GITHUB_STEP_SUMMARY"
            rc=${PIPESTATUS[0]}
            set -e
            echo "[install] smoke label=$label exit=$rc seconds=$(( $(date +%s) - s )) timeout=30s" | tee -a "$GITHUB_STEP_SUMMARY"
            if [ "$rc" -eq 124 ]; then echo "::error::smoke 逾時(30s) label=$label browser=$PW_BROWSER" | tee -a "$GITHUB_STEP_SUMMARY"; fi
            return "$rc"
          }
          if [ "$PW_CACHE_HIT" = "true" ] && run_smoke cache-hit; then
            echo "[install] cache hit + smoke ok，略過 apt install-deps" | tee -a "$GITHUB_STEP_SUMMARY"
          elif [ "$PW_CACHE_HIT" = "true" ]; then
            echo "[install] cache hit 但 smoke 失敗，補裝系統相依" | tee -a "$GITHUB_STEP_SUMMARY"
            set +e
            timeout 360 npx playwright install-deps "$PW_BROWSER" 2>&1 | tee -a "$GITHUB_STEP_SUMMARY"
            rc=${PIPESTATUS[0]}
            set -e
            if [ "$rc" -ne 0 ]; then echo "::error::install-deps 逾時或失敗 browser=$PW_BROWSER exit=$rc" | tee -a "$GITHUB_STEP_SUMMARY"; exit "$rc"; fi
            run_smoke after-install-deps || { rc=$?; echo "::error::smoke after-install-deps 失敗 browser=$PW_BROWSER exit=$rc" | tee -a "$GITHUB_STEP_SUMMARY"; exit "$rc"; }
          else
            echo "[install] cache miss，安裝精確瀏覽器 $PW_BROWSER" | tee -a "$GITHUB_STEP_SUMMARY"
            set +e
            timeout 420 npx playwright install --with-deps "$PW_BROWSER" 2>&1 | tee -a "$GITHUB_STEP_SUMMARY"
            rc=${PIPESTATUS[0]}
            set -e
            if [ "$rc" -ne 0 ]; then echo "::error::playwright install 逾時(420s)或失敗 browser=$PW_BROWSER exit=$rc" | tee -a "$GITHUB_STEP_SUMMARY"; exit "$rc"; fi
            run_smoke after-install || { rc=$?; echo "::error::smoke after-install 失敗 browser=$PW_BROWSER exit=$rc" | tee -a "$GITHUB_STEP_SUMMARY"; exit "$rc"; }
          fi
          echo "[install] done cache-size=$(du -sh ~/.cache/ms-playwright 2>/dev/null | cut -f1)" | tee -a "$GITHUB_STEP_SUMMARY"
      - name: Firebase 跨裝置整合測試（獨立 Emulator 分片平行，cross 25 項＋dialogue-site 1 項）
        run: time npm run test:cross:${{ matrix.browser }}
      - name: Job 耗時彙總
        if: always()
        run: echo "job-seconds=$(( $(date +%s) - $(cat /tmp/job-start) ))" >> "$GITHUB_STEP_SUMMARY"
      - name: 保存測試失敗紀錄
        if: failure()
        uses: actions/upload-artifact@v4
        with:
          name: test-failure-records-cross-round${{ matrix.round }}-${{ matrix.browser }}
          retention-days: 14
          if-no-files-found: ignore
          path: |
            一念逍遙/測試版/tests/emulator/test-results-*
            一念逍遙/測試版/tests/emulator/playwright-report-*
            /tmp/yinian-cross-s1.log
            /tmp/yinian-cross-s2.log
            /tmp/yinian-dialogue.log

  summary:
    name: 驗收彙總（全部 Job 通過才成功）
    needs: [checks, ui, cross]
    if: always()
    runs-on: ubuntu-24.04
    timeout-minutes: 5
    steps:
      - name: 彙總結果
        run: |
          echo "commit=$GITHUB_SHA checks-result=${{ needs.checks.result }} ui-result=${{ needs.ui.result }} cross-result=${{ needs.cross.result }}" >> "$GITHUB_STEP_SUMMARY"
          if [ "${{ needs.checks.result }}" != "success" ] || [ "${{ needs.ui.result }}" != "success" ] || [ "${{ needs.cross.result }}" != "success" ]; then
            echo "任一 Job 失敗，整體驗收失敗（Fail-fast 半自動：確認程式/公式/權限錯誤後，人工取消同 Commit 其餘 run；環境/偶發/不明保留蒐證）" >> "$GITHUB_STEP_SUMMARY"
            exit 1
          fi
          echo "全部輪次、瀏覽器與 UI/cross 通過" >> "$GITHUB_STEP_SUMMARY"
```

## 與現行版的逐項差異

| # | 改哪步 | 來源 | 為什麼 | 預期省時 |
|---|---|---|---|---|
| 1 | 全部 Job `runs-on: ubuntu-latest` → `ubuntu-24.04` | B-035 | 固定 runner 映像，避免映像滾動更新造成環境漂移與快取失效 | 不直接省時，降偶發風險 |
| 2 | checks／ui／cross 的 `npm ci` 加 step timeout 5 分 ＋ `--prefer-offline --no-audit --no-fund` | B-035 | npm ci 卡死有上限；略過 audit／fund 雜訊 | 每 Job 約數秒～數十秒 |
| 3 | Playwright 快取 key 改精確版 `playwright-ubuntu24.04-{arch}-{browser}-lock-{lock雜湊}` | B-035 | 避免跨 OS／架構快取混用導致瀏覽器與相依不匹配、smoke 失敗重裝 | 避免重裝整包（約 20–40 秒／次） |
| 4 | ui／cross「安裝瀏覽器」step 全面改寫：step timeout 8 分；cache 命中先 smoke（30 秒上限）成功就**略過 apt**；smoke 失敗才補 `install-deps`（上限 360 秒）；cache 未命中才 `install --with-deps`（上限 420 秒）；全程寫安裝耗時 log | B-035 | **本次重點**：現行版 cache 命中仍每 Job 必跑 `install-deps`（apt），就是 Run #122 卡 14 分鐘的那條路；新版正常路徑完全不碰 apt，異常路徑也有硬上限、不再無限卡死 | 正常路徑每 Job 省 apt 約 20–40 秒；異常時由「無上限卡死」變「≤8 分鐘明確失敗」 |
| 5 | checks 新增 setup-java ＋ Firebase Emulator 快取 ＋「Rules 依輪數迴圈」step；checks timeout 15 → 20 分 | ci-speed ② | Rules 移出 cross chromium 的關鍵路徑，改在 checks 依輪數跑，總次數不變（rounds=3 跑 3 次、push 跑 1 次） | 見 #6 |
| 6 | cross chromium 移除 Rules step | ci-speed ② | cross chromium 原本背 Rules 56–82 秒，是 cross 三瀏覽器中最慢之一 | cross chromium Job 約省 56–82 秒 |
| 7 | ui webkit 測試改跑 shard 1/3 ＋ 2/3（兩片都跑完才判失敗） | ci-speed ① | WebKit UI 是最長 Job（測試 222–340 秒），切一片出去平衡 | webkit Job 約省 70–110 秒 |
| 8 | ui chromium 新增：WebKit 專用快取（獨立路徑）＋ WebKit 安裝 step ＋「WebKit UI 第 3 片」step；失敗紀錄多收 `/tmp/yinian-server-wk.log` | ci-speed ① ＋ **Muse 補充**（安裝 step 改套 B-035 smoke 模式，見下） | chromium Job 原本最閒，承接第 3 片；安裝沿用 #4 的防卡死模式，不重蹈無條件 `--with-deps` | chromium Job 增加約 70–110 秒，但整體 makespan 下降 |
| 9 | summary 加 `timeout-minutes: 5` | B-035 | 彙總 Job 不應無限掛 | 不直接省時 |
| 10 | 檔頭註解更正：UI 84 項 → 142 項（含既有跳過 1） | ci-speed | 現行註解數字過時（草稿已用 `--list` 核對） | — |

整體預期（Claude 模擬，依 Run #115–#118）：現況總時間中位約 402 秒（6:42）；只做 ①＋② 約 374 秒；①＋②＋③ 約 324 秒（約 5:24）。安裝面另計：消除 apt 卡死的尾部風險（#122 單一 Job 卡 14 分鐘以上 → 正常路徑不跑 apt、異常上限 8 分鐘）。

## 驗證計畫（上線前，缺一不可）

1. 由 Claude 將合併版 YAML 放到驗證分支（例如 `verify/ci-speed`）的 `.github/workflows/emulator-tests.yml`，先 `workflow_dispatch` 以 **rounds=1** 跑一輪：確認三瀏覽器安裝 step 的 smoke／log 正常、無 apt 卡死。
2. 同一驗證分支、同一 commit，以 **rounds=3 連跑兩次**：兩次都必須 **20/20 Job 全綠**（checks＋ui 9＋cross 9＋彙總）。
3. **測試數量不變**：以同 commit 現行 workflow 的對照 Run 為基準，逐項核對 UI／cross／Rules／Node 測試數（注意 verify/v3.1.0 已新增 formal-pet，基準必須同 commit 對照，不用舊數字）。
4. **總時間兩次都 < 6 分鐘**（360 秒）。注意：依 Claude 模擬，只做 ①＋② 中位約 374 秒，**未達 6 分鐘門檻**；要穩定達標需連 ③（cross-order.patch）一起上，約 324 秒。此門檻與 ③ 的關係請 Claude 判讀（見下第 2 點）。
5. 任一項未達：退回本合併版、維持現行 workflow，不硬上。

## 風險與回滾

- 風險 1：Rules 集中到 checks 後，checks 變重（Rules ×3 串行約 170–250 秒 ＋ lint／audit），且 Rules 任一輪失敗會讓 checks 直接紅——但彙總原本就要求全綠，判定結果不變，只是失敗位置改變，log 需看 checks。
- 風險 2：WebKit 分片後，ui chromium 紅燈可能其實是 WebKit 第 3 片失敗，需看 step 名稱分辨（草稿已知代價）。
- 風險 3：smoke 只驗證瀏覽器能 launch；若某測試需要 smoke 測不出的系統相依，cache-hit 路徑略過 apt 後可能在測試階段才失敗。B-035 既有設計如此，驗證兩輪全綠可部分覆蓋此風險。
- 風險 4：快取 key 全面變更，首次執行必然 cache miss（走 `--with-deps` 全裝），第一輪會較慢，屬預期；第二輪起才反映真實省時。驗證計畫第 2 項的「兩次」建議看第二次的時間為準，或跑到第三次確認。
- 回滾：workflow 是單一檔案變更。回滾＝把 `.github/workflows/emulator-tests.yml` 還原為現行版（B-035 包內附 `emulator-tests-現行備份.yml`，或 git revert workflow 那個 commit）。不涉及產品程式、測試檔、Rules 或資料；舊快取 key 的快取會被自動忽略，不需清理。

## 待 Claude 判讀（重要）

1. **Muse 補充改動（草稿沒寫明）**：ci-speed 草稿在 ui chromium 的 WebKit 第 3 片 step 內寫的是無條件 `npx playwright install --with-deps webkit`——正是 Run #122 卡死的那條 apt 路徑。合併版把這步拆成獨立安裝 step，套用 B-035 同款 smoke 模式（cache 命中＋smoke 成功略過 apt；install-deps 上限 360 秒；`--with-deps` 上限 420 秒；step timeout 8 分），測試 step 只剩跑 shard 3/3。請判讀：是否接受此補充？smoke 在 `PLAYWRIGHT_BROWSERS_PATH=~/.cache/ms-playwright-webkit` 下的行為是否符合預期？
2. **③ cross-order.patch 的歸屬與時機**：草稿分工是測試檔由 Muse 套用，本次未套（避免與 v3.1.0 驗證混批）。但驗證門檻「< 6 分鐘」依模擬需要 ③ 才穩達。請定案：③ 跟本 YAML 同批上驗證分支，還是先只驗 ①＋② 並放寬時間門檻？
3. **UI 項數註解**：合併版註解沿用草稿的 142 項，但 verify/v3.1.0 已新增 formal-pet.spec 8 項（本機以 CI 相同條件實測 UI 共 152 項：151 passed ＋ 1 skipped）。註解是否改註，或驗證時一律以同 commit `--list` 對照為準、不寫死數字？
4. **checks 的 Firebase 快取未設 `id`**（沿用草稿），因此 checks 不輸出 emulator cache-hit log；cross 的 fb-cache 有 id 但也僅供 log。是否要補齊一致性？
5. **wk-cache key 格式**沿用草稿（`playwright-p3-{os}-webkit-{lock雜湊}`），未比照 B-035 的精確 key 格式（`playwright-ubuntu24.04-{arch}-...`）。是否統一？
6. **推送流程變更知悉**：B-035 原註明「由使用者手動更新」，使用者已於 2026-12-22 指示改由 Claude 推送，本合併版依此交付 Claude 核對後推送。

（本檔為 Muse 的合併與判讀請求，不含任何授權；推送、驗證分支操作與上線依既有流程與使用者授權。）
