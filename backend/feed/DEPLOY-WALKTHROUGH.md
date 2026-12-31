# Deploy campus feed backend (step-by-step)

Use **us-east-2 (Ohio)** and the **same API Gateway** as leaderboard:

`https://1k5ujk0z8c.execute-api.us-east-2.amazonaws.com`

Cognito pool (from `aws-exports.ts`): `us-east-2_1bPbUPZbB`

Estimated time: **45–60 minutes** the first time.

---

## Part 0 — Before you start

- [ ] Leaderboard already works (`get-leaderboard` / `sync-leaderboard` on the API above).
- [ ] You know which **API Gateway** that URL uses (API Gateway → APIs → find `1k5ujk0z8c` or search by invoke URL).
- [ ] Note how **save-user-data** attaches **Cognito** auth — feed write routes use the **same authorizer**.

---

## Part 1 — DynamoDB (3 tables)

AWS Console → **DynamoDB** → **Tables** → **Create table** (repeat 3×).

### Table A: `CoogFitDailyFeed`

| Setting | Value |
|---------|--------|
| Partition key | `postId` (String) |
| Capacity | On-demand |

After create → **Indexes** → **Create index**:

| | |
|--|--|
| Index name | `boardKey-createdAt-index` |
| Partition key | `boardKey` (String) |
| Sort key | `createdAt` (String) |

### Table B: `CoogFeedLikes`

| Setting | Value |
|---------|--------|
| Partition key | `postId` (String) |
| Sort key | `userId` (String) |
| Capacity | On-demand |

### Table C: `CoogFeedComments`

| Setting | Value |
|---------|--------|
| Partition key | `postId` (String) |
| Sort key | `commentId` (String) |
| Capacity | On-demand |

---

## Part 2 — S3 (feed photos)

1. **S3** → **Create bucket**
   - Name: `coogfit-feed-images-YOUR_ACCOUNT_ID` (globally unique)
   - Region: **us-east-2**
   - Block all public access: **off** (you will allow read only on `feed/*`), or keep blocked and use CloudFront later — for v1, public read on `feed/*` is simplest.

2. **Permissions** → **Bucket policy** → paste (replace bucket name):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "PublicReadFeedImages",
      "Effect": "Allow",
      "Principal": "*",
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::YOUR_BUCKET_NAME/feed/*"
    }
  ]
}
```

3. Copy the **bucket name** — you need it for Lambda env `FEED_BUCKET`.

---

## Part 3 — IAM role for feed Lambdas

**IAM** → **Roles** → **Create role**

- Trusted entity: **Lambda**
- Attach: **AWSLambdaBasicExecutionRole**
- Name: `coogfit-feed-lambda-role`

Open the role → **Add permissions** → **Create inline policy** → JSON:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "dynamodb:PutItem",
        "dynamodb:GetItem",
        "dynamodb:DeleteItem",
        "dynamodb:Query",
        "dynamodb:UpdateItem"
      ],
      "Resource": [
        "arn:aws:dynamodb:us-east-2:*:table/CoogFitDailyFeed",
        "arn:aws:dynamodb:us-east-2:*:table/CoogFitDailyFeed/index/boardKey-createdAt-index",
        "arn:aws:dynamodb:us-east-2:*:table/CoogFeedLikes",
        "arn:aws:dynamodb:us-east-2:*:table/CoogFeedComments"
      ]
    },
    {
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:DeleteObject"],
      "Resource": "arn:aws:s3:::YOUR_BUCKET_NAME/feed/*"
    }
  ]
}
```

Replace `YOUR_BUCKET_NAME`. Save policy.

---

## Part 4 — Build Lambda zip files (on your Mac)

```bash
cd /Users/gavinjames/Downloads/coogfit-v7-2-tabbar-centered/backend/feed
./build-zips.sh
```

You should see: `get-feed.zip`, `create-feed.zip`, `delete-feed.zip`, `like-feed.zip`, `comment-feed.zip`.

---

## Part 5 — Create five Lambda functions

**Lambda** → **Create function** (×5). Shared settings:

| Setting | Value |
|---------|--------|
| Runtime | Node.js 20.x (or 22.x) |
| Architecture | x86_64 |
| Role | `coogfit-feed-lambda-role` |
| Handler | `index.handler` |
| Timeout | **30 sec** |
| Memory | **512 MB** |

Upload the matching zip for each:

| Function name | Zip file | Env vars (Configuration → Environment variables) |
|---------------|----------|---------------------------------------------------|
| `coogfit-get-feed-posts` | `get-feed.zip` | See **Env block A** below |
| `coogfit-create-feed-post` | `create-feed.zip` | **Env block A** + `FEED_BUCKET=your-bucket-name` |
| `coogfit-delete-feed-post` | `delete-feed.zip` | **Env block A** + `FEED_BUCKET=your-bucket-name` |
| `coogfit-like-feed-post` | `like-feed.zip` | **Env block B** below |
| `coogfit-comment-on-feed-post` | `comment-feed.zip` | **Env block C** below |

**Env block A** (posts + read):

```
FEED_TABLE=CoogFitDailyFeed
FEED_INDEX=boardKey-createdAt-index
FEED_BOARD_KEY=campus
FEED_LIKES_TABLE=CoogFeedLikes
FEED_COMMENTS_TABLE=CoogFeedComments
```

**Env block B** (likes):

```
FEED_TABLE=CoogFitDailyFeed
FEED_LIKES_TABLE=CoogFeedLikes
```

**Env block C** (comments):

```
FEED_TABLE=CoogFitDailyFeed
FEED_COMMENTS_TABLE=CoogFeedComments
```

For each function after upload: **Deploy** (if shown) or save — test with empty event should not crash on cold start.

---

## Part 6 — API Gateway routes

Open the **same API** that serves `get-leaderboard`.

### If you use an HTTP API (URL has no stage, e.g. `/get-leaderboard`)

1. **API Gateway** → your API → **Routes** → **Create**
2. Add routes and link each to the Lambda (AWS can auto-create invoke permission):

| Method | Route | Integration (Lambda) | Auth |
|--------|-------|----------------------|------|
| `GET` | `/get-feed-posts` | `coogfit-get-feed-posts` | **None** (public read) or same JWT as leaderboard |
| `POST` | `/create-feed-post` | `coogfit-create-feed-post` | **JWT / Cognito** (same as `save-user-data`) |
| `DELETE` | `/delete-feed-post` | `coogfit-delete-feed-post` | **JWT / Cognito** |
| `POST` | `/like-feed-post` | `coogfit-like-feed-post` | **JWT / Cognito** |
| `POST` | `/comment-on-feed-post` | `coogfit-comment-on-feed-post` | **JWT / Cognito** |

3. **CORS** for the API (if not global yet):
   - Allow origins: `*` (or your domain)
   - Allow methods: `GET,POST,DELETE,OPTIONS`
   - Allow headers: `Content-Type,Authorization`

4. **Deploy** → stage `$default` (or your existing stage).

### If you use a REST API (stage in URL, e.g. `/prod/get-leaderboard`)

For each path, create **Resource** + **Method**, **Lambda proxy integration**, enable **CORS** on OPTIONS, attach **Cognito authorizer** on POST/DELETE.

Mirror the route table above.

### Cognito authorizer (writes)

Use the **same** authorizer as `save-user-data`:

- User pool: `us-east-2_1bPbUPZbB`
- Token source: `Authorization` header
- For HTTP API JWT: issuer `https://cognito-idp.us-east-2.amazonaws.com/us-east-2_1bPbUPZbB`, audience = your app client id `6cdprkcvl2fo8k2o08miarlip2`

---

## Part 7 — Smoke test (Terminal)

Replace API host if different.

**Read feed (no auth):**

```bash
curl -s "https://1k5ujk0z8c.execute-api.us-east-2.amazonaws.com/get-feed-posts?limit=5"
```

Expect: `{"posts":[],"boardKey":"campus"}` or a list of posts — **not** `Missing Authentication Token` or `404`.

**404?** Route not created or API not deployed — recheck Part 6.

**Post (needs Cognito token from the app):** easiest to test from the phone after Part 8.

---

## Part 8 — App

`.env` already includes (verify):

```bash
EXPO_PUBLIC_FEED_API_BASE=https://1k5ujk0z8c.execute-api.us-east-2.amazonaws.com
EXPO_PUBLIC_FEED_GET_URL=https://1k5ujk0z8c.execute-api.us-east-2.amazonaws.com/get-feed-posts
EXPO_PUBLIC_FEED_POST_URL=https://1k5ujk0z8c.execute-api.us-east-2.amazonaws.com/create-feed-post
EXPO_PUBLIC_FEED_DELETE_URL=https://1k5ujk0z8c.execute-api.us-east-2.amazonaws.com/delete-feed-post
EXPO_PUBLIC_FEED_LIKE_URL=https://1k5ujk0z8c.execute-api.us-east-2.amazonaws.com/like-feed-post
EXPO_PUBLIC_FEED_COMMENT_URL=https://1k5ujk0z8c.execute-api.us-east-2.amazonaws.com/comment-on-feed-post
```

Restart Expo:

```bash
npx expo start -c
```

**On device A:** Sign in → **Rank** → **Daily Feed** → post check-in with photo.

**On device B:** Sign in → Daily Feed → **pull down to refresh** → same post should appear.

---

## Part 9 — Troubleshooting

| Symptom | Fix |
|---------|-----|
| App says feed API not deployed / 404 | Routes missing or wrong path; run `curl` in Part 7 |
| Post fails 401/403 | Cognito authorizer on POST; sign out/in; match pool/client to `aws-exports.ts` |
| Post fails 500 | CloudWatch → Lambda `coogfit-create-feed-post` → logs; often wrong `FEED_BUCKET` or S3 policy |
| Image broken on other phones | S3 bucket policy must allow `GetObject` on `feed/*` |
| Empty feed but post “worked” | Check DynamoDB `CoogFitDailyFeed` for items; GSI name must be `boardKey-createdAt-index` |
| Likes/comments fail | Deploy `like` + `comment` Lambdas and routes; optional until you need them |

---

## Checklist

- [ ] 3 DynamoDB tables
- [ ] S3 bucket + public read on `feed/*`
- [ ] IAM role with DynamoDB + S3
- [ ] 5 Lambdas uploaded, env vars set
- [ ] 5 API routes + CORS + Cognito on writes
- [ ] `curl` GET returns JSON
- [ ] App restart `-c`, cross-device test passes
