#!/usr/bin/env bash
# Build Lambda deployment zips for the campus leaderboard API.
set -euo pipefail
cd "$(dirname "$0")"

for spec in "get:get-leaderboard" "sync:sync-leaderboard"; do
  name="${spec%%:*}"
  file="${spec##*:}"
  rm -rf "package-$name"
  mkdir -p "package-$name"
  cp "${file}.mjs" "package-$name/index.mjs"
  (
    cd "package-$name"
    npm init -y >/dev/null 2>&1
    npm install @aws-sdk/client-dynamodb @aws-sdk/lib-dynamodb --silent
    zip -rq "../${name}-leaderboard.zip" .
  )
  rm -rf "package-$name"
  echo "Built ${name}-leaderboard.zip"
done

echo "Upload get-leaderboard.zip to coogfit-get-leaderboard Lambda."
