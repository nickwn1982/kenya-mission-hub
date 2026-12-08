#!/usr/bin/env bash
# 將 .env.local 的 VITE_ 變數批次寫入 GitHub Repo Variables（需先 gh auth login）
# 用法：bash scripts/set-gh-vars.sh nickwn1982/kenya-mission-hub
set -euo pipefail
REPO="${1:?請帶入 owner/repo}"
grep -E '^VITE_[A-Z0-9_]+=' .env.local | grep -v '^VITE_BASE=' | while IFS='=' read -r k v; do
  v="${v%%#*}"; v="$(echo -n "$v" | xargs)"
  [ -z "$v" ] && { echo "略過空值 $k"; continue; }
  gh variable set "$k" --repo "$REPO" --body "$v" && echo "已設定 $k"
done
