# CoogFit progress photo cloud backup

Physique timeline photos stay **private**. Bytes live in **S3**; DynamoDB only stores slim metadata `{ id, date, cloudKey }`.

Region: **us-east-2 (Ohio)**. Prefer the **same API Gateway** as the campus feed / leaderboard (`1k5ujk0z8c…`).

## Why not the public feed prefix?

Campus check-ins use public `feed/*` URLs. Progress photos use private keys under `progress/{userId}/{photoId}.jpg` with **signed GET URLs** (no public bucket policy on `progress/*`).

## API surface (app `api.ts`)

| Function | Lambda source | Method | Auth |
|----------|---------------|--------|------|
| `uploadProgressPhoto` | `upload-progress-photo.mjs` | POST | Cognito |
| `deleteProgressPhotoCloud` | `delete-progress-photo.mjs` | DELETE or POST | Cognito |

`load-user-data` also signs download URLs for any `profile.progressPhotos[].cloudKey` so a new device can restore the timeline.

## S3

Reuse the feed images bucket **or** create a dedicated private bucket.

| Env on Lambdas | Value |
|----------------|--------|
| `PROGRESS_BUCKET` | e.g. `coogfit-feed-images-gj` (or a private bucket) |
| Fallback | `FEED_BUCKET` if `PROGRESS_BUCKET` unset |

**Bucket policy:** keep public `GetObject` limited to `feed/*` and `profiles/*` only. Do **not** allow public read on `progress/*`.

## IAM (upload + delete Lambdas)

```json
{
  "Effect": "Allow",
  "Action": ["s3:PutObject", "s3:DeleteObject", "s3:GetObject"],
  "Resource": "arn:aws:s3:::YOUR_BUCKET/progress/*"
}
```

`load-user-data` also needs `s3:GetObject` on `progress/*` to mint signed URLs.

## Deploy Lambdas

```bash
cd backend/progress-photos
mkdir -p package-upload
cp progress-photo-shared.mjs upload-progress-photo.mjs package-upload/
cd package-upload
mv upload-progress-photo.mjs index.mjs
npm init -y
npm install @aws-sdk/client-s3 @aws-sdk/s3-request-presigner @aws-sdk/client-dynamodb @aws-sdk/lib-dynamodb
# shared imports ./progress-photo-shared.mjs — keep that file next to index.mjs
zip -r ../upload-progress-photo.zip .
```

Upload zip → Lambda `coogfit-upload-progress-photo` → handler `index.handler`.

Repeat for delete (`delete-progress-photo.mjs` → `index.mjs`).

### API Gateway routes

| Route | Integration |
|-------|-------------|
| `POST /upload-progress-photo` | upload Lambda |
| `DELETE /delete-progress-photo` | delete Lambda |

Enable the same **Cognito authorizer** as feed routes. CORS: allow `Authorization` + `Content-Type`.

### Redeploy `load-user-data`

Use the updated `backend/user-data/load-user-data.mjs` (signs `progressPhotos`). Add to that Lambda’s zip:

- `@aws-sdk/client-s3`
- `@aws-sdk/s3-request-presigner`

Env: `PROGRESS_BUCKET` or `FEED_BUCKET`.

## App wiring

After routes exist, optional overrides:

```
EXPO_PUBLIC_PROGRESS_PHOTO_UPLOAD_URL=https://…/upload-progress-photo
EXPO_PUBLIC_PROGRESS_PHOTO_DELETE_URL=https://…/delete-progress-photo
```

Defaults resolve from the feed/leaderboard API base.

## Verify

1. Sign in → Progress → add a physique photo
2. Wait for cloud sync (or Settings → sync)
3. DynamoDB `CoogFitUsers` → your row → `profile.progressPhotos` has `{ id, date, cloudKey }` only (no giant base64)
4. S3 → `progress/{yourUserId}/…jpg` object exists and is **not** publicly readable
5. Sign in on another device → timeline photos restore locally
