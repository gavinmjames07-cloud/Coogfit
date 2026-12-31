#!/usr/bin/env bash
# Build Lambda deployment zips for the campus feed API.
set -euo pipefail
cd "$(dirname "$0")"

for spec in \
  "get:get-feed-posts" \
  "create:create-feed-post" \
  "delete:delete-feed-post" \
  "like:like-feed-post" \
  "comment:comment-on-feed-post" \
  "delete-comment:delete-feed-comment" \
  "profile:upsert-feed-profile"
do
  name="${spec%%:*}"
  file="${spec##*:}"
  rm -rf "package-$name"
  mkdir -p "package-$name"
  cp feed-shared.mjs "package-$name/"
  if [ "$name" = "get" ] || [ "$name" = "comment" ] || [ "$name" = "profile" ]; then
    cp feed-avatar.mjs "package-$name/"
  fi
  if [ "$name" = "comment" ] || [ "$name" = "delete-comment" ]; then
    cp feed-comment-delete.mjs "package-$name/"
  fi
  cp "${file}.mjs" "package-$name/index.mjs"
  (
    cd "package-$name"
    npm init -y >/dev/null 2>&1
    npm install @aws-sdk/client-dynamodb @aws-sdk/lib-dynamodb @aws-sdk/client-s3 --silent
    zip -rq "../${name}-feed.zip" .
  )
  rm -rf "package-$name"
  echo "Built ${name}-feed.zip"
done

echo "Upload each zip to a Lambda, then wire API Gateway routes (see README.md)."
