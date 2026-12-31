# CoogFit

A cloud-based fitness app where athletes log workouts, climb a campus leaderboard and get personalized AI coaching.

## Features
- Lift and cardio logging with a live workout timer
- AI Coach chat that answers questions and builds workout plans from your recent training history
- A daily AI training recommendation based on your profile and progress
- Campus leaderboard and badges
- Athlete profiles and a social feed with likes and comments
- Progress photos stored on the phone, and shareable workout cards

## Screenshots
_Coming soon: Home, Train with the AI Coach, Stats and the leaderboard._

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
