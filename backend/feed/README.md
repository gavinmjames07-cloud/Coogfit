# CoogFit Daily Feed (campus check-ins)

Shared 24-hour photo feed on the **Rank → Daily Feed** tab. Posts live in **DynamoDB** + **S3** so every signed-in Coog sees the same feed on any phone (not local storage).

Region: **us-east-2 (Ohio)**. Use the **same API Gateway** as the leaderboard (`1k5ujk0z8c…`) unless you use a separate API.

**Quick test after deploy:** sign in on device A → post a check-in → sign in on device B → pull to refresh Daily Feed → same post appears.

## API surface (app `api.ts`)

| Function | Lambda source | Method | Auth |
|----------|---------------|--------|------|
| `getFeedPosts` | `get-feed-posts.mjs` | GET | Optional Cognito (sets `likedByMe`) |
| `createFeedPost` | `create-feed-post.mjs` | POST | Cognito |
| `deleteFeedPost` | `delete-feed-post.mjs` | DELETE | Cognito |
| `likeFeedPost` | `like-feed-post.mjs` | POST | Cognito |
| `commentOnFeedPost` | `comment-on-feed-post.mjs` | POST | Cognito |
| `upsertFeedProfile` | `upsert-feed-profile.mjs` | POST | Cognito |

Profile photos upload to S3 (`profiles/{userId}/avatar.jpg`) and **`CoogFitFeedProfiles`** so every Coog sees avatars on posts and comments.

Legacy filenames `get-feed.mjs`, `post-feed.mjs`, `delete-feed.mjs` are superseded by the files above.

## AWS resources

### 1. DynamoDB `CoogFitDailyFeed`

| Key | Type |
|-----|------|
| Partition key `postId` | String |

**GSI:** `boardKey-createdAt-index`

| | |
|--|--|
| Partition key | `boardKey` (String, e.g. `campus`) |
| Sort key | `createdAt` (ISO string) |

Post items include: `likeCount`, `commentCount` (numbers, default 0).

### 2. DynamoDB `CoogFeedLikes`

| Key | Type |
|-----|------|
| Partition key `postId` | String |
| Sort key `userId` | String |

### 3. DynamoDB `CoogFeedComments`

| Key | Type |
|-----|------|
| Partition key `postId` | String |
| Sort key `commentId` | String (`{iso}#{uuid}`) |

### 4. DynamoDB `CoogFitFeedProfiles`

| Key | Type |
|-----|------|
| Partition key `userId` | String |

Attributes: `displayName`, `avatarUrl` (HTTPS S3 URL), `updatedAt`.

### 5. S3 bucket (public read on `feed/*` and `profiles/*`)

Same bucket as feed images. Extend the bucket policy so objects under `profiles/*` are publicly readable (same pattern as `feed/*`).

S3 `PutObject` on `profiles/*` for **upsert-feed-profile** Lambda.

### 6. IAM (all feed Lambdas)

Extend DynamoDB permissions:

```json
{
  "Effect": "Allow",
  "Action": [
    "dynamodb:PutItem",
    "dynamodb:GetItem",
    "dynamodb:BatchGetItem",
    "dynamodb:DeleteItem",
    "dynamodb:Query",
    "dynamodb:UpdateItem"
  ],
  "Resource": [
    "arn:aws:dynamodb:us-east-2:*:table/CoogFitDailyFeed",
    "arn:aws:dynamodb:us-east-2:*:table/CoogFitDailyFeed/index/boardKey-createdAt-index",
    "arn:aws:dynamodb:us-east-2:*:table/CoogFeedLikes",
    "arn:aws:dynamodb:us-east-2:*:table/CoogFeedComments",
    "arn:aws:dynamodb:us-east-2:*:table/CoogFitFeedProfiles"
  ]
}
```

S3 `PutObject` / `DeleteObject` on `feed/*` for **create** and **delete** Lambdas; `PutObject` on `profiles/*` for **upsert-feed-profile**.

### 7. Lambdas

| Function | Handler file | Env vars |
|----------|--------------|----------|
| `coogfit-get-feed-posts` | `get-feed-posts.mjs` | `FEED_TABLE`, `FEED_INDEX`, `FEED_BOARD_KEY`, `FEED_LIKES_TABLE`, `FEED_COMMENTS_TABLE`, `FEED_PROFILES_TABLE`, `FEED_BUCKET` |
| `coogfit-create-feed-post` | `create-feed-post.mjs` | above + `FEED_BUCKET` |
| `coogfit-delete-feed-post` | `delete-feed-post.mjs` | all tables + `FEED_BUCKET` |
| `coogfit-like-feed-post` | `like-feed-post.mjs` | `FEED_TABLE`, `FEED_LIKES_TABLE` |
| `coogfit-comment-on-feed-post` | `comment-on-feed-post.mjs` | `FEED_TABLE`, `FEED_COMMENTS_TABLE`, `FEED_PROFILES_TABLE` |
| `coogfit-upsert-feed-profile` | `upsert-feed-profile.mjs` | `FEED_PROFILES_TABLE`, `FEED_BUCKET` |

**Timeout:** 30s · **Memory:** 512 MB

Build zips:

```bash
cd backend/feed
./build-zips.sh
# Or manually:
for spec in "get:get-feed-posts" "create:create-feed-post" "delete:delete-feed-post" "like:like-feed-post" "comment:comment-on-feed-post" "profile:upsert-feed-profile"; do
  name="${spec%%:*}"
  file="${spec##*:}"
  mkdir -p "package-$name"
  cp feed-shared.mjs "package-$name/"
  cp "${file}.mjs" "package-$name/index.mjs"
  cd "package-$name"
  npm init -y >/dev/null
  npm install @aws-sdk/client-dynamodb @aws-sdk/lib-dynamodb @aws-sdk/client-s3
  zip -r "../${name}-feed.zip" .
  cd ..
  rm -rf "package-$name"
done
```

Zip handlers must `import` from `./feed-shared.mjs` — when zipping, either inline shared helpers into `index.mjs` or copy `feed-shared.mjs` beside `index.mjs` and change imports in each handler to `./feed-shared.mjs` (already the case).

### 8. API Gateway routes

| Method | Path | Lambda | Auth |
|--------|------|--------|------|
| GET | `/get-feed-posts` | get-feed-posts | Optional Cognito |
| POST | `/create-feed-post` | create-feed-post | Cognito |
| DELETE | `/delete-feed-post` | delete-feed-post | Cognito |
| POST | `/like-feed-post` | like-feed-post | Cognito |
| POST | `/comment-on-feed-post` | comment-on-feed-post | Cognito (also `action: "delete"` in body to remove your comment) |
| POST | `/upsert-feed-profile` | upsert-feed-profile | Cognito |

Enable CORS. You can keep old `/get-feed` paths as aliases if already deployed.

### 9. App `.env`

```bash
EXPO_PUBLIC_FEED_GET_URL=https://YOUR_API.execute-api.us-east-2.amazonaws.com/get-feed-posts
EXPO_PUBLIC_FEED_POST_URL=https://YOUR_API.execute-api.us-east-2.amazonaws.com/create-feed-post
EXPO_PUBLIC_FEED_DELETE_URL=https://YOUR_API.execute-api.us-east-2.amazonaws.com/delete-feed-post
EXPO_PUBLIC_FEED_LIKE_URL=https://YOUR_API.execute-api.us-east-2.amazonaws.com/like-feed-post
EXPO_PUBLIC_FEED_COMMENT_URL=https://YOUR_API.execute-api.us-east-2.amazonaws.com/comment-on-feed-post
EXPO_PUBLIC_FEED_PROFILE_URL=https://YOUR_API.execute-api.us-east-2.amazonaws.com/upsert-feed-profile
```

When a Coog sets a profile photo in **Settings**, the app uploads it via `upsert-feed-profile`. **Redeploy** `get-feed.zip` and `comment-feed.zip` after adding profile support so responses include `avatarUrl`.

Restart: `npx expo start -c`

All five URLs are required for `isFeedConfigured()` (shared campus feed with likes/comments). Without them, the Rank tab uses on-device-only feed with local likes/comments.

## Push notifications

Workout reminders use local `expo-notifications` in Settings. Remote push for new feed activity is not included in this stack.
