# CoogFit

A cloud-based fitness app where athletes log workouts, climb a campus leaderboard and get personalized AI coaching.

## Features
- Lift and cardio logging with a live workout timer
- AI Coach chat that answers questions and builds workout plans from your recent training history
- A daily AI training recommendation based on your profile and progress
- Campus leaderboard and badges
- Athlete profiles and a social feed with likes and comments
- Progress photos and shareable workout cards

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
- `backend/`: Lambda functions for the feed, leaderboard, user data and progress photos

The Lambda function that calls Amazon Bedrock is not included in this repository.

## Run it
```bash
npm install
cp .env.example .env
npx expo start
```

The AWS backend is currently offline, so sign-in, cloud sync, the leaderboard, the feed and cloud AI responses are unavailable.

## Author
Gavin James, Management Information Systems, University of Houston
AWS Certified Cloud Practitioner
