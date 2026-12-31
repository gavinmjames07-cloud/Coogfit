# CoogFit

A cloud-based fitness app where athletes log workouts, climb a campus leaderboard and get personalized AI coaching.

## Features
- Lift and cardio logging with a live workout timer
- AI Coach chat that answers questions and builds workout plans from your recent training history
- A daily AI training recommendation based on your profile and progress
- Campus leaderboard and badges
- Athlete profiles and a social feed with likes and comments
- Progress photos stored on the phone, and shareable workout cards

Logging workouts works without an account. Sign in for AI Coach answers, cloud sync, a leaderboard score and posting to the feed.

## Screenshots
| Home | Train with the AI Coach | Stats | Leaderboard |
| --- | --- | --- | --- |
| <img src="docs/screenshots/home.png" width="200" alt="Home screen with today's mission and recent workouts"> | <img src="docs/screenshots/ai-coach.png" width="200" alt="AI Coach chat above the workout history"> | <img src="docs/screenshots/stats.png" width="200" alt="Stats screen with the weekly goal and totals"> | <img src="docs/screenshots/leaderboard.png" width="200" alt="Campus rankings with a points breakdown"> |

| Log a workout | Live workout | Badges | Campus feed |
| --- | --- | --- | --- |
| <img src="docs/screenshots/log-workout.png" width="200" alt="Workout logging screen with the lift library"> | <img src="docs/screenshots/live-workout.png" width="200" alt="Live workout screen guiding a bench press set"> | <img src="docs/screenshots/badges.png" width="200" alt="Badges with unlock progress"> | <img src="docs/screenshots/feed.png" width="200" alt="Feed post with likes and comments"> |

_Taken at phone size from a browser build of the app. The second row uses sample data._

## Built with
- **App:** React Native, Expo, TypeScript
- **Sign-in:** AWS Cognito
- **Backend:** AWS Lambda, API Gateway
- **Data and storage:** DynamoDB, S3
- **AI:** Amazon Bedrock

## Project layout
- `app/`: screens (Home, Train, Stats, Rank, Settings)
- `components/`, `hooks/`, `utils/`: shared interface and app logic
- `context/`: workout state and cloud sync
- `backend/`: Lambda functions for the feed, leaderboard, user data and progress photos (cloud photo backup and shared profile photos are not deployed yet)

The Lambda function that calls Amazon Bedrock is not included in this repository.

## Run it
```bash
npm install
cp .env.example .env
npx expo start
```

## Author
Gavin James, Management Information Systems, University of Houston
AWS Certified Cloud Practitioner
