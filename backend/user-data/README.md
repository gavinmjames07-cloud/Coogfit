# CoogFit user cloud save / load

Fixes **HTTP 503** on `save-user-data` when the Lambda behind API Gateway is crashing, misconfigured, or in the wrong region.

App endpoints (Ohio `us-east-2`):

- POST `https://u2dwoj1i27.execute-api.us-east-2.amazonaws.com/save-user-data`
- GET `https://cw5pyumtfe.execute-api.us-east-2.amazonaws.com/load-user-data`

DynamoDB table: **`CoogFitUsers`** (partition key **`userId`** String).

## Fix HTTP 504 (Gateway Timeout)

**504** means API Gateway stopped waiting for the Lambda (not an auth problem).

1. **Lambda** → save function → **Configuration** → **General configuration** → **Edit**:
   - **Timeout:** `30` seconds (not 3)
   - **Memory:** `512` MB (faster cold starts)
2. Confirm **Region** is **us-east-2** (same as `CoogFitUsers`).
3. **Configuration** → **Environment variables**: `USERS_TABLE` = `CoogFitUsers`.
4. If the function is in a **VPC**, it needs a NAT gateway to reach DynamoDB — otherwise it hangs until timeout. Prefer **no VPC** for this Lambda.
5. Re-upload `save-user-data.zip` from this folder (see below).
6. **API Gateway** → your API → stage → integration timeout should be **29 s** max (REST).

After changing timeout, sync again in the app.

---

## Diagnose 503 in AWS (do this first)

1. Console region: **US East (Ohio) `us-east-2`**.
2. **Lambda** → open the function wired to **`save-user-data`** (often named like `coogfit-save-user-data`).
3. **Monitor** → **View CloudWatch logs** → open the latest log stream.
4. Tap **SYNC TO CLOUD NOW** in the app again, refresh logs.

| Log message | Fix |
|-------------|-----|
| `AccessDeniedException` / `dynamodb:PutItem` | Lambda role needs `dynamodb:PutItem` on `arn:aws:dynamodb:us-east-2:*:table/CoogFitUsers` |
| `ResourceNotFoundException` | Env var `USERS_TABLE` wrong, or table not in **us-east-2** |
| `Task timed out` | Increase Lambda timeout to **10 s** |
| `Cannot find module` / handler error | Re-upload zip (see below); handler **`index.handler`** |
| No new logs at all | API Gateway integration points at wrong Lambda or wrong region |

API Gateway returns **503** when the integration cannot run the Lambda successfully (crash, timeout, missing function). A working Lambda returns **200** or **500** with a JSON body, not 503.

## Redeploy load Lambda (zip)

```bash
cd backend/user-data
mkdir -p package-load
cp load-user-data.mjs package-load/index.mjs
cd package-load
npm init -y
npm install @aws-sdk/client-dynamodb @aws-sdk/lib-dynamodb @aws-sdk/client-s3 @aws-sdk/s3-request-presigner
zip -r ../load-user-data.zip .
```

Upload **`load-user-data.zip`** to the load Lambda → **Upload from** → **.zip file**.

Env on load Lambda:

| Setting | Value |
|---------|--------|
| `USERS_TABLE` | `CoogFitUsers` |
| `PROGRESS_BUCKET` or `FEED_BUCKET` | S3 bucket used for private `progress/*` keys |

IAM: add `s3:GetObject` on `arn:aws:s3:::YOUR_BUCKET/progress/*` so signed restore URLs work.

Physique photo upload/delete Lambdas: see `backend/progress-photos/README.md`.

---

## Redeploy save Lambda (zip)

```bash
cd backend/user-data
mkdir -p package-save
cp save-user-data.mjs package-save/index.mjs
cd package-save
npm init -y
npm install @aws-sdk/client-dynamodb @aws-sdk/lib-dynamodb
zip -r ../save-user-data.zip .
```

Upload **`save-user-data.zip`** to the save Lambda → **Upload from** → **.zip file**.

**Configuration:**

| Setting | Value |
|---------|--------|
| Runtime | Node.js 20.x (or 22.x) |
| Handler | `index.handler` |
| Timeout | 10 seconds |
| Memory | 256 MB |
| Env `USERS_TABLE` | `CoogFitUsers` |
| Region | **us-east-2** (same as DynamoDB table) |

IAM inline policy (attach to the Lambda role):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["dynamodb:PutItem", "dynamodb:GetItem"],
      "Resource": "arn:aws:dynamodb:us-east-2:*:table/CoogFitUsers"
    }
  ]
}
```

Repeat for **load** using `load-user-data.mjs` → `package-load` → `load-user-data.zip` on the load Lambda.

Keep the existing **Cognito authorizer** on API Gateway routes; these handlers read `requestContext.authorizer.claims.sub` when present.

## After redeploy

1. `npx expo start -c`
2. Sign out → sign in
3. Log a workout (or edit one) and wait ~5 seconds for auto-save
4. DynamoDB → **CoogFitUsers** → open your row

### What a correct row looks like

| Attribute | Should contain |
|-----------|----------------|
| `userId` | Your Cognito sub (partition key) |
| `email` | Your Gmail |
| `workouts` | **List with items** — expand it; each item is a Map (type, date, distance, etc.) |
| `settings` | Map with `weeklyGoal`, `unit`, `themeMode` |
| `profile` | Map with `name`, `goalType`, etc. |
| `updatedAt` | Recent timestamp |

If `workouts` is an **empty List** but `email` / `updatedAt` are set, the app saved an empty backup. Update the Lambda zip from this folder, then log a workout again so auto-save sends real data.

In the DynamoDB item editor, click **workouts** → expand list elements — do not leave it as “Insert a field” with zero items.
