# CoogFit Leaderboard (AWS)

Real campus rankings use a **separate DynamoDB table** from private user saves.

## Live version and this folder

The deployed functions differ from the files in this folder:

| | Live | This folder |
|---|---|---|
| Board | One board, `campus`, whichever `boardKey` is requested | One board per month, e.g. `campus:2026-06` |
| On the 1st | Nothing clears. A score stays until that athlete's app syncs again | Rankings start empty |

The app calculates each score from the current month only. Deploy `get-leaderboard.mjs` and `sync-leaderboard.mjs` together, because updating only one would leave them using different boards.

## DynamoDB table: `CoogFitLeaderboard`

| Attribute | Type | Notes |
|-----------|------|--------|
| `userId` | String | Partition key (Cognito sub) |
| `boardKey` | String | GSI partition key, `campus` live, `campus:2026-06` with the files in this folder |
| `score` | Number | GSI sort key (descending query) |
| `displayName` | String | Public name only |
| `tag` | String | e.g. `Cardio Beast` |
| `metric` | String | e.g. `12.4 cardio miles` |
| `runMiles`, `streak`, `sessions`, `badgeBoost` | Number | Optional breakdown |
| `updatedAt` | String | ISO timestamp |

### GSI: `boardKey-score-index`

- Partition key: `boardKey`
- Sort key: `score` (Number)
- Query with `ScanIndexForward: false` for top scores

## Lambda functions

- `get-leaderboard.mjs` — `GET ?limit=50` returns `{ rows: [...] }` with `avatarUrl` from `CoogFitFeedProfiles`
- `sync-leaderboard.mjs` — `POST` body matches `LeaderboardEntryPayload` in the app

Attach both to API Gateway (same pattern as `save-user-data` / `load-user-data`).

### `coogfit-get-leaderboard` env vars

```
LEADERBOARD_TABLE=CoogFitLeaderboard
LEADERBOARD_INDEX=boardKey-score-index
LEADERBOARD_BOARD_PREFIX=campus
FEED_PROFILES_TABLE=CoogFitFeedProfiles
```

IAM: add `dynamodb:BatchGetItem` on `arn:aws:dynamodb:us-east-2:*:table/CoogFitFeedProfiles` to the Lambda role.

Rebuild and upload:

```bash
cd backend/leaderboard
./build-zips.sh
```

## App configuration

After deploy, set these in `.env` or EAS secrets:

```
EXPO_PUBLIC_LEADERBOARD_GET_URL=https://YOUR_API.execute-api.us-east-2.amazonaws.com/get-leaderboard
EXPO_PUBLIC_LEADERBOARD_SYNC_URL=https://YOUR_API.execute-api.us-east-2.amazonaws.com/sync-leaderboard
```

Only **signed-in** users are synced (see `WorkoutContext`). The Rank tab reads live rows from `GET`.

## Security

`POST /sync-leaderboard` needs a Cognito JWT authorizer. The Lambda returns 401 without a verified user and 403 if `userId` is not theirs. The live route has the authorizer and these checks.

`GET /get-leaderboard` can stay public. The app sends the token when the user is signed in.
