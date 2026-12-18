#!/bin/bash
# 一鍵：啟動本機 Emulator（demo 專案）跑整合測試，結束自動關閉。不連正式 Firebase。
# Firestore Emulator (Java) 無法處理中文路徑，故複製到 ASCII 暫存目錄執行。
set -e
cd "$(dirname "$0")/.."
export JAVA_HOME="${JAVA_HOME:-$HOME/workspace/tools/jdk-17.0.21.1+2-jre}"
export PATH="$JAVA_HOME/bin:$PATH"
export JAVA_TOOL_OPTIONS="-Dfile.encoding=UTF-8"
export NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost
unset http_proxy https_proxy HTTP_PROXY HTTPS_PROXY ALL_PROXY all_proxy NODE_USE_ENV_PROXY
TMP="$(mktemp -d /tmp/yinian-emu-XXXXXX)"
trap 'rm -rf "$TMP"' EXIT
cp -r emulator "$TMP/"
ln -s "$PWD/node_modules" "$TMP/node_modules"
cd "$TMP"
"$OLDPWD/node_modules/.bin/firebase" emulators:exec --config emulator/firebase.json --project demo-yinian-test --only firestore,auth "node emulator/emulator.test.js"
