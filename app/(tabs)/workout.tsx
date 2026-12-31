import { Ionicons } from '@expo/vector-icons';
import { AppIcon } from '@/components/ui/app-icon';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { impactHaptic, tapHaptic, warningHaptic } from '../../utils/haptics';
import { generateAIPlan, SignInRequiredError } from '../../api';
import { plainCoachText } from '../../utils/plain-coach-text';
import { PressableScale } from '../../components/ui/pressable-scale';
import { Atmosphere } from '../../components/ui/atmosphere';
import { CelebrationShareActions } from '@/components/share/celebration-share-actions';
import { useWorkoutShare } from '@/components/share/use-workout-share';
import { buildWorkoutSharePayload } from '@/utils/build-workout-share-payload';
import { fontSport, fontTitle, typeSize, typeLine } from '@/constants/typography';
import { useTabScreenPadding } from '@/hooks/use-tab-screen-padding';
import { useTabScrollToTop } from '@/hooks/use-tab-scroll-to-top';
import { useWallClockCountdown, useWallClockStopwatch } from '@/hooks/use-wall-clock-timer';
import { ListMotionRow } from '@/components/ui/list-motion-row';
import { RestCountdownRing } from '@/components/ui/rest-countdown-ring';
import { SetCompleteBurst } from '@/components/ui/set-complete-burst';
import { StaggeredFadeIn } from '@/components/ui/staggered-fade-in';
import { animateListInsert, animateListRemove } from '../../utils/layout-animation';
import { ScheduledWorkout, useWorkouts, Workout } from '@/context/WorkoutContext';
import ConfettiCannon from 'react-native-confetti-cannon';

type Mode = 'lift' | 'run';
type CardioType = 'Short Distance' | 'Long Cardio' | 'Walk' | 'Sprint Work' | 'Recovery' | 'Stairmaster' | 'HIIT' | 'Tempo' | 'Endurance';
type LiveLiftItem = { id: string; name: string; sets: number; reps: number; weight: string; restSeconds: number };
type LiveCardioItem = { id: string; name: string; rounds: number; workSeconds: number; restSeconds: number; distance: string };

type LiveCardioPreset = { title: string; subtitle: string; item: Omit<LiveCardioItem, 'id'> };

const liveCardioPresetsByType: Record<CardioType, LiveCardioPreset[]> = {
  'Short Distance': [
    { title: 'Mile Repeats', subtitle: '6 sets × 0.25 mi • stopwatch', item: { name: 'Mile Repeat', rounds: 6, workSeconds: 0, restSeconds: 90, distance: '0.25' } },
    { title: '800m Repeats', subtitle: '5 sets × 0.5 mi • stopwatch', item: { name: '800m Repeat', rounds: 5, workSeconds: 0, restSeconds: 120, distance: '0.5' } },
    { title: 'Quick 200s', subtitle: '10 sets × 200m • stopwatch', item: { name: '200m Repeat', rounds: 10, workSeconds: 0, restSeconds: 45, distance: '0.12' } },
    { title: 'Half-Mile Push', subtitle: '4 sets × 0.5 mi • stopwatch', item: { name: 'Half-Mile Push', rounds: 4, workSeconds: 0, restSeconds: 120, distance: '0.5' } },
  ],
  'Long Cardio': [
    { title: 'Mile Progression', subtitle: '4 sets × 1 mi • stopwatch', item: { name: 'Mile Progression', rounds: 4, workSeconds: 0, restSeconds: 180, distance: '1' } },
    { title: '2K Repeats', subtitle: '3 sets × 1.25 mi • stopwatch', item: { name: '2K Repeat', rounds: 3, workSeconds: 0, restSeconds: 240, distance: '1.25' } },
    { title: 'Long Tempo Block', subtitle: '2 sets × 2 mi • stopwatch', item: { name: 'Tempo Block', rounds: 2, workSeconds: 0, restSeconds: 300, distance: '2' } },
    { title: 'Endurance Builder', subtitle: '1 set × 5 mi • stopwatch', item: { name: 'Long Steady', rounds: 1, workSeconds: 0, restSeconds: 0, distance: '5' } },
  ],
  Walk: [
    { title: 'Brisk Walk Sets', subtitle: '6 sets × 5 min • countdown', item: { name: 'Brisk Walk', rounds: 6, workSeconds: 300, restSeconds: 120, distance: '' } },
    { title: 'Walk / Jog', subtitle: '8 sets × 3 min • countdown', item: { name: 'Walk Interval', rounds: 8, workSeconds: 180, restSeconds: 60, distance: '' } },
    { title: 'Incline Walk', subtitle: '5 sets × 4 min • countdown', item: { name: 'Incline Walk', rounds: 5, workSeconds: 240, restSeconds: 90, distance: '' } },
    { title: 'Recovery Walk', subtitle: '4 sets × 8 min • countdown', item: { name: 'Easy Walk', rounds: 4, workSeconds: 480, restSeconds: 60, distance: '' } },
  ],
  'Sprint Work': [
    { title: 'Track 200s', subtitle: '8 sets × 200m • stopwatch', item: { name: '200m Sprint', rounds: 8, workSeconds: 0, restSeconds: 60, distance: '0.12' } },
    { title: 'Track Laps', subtitle: '6 sets × 400m • stopwatch', item: { name: '400m Lap', rounds: 6, workSeconds: 0, restSeconds: 90, distance: '0.25' } },
    { title: 'Sprint 30/60', subtitle: '10 sets × 30s • countdown', item: { name: '30s Sprint', rounds: 10, workSeconds: 30, restSeconds: 60, distance: '' } },
    { title: 'Flying 100s', subtitle: '12 sets × 100m • stopwatch', item: { name: '100m Fly', rounds: 12, workSeconds: 0, restSeconds: 90, distance: '0.06' } },
  ],
  Recovery: [
    { title: 'Easy Jog Sets', subtitle: '5 sets × 4 min • countdown', item: { name: 'Easy Jog', rounds: 5, workSeconds: 240, restSeconds: 120, distance: '' } },
    { title: 'Shakeout Miles', subtitle: '3 sets × 0.5 mi • stopwatch', item: { name: 'Shakeout Mile', rounds: 3, workSeconds: 0, restSeconds: 90, distance: '0.5' } },
    { title: 'Pool Recovery', subtitle: '4 sets × 5 min • countdown', item: { name: 'Recovery Pace', rounds: 4, workSeconds: 300, restSeconds: 90, distance: '' } },
    { title: 'Zone 1 Blocks', subtitle: '6 sets × 3 min • countdown', item: { name: 'Zone 1 Block', rounds: 6, workSeconds: 180, restSeconds: 60, distance: '' } },
  ],
  Stairmaster: [
    { title: 'Stair Sprints', subtitle: '10 sets × 30s • countdown', item: { name: 'Stair Sprint', rounds: 10, workSeconds: 30, restSeconds: 60, distance: '' } },
    { title: 'Climb Intervals', subtitle: '6 sets × 2 min • countdown', item: { name: 'Climb Interval', rounds: 6, workSeconds: 120, restSeconds: 90, distance: '' } },
    { title: 'Step Pyramid', subtitle: '8 sets × 45s • countdown', item: { name: 'Step Pyramid', rounds: 8, workSeconds: 45, restSeconds: 45, distance: '' } },
    { title: 'Long Climb', subtitle: '3 sets × 5 min • countdown', item: { name: 'Long Climb', rounds: 3, workSeconds: 300, restSeconds: 120, distance: '' } },
  ],
  HIIT: [
    { title: 'HIIT Bursts', subtitle: '12 sets × 20s • countdown', item: { name: 'HIIT Burst', rounds: 12, workSeconds: 20, restSeconds: 40, distance: '' } },
    { title: 'Tabata Blocks', subtitle: '8 sets × 20s • countdown', item: { name: 'Tabata', rounds: 8, workSeconds: 20, restSeconds: 10, distance: '' } },
    { title: '40/20 Repeats', subtitle: '10 sets × 40s • countdown', item: { name: '40/20', rounds: 10, workSeconds: 40, restSeconds: 20, distance: '' } },
    { title: 'Bike HIIT', subtitle: '8 sets × 30s • countdown', item: { name: 'Bike Burst', rounds: 8, workSeconds: 30, restSeconds: 60, distance: '' } },
  ],
  Tempo: [
    { title: 'Tempo Miles', subtitle: '3 sets × 1 mi • stopwatch', item: { name: 'Tempo Mile', rounds: 3, workSeconds: 0, restSeconds: 120, distance: '1' } },
    { title: 'Controlled 800s', subtitle: '5 sets × 0.5 mi • stopwatch', item: { name: 'Tempo 800', rounds: 5, workSeconds: 0, restSeconds: 90, distance: '0.5' } },
    { title: '20 Min Tempo', subtitle: '2 sets × 10 min • countdown', item: { name: 'Tempo Block', rounds: 2, workSeconds: 600, restSeconds: 180, distance: '' } },
    { title: 'Progression Run', subtitle: '4 sets × 0.5 mi • stopwatch', item: { name: 'Progression', rounds: 4, workSeconds: 0, restSeconds: 60, distance: '0.5' } },
  ],
  Endurance: [
    { title: '5K Repeats', subtitle: '3 sets × 3.1 mi • stopwatch', item: { name: '5K Repeat', rounds: 3, workSeconds: 0, restSeconds: 240, distance: '3.1' } },
    { title: '10K Builder', subtitle: '2 sets × 4 mi • stopwatch', item: { name: '10K Builder', rounds: 2, workSeconds: 0, restSeconds: 300, distance: '4' } },
    { title: 'Long Intervals', subtitle: '4 sets × 2 mi • stopwatch', item: { name: 'Long Interval', rounds: 4, workSeconds: 0, restSeconds: 180, distance: '2' } },
    { title: 'Base Mile Sets', subtitle: '6 sets × 1 mi • stopwatch', item: { name: 'Base Mile', rounds: 6, workSeconds: 0, restSeconds: 90, distance: '1' } },
  ],
};
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const liftTemplates = [
  { name: 'Push Day', exercise: 'Bench Press', sets: '4', reps: '8', weight: '135' },
  { name: 'Pull Day', exercise: 'Lat Pulldown', sets: '4', reps: '10', weight: '100' },
  { name: 'Leg Day', exercise: 'Squat', sets: '4', reps: '8', weight: '185' },
];

type LiftSource = 'normal' | 'machine';

const liftLibrary: { category: string; normal: string[]; machine: string[] }[] = [
  {
    category: 'Push',
    normal: ['Bench Press', 'Incline Bench Press', 'Dumbbell Bench Press', 'Incline DB Press', 'Overhead Press', 'Push Press', 'Dips', 'Close-Grip Bench Press', 'Landmine Press', 'Arnold Press', 'DB Fly', 'Cable Fly', 'Floor Press', 'Skull Crushers', 'Tricep Pushdown'],
    machine: ['Machine Chest Press', 'Pec Deck Fly', 'Cable Chest Fly', 'Smith Machine Bench', 'Machine Shoulder Press', 'Cable Lateral Raise', 'Rope Pushdown', 'Assisted Dip Machine', 'Cable Triceps Extension', 'Machine Incline Press', 'Hammer Strength Chest Press', 'Dual Cable Crossover', 'Machine Dip', 'Overhead Cable Extension', 'Smith Incline Press'],
  },
  {
    category: 'Pull',
    normal: ['Pull-Up', 'Chin-Up', 'Barbell Row', 'Dumbbell Row', 'Pendlay Row', 'Deadlift', 'Romanian Deadlift', 'Hammer Curl', 'Barbell Curl', 'Rear Delt Raise', 'T-Bar Row', 'Meadows Row', 'Inverted Row', 'EZ Bar Curl', 'Barbell Shrug'],
    machine: ['Lat Pulldown', 'Seated Cable Row', 'Chest-Supported Row', 'Assisted Pull-Up', 'Face Pull', 'Cable Curl', 'Straight-Arm Pulldown', 'Reverse Pec Deck', 'Machine Row', 'Preacher Curl Machine', 'Single-Arm Lat Pulldown', 'Low Row Machine', 'High Row Machine', 'Machine Shrug', 'Cable Hammer Curl'],
  },
  {
    category: 'Legs',
    normal: ['Back Squat', 'Front Squat', 'Goblet Squat', 'Walking Lunge', 'Bulgarian Split Squat', 'Romanian Deadlift', 'Hip Thrust', 'Step-Up', 'Trap Bar Deadlift', 'Calf Raise', 'Sumo Deadlift', 'Reverse Lunge', 'Single-Leg RDL', 'Nordic Ham Curl', 'Sissy Squat'],
    machine: ['Leg Press', 'Hack Squat', 'Leg Extension', 'Seated Leg Curl', 'Lying Leg Curl', 'Smith Machine Squat', 'Hip Abductor', 'Hip Adductor', 'Standing Calf Raise Machine', 'Glute Kickback Machine', 'Belt Squat', 'Pendulum Squat', 'Single-Leg Press', 'Donkey Calf Raise', 'V-Squat Machine'],
  },
  {
    category: 'Athletic',
    normal: ['Box Jump', 'Broad Jump', 'Power Clean', 'Clean Pull', 'Kettlebell Swing', 'Medicine Ball Slam', 'Sled Push', 'Farmer Carry', 'Jump Squat', 'Depth Jump', 'Hang Clean', 'Snatch', 'Burpee', 'Tire Flip', 'Agility Ladder'],
    machine: ['SkiErg Power Intervals', 'Assault Bike Sprint', 'Row Erg Sprint', 'Cable Woodchop', 'Cable Rotational Press', 'Sled Machine Push', 'Treadmill Hill Sprint', 'Battle Rope Station', 'Jacobs Ladder', 'Keiser Squat', 'Stair Climber Sprint', 'VersaClimber', 'Watt Bike Sprint', 'Elliptical Power Sprint', 'Cable Sprint Drag'],
  },
  {
    category: 'Core',
    normal: ['Plank', 'Side Plank', 'Hanging Knee Raise', 'Hollow Hold', 'Russian Twist', 'V-Up', 'Dead Bug', 'Bird Dog', 'Ab Wheel Rollout', 'Mountain Climber', 'Toes to Bar', 'Leg Raise', 'Bicycle Crunch', 'Flutter Kick', 'L-Sit'],
    machine: ['Cable Crunch', 'Pallof Press', 'Cable Woodchop', 'Captain Chair Raise', 'Decline Sit-Up Bench', 'Ab Crunch Machine', 'Torso Rotation Machine', 'Cable Anti-Rotation Hold', 'Back Extension Machine', 'Roman Chair Hold', 'Hanging Leg Raise Chair', 'Oblique Crunch Machine', 'Cable Side Bend', 'GHD Sit-Up', 'Machine Leg Raise'],
  },
];

const cardioTemplates = [
  { name: 'Easy Cardio', distance: '2', time: '20', cardioType: 'Recovery' as CardioType },
  { name: 'Tempo Cardio', distance: '3', time: '25', cardioType: 'Tempo' as CardioType },
  { name: 'Sprint Work', distance: '1', time: '12', cardioType: 'Sprint Work' as CardioType },
];

const cardioTypes: { label: CardioType; helper: string; icon: any }[] = [
  { label: 'Short Distance', helper: 'Quick mileage', icon: 'walk' },
  { label: 'Long Cardio', helper: 'Steady endurance', icon: 'map-marker-distance' },
  { label: 'Walk', helper: 'Low impact', icon: 'walk' },
  { label: 'Sprint Work', helper: 'Speed intervals', icon: 'run-fast' },
  { label: 'Recovery', helper: 'Easy effort', icon: 'heart-pulse' },
  { label: 'Stairmaster', helper: 'Step mill / stairs', icon: 'stairs' },
  { label: 'HIIT', helper: 'Hard bursts', icon: 'lightning-bolt' },
  { label: 'Tempo', helper: 'Controlled pace', icon: 'speedometer' },
  { label: 'Endurance', helper: 'Base builder', icon: 'timer-sand' },
];

const logCardioTypes = cardioTypes.filter((item) => item.label !== 'HIIT');

const aiRecommendationPool = [
  { title: 'Engine Builder', subtitle: 'Easy cardio • 2 miles • 20 min', type: 'run' as Mode, exercise: '', sets: '', reps: '', weight: '', distance: '2', time: '20' },
  { title: 'Campus Tempo', subtitle: 'Tempo cardio • 3 miles • 26 min', type: 'run' as Mode, exercise: '', sets: '', reps: '', weight: '', distance: '3', time: '26' },
  { title: 'Speed Burst', subtitle: 'Sprint work • 1 mile • 12 min', type: 'run' as Mode, exercise: '', sets: '', reps: '', weight: '', distance: '1', time: '12' },
  { title: 'Long Cardio Lite', subtitle: 'Steady cardio • 4 miles • 40 min', type: 'run' as Mode, exercise: '', sets: '', reps: '', weight: '', distance: '4', time: '40' },
  { title: 'Recovery Miles', subtitle: 'Easy pace • 1.5 miles • 18 min', type: 'run' as Mode, exercise: '', sets: '', reps: '', weight: '', distance: '1.5', time: '18' },
  { title: '5K Builder', subtitle: 'Controlled cardio • 3.1 miles • 31 min', type: 'run' as Mode, exercise: '', sets: '', reps: '', weight: '', distance: '3.1', time: '31' },
  { title: 'Hill Grinder', subtitle: 'Stairmaster • 2 miles • 24 min', type: 'run' as Mode, exercise: '', sets: '', reps: '', weight: '', distance: '2', time: '24' },
  { title: 'Track Starter', subtitle: 'Intervals • 2 miles • 22 min', type: 'run' as Mode, exercise: '', sets: '', reps: '', weight: '', distance: '2', time: '22' },
  { title: 'Cardio Kick', subtitle: 'Fast finish cardio • 2.5 miles • 25 min', type: 'run' as Mode, exercise: '', sets: '', reps: '', weight: '', distance: '2.5', time: '25' },
  { title: 'Zone Two Day', subtitle: 'Breathable pace • 3 miles • 33 min', type: 'run' as Mode, exercise: '', sets: '', reps: '', weight: '', distance: '3', time: '33' },
  { title: 'Push Power', subtitle: 'Bench Press • 4x8 @ 135 lb', type: 'lift' as Mode, exercise: 'Bench Press', sets: '4', reps: '8', weight: '135', distance: '', time: '' },
  { title: 'Pull Strength', subtitle: 'Lat Pulldown • 4x10 @ 100 lb', type: 'lift' as Mode, exercise: 'Lat Pulldown', sets: '4', reps: '10', weight: '100', distance: '', time: '' },
  { title: 'Leg Drive', subtitle: 'Squat • 4x8 @ 185 lb', type: 'lift' as Mode, exercise: 'Squat', sets: '4', reps: '8', weight: '185', distance: '', time: '' },
  { title: 'Chest Volume', subtitle: 'Incline DB Press • 3x10 @ 45 lb', type: 'lift' as Mode, exercise: 'Incline DB Press', sets: '3', reps: '10', weight: '45', distance: '', time: '' },
  { title: 'Back Builder', subtitle: 'Seated Row • 4x10 @ 110 lb', type: 'lift' as Mode, exercise: 'Seated Row', sets: '4', reps: '10', weight: '110', distance: '', time: '' },
  { title: 'Quad Attack', subtitle: 'Leg Press • 4x12 @ 225 lb', type: 'lift' as Mode, exercise: 'Leg Press', sets: '4', reps: '12', weight: '225', distance: '', time: '' },
  { title: 'Shoulder Armor', subtitle: 'Shoulder Press • 3x10 @ 65 lb', type: 'lift' as Mode, exercise: 'Shoulder Press', sets: '3', reps: '10', weight: '65', distance: '', time: '' },
  { title: 'Arm Finisher', subtitle: 'Cable Curl • 3x12 @ 45 lb', type: 'lift' as Mode, exercise: 'Cable Curl', sets: '3', reps: '12', weight: '45', distance: '', time: '' },
  { title: 'Posterior Chain', subtitle: 'Romanian Deadlift • 4x8 @ 135 lb', type: 'lift' as Mode, exercise: 'Romanian Deadlift', sets: '4', reps: '8', weight: '135', distance: '', time: '' },
  { title: 'Core Lock', subtitle: 'Cable Crunch • 4x15 @ 60 lb', type: 'lift' as Mode, exercise: 'Cable Crunch', sets: '4', reps: '15', weight: '60', distance: '', time: '' },
  { title: 'Explosive Push', subtitle: 'Push Press • 3x6 @ 95 lb', type: 'lift' as Mode, exercise: 'Push Press', sets: '3', reps: '6', weight: '95', distance: '', time: '' },
  { title: 'Deadlift Day', subtitle: 'Deadlift • 3x5 @ 185 lb', type: 'lift' as Mode, exercise: 'Deadlift', sets: '3', reps: '5', weight: '185', distance: '', time: '' },
  { title: 'Hamstring Heat', subtitle: 'Leg Curl • 3x12 @ 80 lb', type: 'lift' as Mode, exercise: 'Leg Curl', sets: '3', reps: '12', weight: '80', distance: '', time: '' },
  { title: 'Lat Width', subtitle: 'Assisted Pull-Up • 4x8 @ 70 lb', type: 'lift' as Mode, exercise: 'Assisted Pull-Up', sets: '4', reps: '8', weight: '70', distance: '', time: '' },
  { title: 'Upper Pump', subtitle: 'Dumbbell Row • 3x10 @ 55 lb', type: 'lift' as Mode, exercise: 'Dumbbell Row', sets: '3', reps: '10', weight: '55', distance: '', time: '' },
  { title: 'Campus Circuit', subtitle: 'Cardio 1 mi + Bench 3x8', type: 'run' as Mode, exercise: '', sets: '', reps: '', weight: '', distance: '1', time: '10' },
  { title: 'Conditioning Check', subtitle: 'Cardio 2 mi + Core finisher', type: 'run' as Mode, exercise: '', sets: '', reps: '', weight: '', distance: '2', time: '20' },
  { title: 'Legs Then Lungs', subtitle: 'Easy cardio • 1 mile • 11 min', type: 'run' as Mode, exercise: '', sets: '', reps: '', weight: '', distance: '1', time: '11' },
  { title: 'Fast Feet', subtitle: 'Short pace run • 1.25 miles • 13 min', type: 'run' as Mode, exercise: '', sets: '', reps: '', weight: '', distance: '1.25', time: '13' },
  { title: 'Saturday Stride', subtitle: 'Long easy • 3.5 miles • 38 min', type: 'run' as Mode, exercise: '', sets: '', reps: '', weight: '', distance: '3.5', time: '38' },
  { title: 'Monday Momentum', subtitle: 'Bench Press • 3x10 @ 115 lb', type: 'lift' as Mode, exercise: 'Bench Press', sets: '3', reps: '10', weight: '115', distance: '', time: '' },
  { title: 'Tuesday Tank', subtitle: 'Squat • 3x10 @ 155 lb', type: 'lift' as Mode, exercise: 'Squat', sets: '3', reps: '10', weight: '155', distance: '', time: '' },
  { title: 'Back To Business', subtitle: 'Lat Pulldown • 3x12 @ 90 lb', type: 'lift' as Mode, exercise: 'Lat Pulldown', sets: '3', reps: '12', weight: '90', distance: '', time: '' },
  { title: 'Finish Strong', subtitle: 'Treadmill cardio • 2.2 miles • 23 min', type: 'run' as Mode, exercise: '', sets: '', reps: '', weight: '', distance: '2.2', time: '23' },
  { title: 'PR Prep', subtitle: 'Main lift • 5x5 @ moderate weight', type: 'lift' as Mode, exercise: 'Bench Press', sets: '5', reps: '5', weight: '125', distance: '', time: '' },
  { title: 'Endurance Base', subtitle: 'Easy cardio • 4.5 miles • 48 min', type: 'run' as Mode, exercise: '', sets: '', reps: '', weight: '', distance: '4.5', time: '48' },
  { title: 'Sprint Starter', subtitle: 'Cardio • 1 mile • 9 min', type: 'run' as Mode, exercise: '', sets: '', reps: '', weight: '', distance: '1', time: '9' },
  { title: 'Hypertrophy Hit', subtitle: 'Chest Fly • 3x12 @ 35 lb', type: 'lift' as Mode, exercise: 'Chest Fly', sets: '3', reps: '12', weight: '35', distance: '', time: '' },
  { title: 'Glute Builder', subtitle: 'Hip Thrust • 4x10 @ 135 lb', type: 'lift' as Mode, exercise: 'Hip Thrust', sets: '4', reps: '10', weight: '135', distance: '', time: '' },
  { title: 'Calf Crusher', subtitle: 'Calf Raise • 4x15 @ 120 lb', type: 'lift' as Mode, exercise: 'Calf Raise', sets: '4', reps: '15', weight: '120', distance: '', time: '' },
  { title: 'Speed Ladder', subtitle: 'Cardio • 2.75 miles • 28 min', type: 'run' as Mode, exercise: '', sets: '', reps: '', weight: '', distance: '2.75', time: '28' },
  { title: 'Recovery Lift', subtitle: 'Goblet Squat • 3x12 @ 50 lb', type: 'lift' as Mode, exercise: 'Goblet Squat', sets: '3', reps: '12', weight: '50', distance: '', time: '' },
  { title: 'Athlete Day', subtitle: 'Box Squat • 4x6 @ 155 lb', type: 'lift' as Mode, exercise: 'Box Squat', sets: '4', reps: '6', weight: '155', distance: '', time: '' },
  { title: 'Mile Marker', subtitle: 'Timed cardio mile • 1 mile • 8 min', type: 'run' as Mode, exercise: '', sets: '', reps: '', weight: '', distance: '1', time: '8' },
  { title: 'Cardio Reset', subtitle: 'Very easy cardio • 1 mile • 13 min', type: 'run' as Mode, exercise: '', sets: '', reps: '', weight: '', distance: '1', time: '13' },
  { title: 'Power Pull', subtitle: 'Barbell Row • 4x8 @ 115 lb', type: 'lift' as Mode, exercise: 'Barbell Row', sets: '4', reps: '8', weight: '115', distance: '', time: '' },
  { title: 'Triceps Lockout', subtitle: 'Rope Pushdown • 3x12 @ 50 lb', type: 'lift' as Mode, exercise: 'Rope Pushdown', sets: '3', reps: '12', weight: '50', distance: '', time: '' },
  { title: 'Fresh Legs', subtitle: 'Easy cardio • 2.8 miles • 30 min', type: 'run' as Mode, exercise: '', sets: '', reps: '', weight: '', distance: '2.8', time: '30' },
  { title: 'Cougar Climb', subtitle: 'Stairmaster • 2 miles • 25 min', type: 'run' as Mode, exercise: '', sets: '', reps: '', weight: '', distance: '2', time: '25' },
  { title: 'Full Body Spark', subtitle: 'Clean Pull • 3x5 @ 115 lb', type: 'lift' as Mode, exercise: 'Clean Pull', sets: '3', reps: '5', weight: '115', distance: '', time: '' },
];

const LIVE_CARDIO_TIMER_TICK_MS = 10;

const LIVE_REST_OPTIONS = [
  { label: '30s', seconds: 30 },
  { label: '60s', seconds: 60 },
  { label: '90s', seconds: 90 },
  { label: '2m', seconds: 120 },
  { label: '3m', seconds: 180 },
] as const;

function formatStopwatch(seconds: number) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatStopwatchMs(ms: number) {
  const safe = Math.max(0, Math.floor(ms));
  const mins = Math.floor(safe / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const centis = Math.floor((safe % 1000) / 10);
  return `${mins}:${secs.toString().padStart(2, '0')}.${centis.toString().padStart(2, '0')}`;
}

function formatCardioIntervalTarget(item: LiveCardioItem, unit: string) {
  const parts: string[] = [];
  if (item.distance.trim()) parts.push(`${item.distance} ${unit}`);
  if (item.workSeconds > 0) parts.push(`${formatStopwatch(item.workSeconds)} work`);
  return parts.length > 0 ? parts.join(' • ') : 'Open effort';
}

function parseWorkDurationSeconds(minutes: string, seconds: string) {
  const min = Math.max(0, Number(minutes || 0) || 0);
  const sec = Math.min(59, Math.max(0, Number(seconds || 0) || 0));
  return min * 60 + sec;
}

function splitWorkDurationSeconds(total: number) {
  const safe = Math.max(0, total);
  return { minutes: Math.floor(safe / 60), seconds: safe % 60 };
}

/** Sets × time → countdown; sets × distance → stopwatch (distance wins if both are set). */
function cardioIntervalUsesCountdown(segment: { workSeconds: number; distance?: string }) {
  const hasDistance = Boolean((segment.distance ?? '').trim());
  const hasWorkTime = segment.workSeconds > 0;
  if (hasDistance) return false;
  return hasWorkTime;
}

type CardioClockTab = 'stopwatch' | 'timer';
type CardioSessionMode = 'stopwatch' | 'countdown';

const WHEEL_ITEM_HEIGHT = 44;
const TIMER_MINUTE_VALUES = Array.from({ length: 61 }, (_, index) => index);
const TIMER_SECOND_VALUES = Array.from({ length: 60 }, (_, index) => index);

function workoutTitle(workout: Workout) {
  if (workout.type === 'run') {
    if (workout.liveCardio) return `Live Cardio · ${workout.cardioType || 'Session'}`;
    return workout.cardioType || 'Cardio Session';
  }
  if (workout.liveSession && workout.liveSessionLifts?.length) {
    return `Live Session · ${workout.liveSessionLifts.length} lifts`;
  }
  return workout.exercise || 'Lift Session';
}

function durationToMinutesForWorkout(value: string) {
  if (value.includes(':')) {
    const [mins, secs] = value.split(':').map((part) => Number(part));
    return (Number.isFinite(mins) ? mins : 0) + ((Number.isFinite(secs) ? secs : 0) / 60);
  }
  const direct = Number(value);
  return Number.isFinite(direct) ? direct : 0;
}

function paceLabelFromMinutes(pace: number) {
  if (pace <= 0) return '—';
  return `${Math.floor(pace)}:${Math.round((pace % 1) * 60).toString().padStart(2, '0')}`;
}

type WorkoutDetailSection = { title: string; lines: string[] };

type WorkoutDetail = {
  headline: string;
  subtitle: string;
  sections: WorkoutDetailSection[];
  prBadges: string[];
};

function priorLiftWeightsForExercise(others: Workout[], exercise: string) {
  const weights: number[] = [];
  for (const wk of others) {
    if (wk.type !== 'lift') continue;
    if (wk.exercise === exercise) weights.push(Number(wk.weight || 0));
    wk.liveSessionLifts?.forEach((lift) => {
      if (lift.exercise === exercise) weights.push(Number(lift.weight || 0));
    });
  }
  return weights;
}

function buildWorkoutDetail(workout: Workout, workoutIndex: number | null, allWorkouts: Workout[], unit: string): WorkoutDetail {
  const others = workoutIndex === null ? allWorkouts : allWorkouts.filter((_, i) => i !== workoutIndex);
  const prBadges: string[] = [];
  const sections: WorkoutDetailSection[] = [];
  const dateStr = new Date(workout.date).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  if (workout.type === 'run') {
    const dist = Number(workout.distance || 0);
    const mins = durationToMinutesForWorkout(workout.time || '0');
    const pace = dist > 0 ? mins / dist : 0;
    const prevRuns = others.filter((w) => w.type === 'run');
    const prevLongest = prevRuns.reduce((max, w) => Math.max(max, Number(w.distance || 0)), 0);
    const prevFastest = prevRuns.reduce((best, w) => {
      const d = Number(w.distance || 0);
      const t = durationToMinutesForWorkout(w.time || '0');
      if (!d || !t) return best;
      const next = t / d;
      return best === 0 ? next : Math.min(best, next);
    }, 0);
    if (dist > prevLongest && dist > 0) prBadges.push('Distance PR');
    if (pace > 0 && (prevFastest === 0 || pace < prevFastest)) prBadges.push('Pace PR');

    sections.push({
      title: 'Summary',
      lines: [
        workout.cardioType || 'Cardio',
        `${dist.toFixed(2)} ${unit}`,
        `Time: ${workout.time || '—'}`,
        pace > 0 ? `Pace: ${paceLabelFromMinutes(pace)} / ${unit}` : '',
        workout.sessionDurationSeconds ? `Session clock: ${formatStopwatch(workout.sessionDurationSeconds)}` : '',
      ].filter(Boolean) as string[],
    });

    if (workout.intervalTimesMs && workout.intervalTimesMs.length > 0) {
      const avg = workout.avgIntervalMs
        ?? Math.round(workout.intervalTimesMs.reduce((sum, value) => sum + value, 0) / workout.intervalTimesMs.length);
      sections.push({
        title: 'Interval times',
        lines: workout.intervalTimesMs.map((ms, index) => `Round ${index + 1}: ${formatStopwatchMs(ms)}`),
      });
      sections.push({
        title: 'Interval stats',
        lines: [
          `Average: ${formatStopwatchMs(avg)}`,
          `Fastest: ${formatStopwatchMs(Math.min(...workout.intervalTimesMs))}`,
          `Slowest: ${formatStopwatchMs(Math.max(...workout.intervalTimesMs))}`,
        ],
      });
    }

    if (workout.liveCardioSegments && workout.liveCardioSegments.length > 0) {
      sections.push({
        title: 'Session plan',
        lines: workout.liveCardioSegments.map((seg, index) => {
          const effort = seg.workSeconds > 0
            ? formatStopwatch(seg.workSeconds)
            : (seg.distance?.trim() ? `${seg.distance} ${unit}` : 'open effort');
          return `${index + 1}. ${seg.name} · ${seg.rounds} rounds · ${effort}`;
        }),
      });
    }

    return { headline: workoutTitle(workout), subtitle: dateStr, sections, prBadges };
  }

  if (workout.liveSession && workout.liveSessionLifts?.length) {
    const liftLines: string[] = [];
    for (const lift of workout.liveSessionLifts) {
      const liftWeight = Number(lift.weight || 0);
      const prevBest = priorLiftWeightsForExercise(others, lift.exercise).reduce((max, value) => Math.max(max, value), 0);
      const isPr = liftWeight > 0 && liftWeight > prevBest;
      if (isPr) prBadges.push(`${lift.exercise} PR`);
      liftLines.push(
        `${lift.exercise}: ${lift.sets}×${lift.reps}${lift.weight ? ` @ ${lift.weight} lb` : ''}${isPr ? ' · PR' : ''}`,
      );
    }
    sections.push({ title: 'Lifts', lines: liftLines });
    const totalSets = workout.liveSessionLifts.reduce((sum, lift) => sum + Number(lift.sets || 0), 0);
    sections.push({
      title: 'Session',
      lines: [
        ...(workout.sessionDurationSeconds ? [`Duration: ${formatStopwatch(workout.sessionDurationSeconds)}`] : []),
        `Exercises: ${workout.liveSessionLifts.length}`,
        `Total sets: ${totalSets}`,
      ],
    });
    return { headline: workoutTitle(workout), subtitle: dateStr, sections, prBadges: [...new Set(prBadges)] };
  }

  const exerciseName = workout.exercise || 'Lift';
  const liftWeight = Number(workout.weight || 0);
  const prevExerciseBest = priorLiftWeightsForExercise(others, exerciseName).reduce((max, value) => Math.max(max, value), 0);
  if (liftWeight > 0 && liftWeight > prevExerciseBest) prBadges.push(`${exerciseName} PR`);

  const prevGlobalBest = others
    .filter((wk) => wk.type === 'lift')
    .reduce((max, wk) => {
      const candidates = [Number(wk.weight || 0)];
      wk.liveSessionLifts?.forEach((lift) => candidates.push(Number(lift.weight || 0)));
      return Math.max(max, ...candidates);
    }, 0);
  if (liftWeight > 0 && liftWeight > prevGlobalBest) prBadges.push('Heaviest lift PR');

  sections.push({
    title: 'Lift',
    lines: [
      exerciseName,
      `${workout.sets || 0} sets × ${workout.reps || 0} reps`,
      workout.weight ? `${workout.weight} lb` : 'Weight not logged',
    ],
  });

  return { headline: workoutTitle(workout), subtitle: dateStr, sections, prBadges: [...new Set(prBadges)] };
}

function workoutSub(workout: Workout, unit = 'mi') {
  if (workout.type === 'run') {
    const intervalNote = workout.intervalTimesMs?.length ? ` • ${workout.intervalTimesMs.length} intervals` : '';
    return `${workout.cardioType || 'Cardio'} • ${workout.distance || 0} ${unit} • ${workout.time || 0}${intervalNote}`;
  }
  if (workout.liveSession && workout.liveSessionLifts?.length) {
    const totalSets = workout.liveSessionLifts.reduce((sum, lift) => sum + Number(lift.sets || 0), 0);
    const duration = workout.sessionDurationSeconds ? formatStopwatch(workout.sessionDurationSeconds) : '';
    return [duration, `${totalSets} sets`].filter(Boolean).join(' • ');
  }
  return `${workout.sets || 0}x${workout.reps || 0}${workout.weight ? ` @ ${workout.weight} lb` : ''}`;
}

export default function WorkoutScreen() {
  const { workouts, addWorkout, editWorkout, deleteWorkout, unit, favoriteWorkouts, toggleFavoriteWorkout, isFavoriteWorkout, schedule, addScheduledWorkout, deleteScheduledWorkout, weeklyGoal, athleteProfile, theme } = useWorkouts();
  const styles = makeStyles(theme);
  const screenPadding = useTabScreenPadding();
  const scrollRef = useTabScrollToTop();
  const { shareWorkout: shareHistoryWorkout, ShareCapture } = useWorkoutShare({
    workouts,
    unit,
    athleteName: athleteProfile.name,
    theme,
  });
  const celebrationScale = useState(() => new Animated.Value(0.92))[0];
  const celebrationOpacity = useState(() => new Animated.Value(0))[0];
  const runRecapScale = useState(() => new Animated.Value(0.92))[0];
  const runRecapOpacity = useState(() => new Animated.Value(0))[0];
  const [mode, setMode] = useState<Mode>('lift');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [exercise, setExercise] = useState('');
  const [sets, setSets] = useState('');
  const [reps, setReps] = useState('');
  const [weight, setWeight] = useState('');
  const [distance, setDistance] = useState('');
  const [time, setTime] = useState('');
  const [cardioType, setCardioType] = useState<CardioType>('Short Distance');
  const [selectedDay, setSelectedDay] = useState('Mon');
  const [stopwatchSeconds, setStopwatchSeconds] = useState(0);
  const [stopwatchRunning, setStopwatchRunning] = useState(false);
  const [cardioClockTab, setCardioClockTab] = useState<CardioClockTab>('stopwatch');
  const [cardioSessionMode, setCardioSessionMode] = useState<CardioSessionMode>('stopwatch');
  const [timerPickerMinutes, setTimerPickerMinutes] = useState(5);
  const [timerPickerSeconds, setTimerPickerSeconds] = useState(0);
  const [countdownSeconds, setCountdownSeconds] = useState(0);
  const [countdownInitial, setCountdownInitial] = useState(0);
  const [cardioWheelDragging, setCardioWheelDragging] = useState(false);
  const cardioWheelDragDepthRef = useRef(0);
  const [pulse] = useState(new Animated.Value(1));
  const [toolTab, setToolTab] = useState<'recent' | 'favorites' | 'templates'>('recent');
  const [liftLibraryTab, setLiftLibraryTab] = useState<'popular' | 'recent'>('popular');
  const [liftSectionTab, setLiftSectionTab] = useState<'log' | 'live'>('log');
  const [cardioSectionTab, setCardioSectionTab] = useState<'log' | 'live'>('log');
  const [coachInput, setCoachInput] = useState('');
  const [coachLoading, setCoachLoading] = useState(false);
  const [coachCollapsed, setCoachCollapsed] = useState(false);
  const [coachMessages, setCoachMessages] = useState([
    { role: 'coach' as const, text: 'Tell me your goal and I’ll build a plan using your workout history.' },
  ]);
  const [recommendationIndex] = useState(() => Math.floor(Math.random() * aiRecommendationPool.length));
  const [liftSourceByCategory, setLiftSourceByCategory] = useState<Record<string, LiftSource>>(() =>
    liftLibrary.reduce((next, group) => ({ ...next, [group.category]: 'normal' as LiftSource }), {})
  );
  const [restTimerOpen, setRestTimerOpen] = useState(false);
  const [runTimerOpen, setRunTimerOpen] = useState(false);
  const [runSummary, setRunSummary] = useState<{ distance: number; timeLabel: string; paceLabel: string; cardioType: string; longestRun: boolean; fastestPace: boolean } | null>(null);
  const [liveWorkoutOpen, setLiveWorkoutOpen] = useState(false);
  const restTimer = useWallClockCountdown();
  const liveRestTimer = useWallClockCountdown();
  const liveCardioRestTimer = useWallClockCountdown();
  const liveSessionTimer = useWallClockStopwatch(liveWorkoutOpen);
  const [liveExerciseIndex, setLiveExerciseIndex] = useState(0);
  const [liveSetIndex, setLiveSetIndex] = useState(1);
  const [setBurstVisible, setSetBurstVisible] = useState(false);
  const [liveCompletedSets, setLiveCompletedSets] = useState(0);
  const [liveCelebrationOpen, setLiveCelebrationOpen] = useState(false);
  const [lastLiveCompletedSets, setLastLiveCompletedSets] = useState(0);
  const [liveLiftStack, setLiveLiftStack] = useState<LiveLiftItem[]>([]);
  const [liveQueueRestSeconds, setLiveQueueRestSeconds] = useState(90);
  const [liveCardioQueueRestSeconds, setLiveCardioQueueRestSeconds] = useState(60);
  const [liveCardioStack, setLiveCardioStack] = useState<LiveCardioItem[]>([]);
  const [liveCardioOpen, setLiveCardioOpen] = useState(false);
  const [liveCardioSegmentIndex, setLiveCardioSegmentIndex] = useState(0);
  const [liveCardioRoundIndex, setLiveCardioRoundIndex] = useState(1);
  const [liveCardioCompletedRounds, setLiveCardioCompletedRounds] = useState(0);
  const [cardioSetBurstVisible, setCardioSetBurstVisible] = useState(false);
  const [liveCardioIntervalActive, setLiveCardioIntervalActive] = useState(false);
  const [liveCardioIntervalTimesMs, setLiveCardioIntervalTimesMs] = useState<number[]>([]);
  const [liveCardioTimerTick, setLiveCardioTimerTick] = useState(0);
  const [liveCardioCelebrationOpen, setLiveCardioCelebrationOpen] = useState(false);
  const [historyDetailIndex, setHistoryDetailIndex] = useState<number | null>(null);
  const [lastLiveCardioCompletedRounds, setLastLiveCardioCompletedRounds] = useState(0);
  const [lastLiveCardioAvgIntervalMs, setLastLiveCardioAvgIntervalMs] = useState<number | null>(null);
  const [lastShareWorkout, setLastShareWorkout] = useState<Workout | null>(null);

  const workoutsForShare = useMemo(() => {
    if (!lastShareWorkout) return workouts;
    const exists = workouts.some((item) => item.date === lastShareWorkout.date && item.type === lastShareWorkout.type);
    return exists ? workouts : [...workouts, lastShareWorkout];
  }, [lastShareWorkout, workouts]);

  const sharePayload = useMemo(() => {
    if (!lastShareWorkout) return null;
    return buildWorkoutSharePayload({
      workout: lastShareWorkout,
      allWorkouts: workoutsForShare,
      unit,
      athleteName: athleteProfile.name,
    });
  }, [athleteProfile.name, lastShareWorkout, unit, workoutsForShare]);
  const liveCardioSessionStartedAtRef = useRef<number | null>(null);
  const liveCardioIntervalStartedAtRef = useRef<number | null>(null);
  const [intervalName, setIntervalName] = useState('');
  const [intervalRounds, setIntervalRounds] = useState('6');
  const [intervalWorkMinutes, setIntervalWorkMinutes] = useState('0');
  const [intervalWorkSecondsPart, setIntervalWorkSecondsPart] = useState('30');
  const [intervalDistance, setIntervalDistance] = useState('');


  useEffect(() => {
    if (!runTimerOpen || !stopwatchRunning || cardioSessionMode !== 'stopwatch') return;
    const id = setInterval(() => setStopwatchSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [runTimerOpen, stopwatchRunning, cardioSessionMode]);

  useEffect(() => {
    if (!runTimerOpen || !stopwatchRunning || cardioSessionMode !== 'countdown') return;
    const id = setInterval(() => {
      setCountdownSeconds((seconds) => {
        if (seconds <= 1) {
          setStopwatchRunning(false);
          return 0;
        }
        return seconds - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [runTimerOpen, stopwatchRunning, cardioSessionMode]);

  useEffect(() => {
    if (!liveCelebrationOpen && !liveCardioCelebrationOpen) return;
    celebrationScale.setValue(0.92);
    celebrationOpacity.setValue(0);
    Animated.parallel([
      Animated.spring(celebrationScale, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 8 }),
      Animated.timing(celebrationOpacity, { toValue: 1, duration: 220, useNativeDriver: true }),
    ]).start();
  }, [liveCelebrationOpen, liveCardioCelebrationOpen, celebrationOpacity, celebrationScale]);

  useEffect(() => {
    if (!runSummary) return;
    runRecapScale.setValue(0.92);
    runRecapOpacity.setValue(0);
    Animated.parallel([
      Animated.spring(runRecapScale, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 8 }),
      Animated.timing(runRecapOpacity, { toValue: 1, duration: 220, useNativeDriver: true }),
    ]).start();
  }, [runSummary, runRecapOpacity, runRecapScale]);


  useEffect(() => {
    if (!liveCardioOpen) return;
    const id = setInterval(() => setLiveCardioTimerTick((tick) => tick + 1), LIVE_CARDIO_TIMER_TICK_MS);
    return () => clearInterval(id);
  }, [liveCardioOpen]);

  useEffect(() => {
    Animated.sequence([
      Animated.timing(pulse, { toValue: 1.03, duration: 550, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 1, duration: 550, useNativeDriver: true }),
    ]).start();
  }, [mode, pulse]);

  useEffect(() => {
    if (mode === 'lift' && toolTab === 'recent') setToolTab('favorites');
  }, [mode, toolTab]);

  const recentHistory = useMemo(
    () => [...workouts].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [workouts],
  );
  const historyDetail = useMemo(() => {
    if (historyDetailIndex === null || historyDetailIndex < 0 || historyDetailIndex >= workouts.length) return null;
    const workout = workouts[historyDetailIndex];
    return buildWorkoutDetail(workout, historyDetailIndex, workouts, unit);
  }, [historyDetailIndex, workouts, unit]);
  const historyDetailWorkout = historyDetailIndex !== null ? workouts[historyDetailIndex] : null;
  const recentAutofill = useMemo(() => {
    const seen = new Set<string>();
    return [...workouts].reverse().filter((workout) => {
      const key = workout.type === 'run'
        ? `run-${workout.distance}-${workout.time}`
        : workout.liveSession
          ? `live-${workout.date}-${workout.liveSessionLifts?.length || 0}`
          : `lift-${workout.exercise}-${workout.sets}-${workout.reps}-${workout.weight}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 6);
  }, [workouts]);

  const recentLifts = useMemo(() => {
    const seen = new Set<string>();
    return [...workouts].reverse().filter((workout) => {
      if (workout.type !== 'lift' || workout.liveSession || !workout.exercise?.trim()) return false;
      const key = workout.exercise.trim().toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 16);
  }, [workouts]);

  const smartToolTabs = mode === 'lift' ? (['favorites', 'templates'] as const) : (['recent', 'favorites', 'templates'] as const);

  const aiRecommendation = useMemo(() => aiRecommendationPool[recommendationIndex], [recommendationIndex]);


  const overload = useMemo(() => {
    if (mode !== 'lift' || !exercise.trim() || !weight.trim()) return null;
    const previous = [...workouts].reverse().find((w) => w.type === 'lift' && (w.exercise || '').toLowerCase() === exercise.trim().toLowerCase());
    if (!previous?.weight) return { label: 'First time logging this lift', positive: true };
    const diff = Number(weight) - Number(previous.weight);
    if (diff > 0) return { label: `Progressive overload: +${diff} lb from last time`, positive: true };
    if (diff === 0) return { label: 'Matched your last logged weight', positive: true };
    return { label: `${Math.abs(diff)} lb below last time — still counts`, positive: false };
  }, [mode, exercise, weight, workouts]);

  const smartFill = useMemo(() => {
    if (mode !== 'lift' || !exercise.trim()) return null;
    return [...workouts].reverse().find((w) => w.type === 'lift' && (w.exercise || '').toLowerCase().includes(exercise.trim().toLowerCase()));
  }, [mode, exercise, workouts]);

  const coachInsight = useMemo(() => {
    const runs = workouts.filter((w) => w.type === 'run');
    const lifts = workouts.filter((w) => w.type === 'lift');
    const last = workouts[workouts.length - 1];
    const totalMiles = runs.reduce((sum, w) => sum + Number(w.distance || 0), 0);
    const topLift = lifts.reduce((best, w) => Number(w.weight || 0) > Number(best?.weight || 0) ? w : best, lifts[0]);
    return { runs: runs.length, lifts: lifts.length, totalMiles, topLift, last };
  }, [workouts]);

  const buildCoachReply = (message: string) => {
    const lower = message.toLowerCase();
    const wantsRun = lower.includes('run') || lower.includes('cardio') || lower.includes('mile') || lower.includes('5k') || lower.includes('endurance');
    const wantsStrength = lower.includes('muscle') || lower.includes('strength') || lower.includes('lift') || lower.includes('bulk') || lower.includes('push') || lower.includes('pull') || lower.includes('legs');
    const wantsPlan = lower.includes('plan') || lower.includes('week') || lower.includes('schedule') || lower.includes('routine');
    const wantsCut = lower.includes('fat') || lower.includes('cut') || lower.includes('lean') || lower.includes('weight loss');
    const wantsRecovery = lower.includes('sore') || lower.includes('recovery') || lower.includes('rest') || lower.includes('tired');
    const wantsToday = lower.includes('today') || lower.includes('next') || lower.includes('recommend');
    const avgMiles = Math.max(1, Math.round((coachInsight.totalMiles / Math.max(1, coachInsight.runs)) || 2));
    const liftName = coachInsight.topLift?.exercise || 'Bench Press';
    const nextWeight = Number(coachInsight.topLift?.weight || 95) + 5;
    const recentType = coachInsight.last?.type;
    const runBias = coachInsight.runs < coachInsight.lifts ? 'Your log is lift-heavy, so add 2 run days to bring up conditioning.' : 'Your running base is building, so keep one lift day heavy to stay balanced.';

    if (wantsRecovery) {
      return `Recovery call: do 20-30 minutes easy walking, mobility, and light core. Skip max effort today. If soreness is sharp or joint-based, rest. If it is normal muscle soreness, keep movement easy and hydrate.`;
    }
    if (wantsCut) {
      return `Lean plan: 3 cardio sessions weekly plus 2-3 lifts. Start with Easy Cardio ${avgMiles} mi, Tempo Cardio ${avgMiles + 1} mi, and intervals 8x30 sec fast/90 sec easy. Keep lifting full-body so you maintain muscle while cutting.`;
    }
    if (wantsPlan && wantsRun && !wantsStrength) {
      return `4-week cardio plan: Week 1: 3 cardio sessions totaling ${avgMiles * 3} mi. Week 2: add 10% mileage. Week 3: one tempo day, one easy day, one long cardio session. Week 4: deload 15%. Your highest priority is consistent miles, not speed.`;
    }
    if (wantsPlan && wantsStrength && !wantsRun) {
      return `4-day strength plan: Mon Push, Tue Pull, Thu Legs, Sat Upper/Arms. Main overload target: ${liftName} at ${nextWeight} lb if your last session felt clean. Use 3-4 sets, 6-10 reps, and rest 90-120 seconds.`;
    }
    if (wantsPlan) {
      return `Balanced weekly plan based on your log: Mon Push, Tue Easy Cardio ${avgMiles} mi, Wed Pull, Thu Mobility/Core, Fri Legs, Sat Tempo Cardio ${avgMiles + 1} mi, Sun Rest. Weekly goal: ${weeklyGoal} days. ${runBias}`;
    }
    if (wantsRun) {
      return `Cardio recommendation: Easy ${avgMiles} mi today if you trained hard recently. If fresh, do ${avgMiles + 1} mi with the middle mile faster. Long-term: cardio should carry your leaderboard score, so keep mileage consistent.`;
    }
    if (wantsStrength) {
      return `Strength recommendation: ${liftName} should be your next overload target. Try ${nextWeight} lb for the same reps only if form is solid. If not, match last weight and add 1-2 reps.`;
    }
    if (wantsToday || !lower.trim()) {
      return recentType === 'run'
        ? `Today I’d go lift: ${aiRecommendation.title}. Since your last session was cardio, balance it with strength and keep the rest timer at 90 seconds.`
        : `Today I’d do cardio: ${aiRecommendation.title}. Since your last session was lifting, this helps recovery and boosts leaderboard points.`;
    }
    return `Here’s my coaching read: you have ${coachInsight.lifts} lifts, ${coachInsight.runs} runs, and ${coachInsight.totalMiles.toFixed(1)} miles logged. Best next move is ${aiRecommendation.title}: ${aiRecommendation.subtitle}. For a deeper coach that writes fully personalized plans from live data, connect this app to an API backend later.`;
  };

  const sendCoachMessage = async () => {
    const clean = coachInput.trim();
    if (!clean || coachLoading) return;
    tapHaptic();
    setCoachInput('');
    setCoachLoading(true);
    setCoachMessages((prev) => [...prev, { role: 'user' as const, text: clean }, { role: 'coach' as const, text: 'Coach is building your plan...' }].slice(-6));

    const historySummary = workouts.slice(-8).map((workout, index) => {
      if (workout.type === 'run') return `${index + 1}. Cardio: ${workout.distance || 0} ${unit}, ${workout.time || 0} min`;
      return `${index + 1}. Lift: ${workout.exercise || 'Lift'}, ${workout.sets || 0}x${workout.reps || 0}${workout.weight ? ` @ ${workout.weight} lb` : ''}`;
    }).join('\n') || 'No workouts logged yet.';

    const prompt = `You are CoogFit AI Coach, a direct but supportive college fitness coach.

User question: ${clean}

Recent workout history:
${historySummary}

Current app context:
- Weekly goal: ${weeklyGoal} days
- Cardio sessions logged: ${coachInsight.runs}
- Lifts logged: ${coachInsight.lifts}
- Total miles: ${coachInsight.totalMiles.toFixed(1)}
- Best lift: ${coachInsight.topLift?.exercise || 'none'} ${coachInsight.topLift?.weight || ''}

Give a practical, specific answer. If the user asks for a plan, include days, exercises/cardio sessions, sets/reps, rest, and progression. Keep it concise enough for a mobile app.`;

    try {
      const aiText = await generateAIPlan({ prompt });
      setCoachMessages((prev) => prev.map((msg, index) => index === prev.length - 1 ? { role: 'coach' as const, text: plainCoachText(String(aiText)) } : msg).slice(-6));
    } catch (error) {
      console.log('AI coach error:', error);
      const fallback = buildCoachReply(clean);
      const note = error instanceof SignInRequiredError
        ? 'Sign in from the Settings tab to get answers from the cloud AI Coach. This one came from the built-in coach.'
        : 'Cloud AI note: I could not reach the AWS AI endpoint, so this response used the local coach fallback.';
      setCoachMessages((prev) => prev.map((msg, index) => index === prev.length - 1 ? { role: 'coach' as const, text: `${fallback}

${note}` } : msg).slice(-6));
    } finally {
      setCoachLoading(false);
    }
  };


  const getCardioElapsedSeconds = () =>
    cardioSessionMode === 'countdown'
      ? Math.max(0, countdownInitial - countdownSeconds)
      : stopwatchSeconds;

  const resetCardioClock = () => {
    setStopwatchRunning(false);
    setStopwatchSeconds(0);
    setCountdownSeconds(0);
    setCountdownInitial(0);
    setCardioSessionMode('stopwatch');
  };

  const cardioHudSeconds = cardioSessionMode === 'countdown' ? countdownSeconds : stopwatchSeconds;
  const timerPickerTotal = timerPickerMinutes * 60 + timerPickerSeconds;

  const setCardioWheelDragState = (dragging: boolean) => {
    cardioWheelDragDepthRef.current = Math.max(0, cardioWheelDragDepthRef.current + (dragging ? 1 : -1));
    setCardioWheelDragging(cardioWheelDragDepthRef.current > 0);
  };

  const currentDraft: Workout = mode === 'lift'
    ? { type: 'lift', date: new Date().toISOString(), exercise, sets, reps, weight }
    : { type: 'run', date: new Date().toISOString(), distance, time, durationSeconds: getCardioElapsedSeconds(), cardioType };

  const clearForm = () => { setExercise(''); setSets(''); setReps(''); setWeight(''); setDistance(''); setTime(''); setEditingIndex(null); };
  const fillFromWorkout = (workout: Workout) => {
    tapHaptic();
    setMode(workout.type);
    setDistance(workout.distance || '');
    setTime(workout.time || '');
    setCardioType(((workout.cardioType === 'Incline' ? 'Stairmaster' : workout.cardioType) as CardioType) || 'Short Distance');
    if (workout.liveSessionLifts?.length) {
      const first = workout.liveSessionLifts[0];
      setExercise(first.exercise);
      setSets(first.sets);
      setReps(first.reps);
      setWeight(first.weight || '');
      setLiveLiftStack(
        workout.liveSessionLifts.map((lift, index) => ({
          id: `${workout.date}-lift-${index}`,
          name: lift.exercise,
          sets: Number(lift.sets || 0),
          reps: Number(lift.reps || 0),
          weight: lift.weight || '',
          restSeconds: 90,
        })),
      );
      setLiftSectionTab('live');
      return;
    }
    if (workout.type === 'run') {
      setCardioSectionTab('log');
    }
    setLiftSectionTab('log');
    setExercise(workout.exercise || '');
    setSets(workout.sets || '');
    setReps(workout.reps || '');
    setWeight(workout.weight || '');
  };
  const applySuggestion = () => { fillFromWorkout({ type: aiRecommendation.type, date: new Date().toISOString(), exercise: aiRecommendation.exercise, sets: aiRecommendation.sets, reps: aiRecommendation.reps, weight: aiRecommendation.weight, distance: aiRecommendation.distance, time: aiRecommendation.time, cardioType: aiRecommendation.type === 'run' ? 'Short Distance' : undefined }); };

  const stepNumber = (value: string, setter: (next: string) => void, delta: number, min = 0) => {
    tapHaptic();
    const current = Number(value || 0);
    const next = Math.max(min, (Number.isFinite(current) ? current : 0) + delta);
    setter(String(next));
  };

  const chooseLift = (name: string) => {
    tapHaptic();
    setExercise(name);
    if (!sets) setSets('3');
    if (!reps) setReps('10');
  };

  const applyRecentLift = (workout: Workout) => {
    tapHaptic();
    setExercise(workout.exercise || '');
    setSets(workout.sets || '3');
    setReps(workout.reps || '10');
    setWeight(workout.weight || '');
  };

  const clearLiftSelection = () => {
    tapHaptic();
    setExercise('');
  };

  const clearRecentLiftSelection = () => {
    tapHaptic();
    setExercise('');
    setSets('');
    setReps('');
    setWeight('');
  };

  const startRestTimer = (seconds: number) => {
    tapHaptic();
    restTimer.start(seconds);
    setRestTimerOpen(true);
  };

  const restProgress = restTimer.totalSeconds > 0
    ? Math.max(0, Math.min(1, restTimer.remainingSeconds / restTimer.totalSeconds))
    : 0;

  const formatDurationInput = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return secs > 0 ? `${mins}:${secs.toString().padStart(2, '0')}` : String(mins);
  };

  const durationToMinutes = (value: string) => {
    if (value.includes(':')) {
      const [mins, secs] = value.split(':').map((part) => Number(part));
      return (Number.isFinite(mins) ? mins : 0) + ((Number.isFinite(secs) ? secs : 0) / 60);
    }
    const direct = Number(value);
    return Number.isFinite(direct) ? direct : 0;
  };

  const paceLabel = (pace: number) => pace > 0 ? `${Math.floor(pace)}:${Math.round((pace % 1) * 60).toString().padStart(2, '0')}` : '—';

  const useStopwatchTime = () => {
    tapHaptic();
    setTime(formatDurationInput(getCardioElapsedSeconds()));
    setRunTimerOpen(false);
  };

  const finishRun = () => {
    if (mode !== 'run') {
      setMode('run');
      return;
    }
    const elapsedSeconds = getCardioElapsedSeconds();
    const nextTime = formatDurationInput(elapsedSeconds);
    const cleanDistance = (distance || '').trim();
    const nextWorkout: Workout = {
      type: 'run',
      date: editingIndex === null ? new Date().toISOString() : workouts[editingIndex].date,
      distance: cleanDistance.length ? cleanDistance : '0',
      time: nextTime,
      durationSeconds: elapsedSeconds,
      cardioType,
    };
    editingIndex === null ? addWorkout(nextWorkout) : editWorkout(editingIndex, nextWorkout);
    setLastShareWorkout(nextWorkout);
    setRunSummary(buildRunSummary(nextWorkout));
    impactHaptic();
    clearForm();
    resetCardioClock();
    setRunTimerOpen(false);
  };

  const pauseCardioHud = () => {
    setStopwatchRunning(false);
    setRunTimerOpen(false);
  };

  const cancelCardioTimer = () => {
    warningHaptic();
    resetCardioClock();
    setRunTimerOpen(false);
  };

  const switchCardioClockTab = (tab: CardioClockTab) => {
    tapHaptic();
    cardioWheelDragDepthRef.current = 0;
    setCardioWheelDragging(false);
    setCardioClockTab(tab);
  };

  const switchCardioSectionTab = (tab: 'log' | 'live') => {
    tapHaptic();
    cardioWheelDragDepthRef.current = 0;
    setCardioWheelDragging(false);
    if (tab === 'log' && cardioType === 'HIIT') {
      setCardioType('Short Distance');
    }
    setCardioSectionTab(tab);
  };

  const switchLiftSectionTab = (tab: 'log' | 'live') => {
    tapHaptic();
    setLiftSectionTab(tab);
  };

  const openCardioTimer = () => {
    tapHaptic();
    if (cardioClockTab === 'timer') {
      if (cardioSessionMode === 'countdown' && countdownSeconds > 0) {
        setStopwatchRunning(true);
        setRunTimerOpen(true);
        return;
      }
      if (timerPickerTotal <= 0) {
        Alert.alert('Set timer', 'Pick a duration greater than zero.');
        return;
      }
      setCardioSessionMode('countdown');
      setCountdownInitial(timerPickerTotal);
      setCountdownSeconds(timerPickerTotal);
      setStopwatchRunning(true);
      setRunTimerOpen(true);
      return;
    }
    setCardioSessionMode('stopwatch');
    if (!stopwatchRunning) setStopwatchRunning(true);
    setRunTimerOpen(true);
  };

  const resetCardioHud = () => {
    setStopwatchRunning(false);
    if (cardioSessionMode === 'countdown') {
      setCountdownSeconds(countdownInitial);
      return;
    }
    setStopwatchSeconds(0);
  };

  const buildRunSummary = (run: Workout) => {
    const runDistance = Number(run.distance || 0);
    const runMinutes = durationToMinutes(run.time || '0');
    const pace = runDistance > 0 ? runMinutes / runDistance : 0;
    const previousRuns = workouts.filter((w) => w.type === 'run');
    const previousLongest = previousRuns.reduce((max, w) => Math.max(max, Number(w.distance || 0)), 0);
    const previousFastest = previousRuns.reduce((best, w) => {
      const d = Number(w.distance || 0);
      const t = durationToMinutes(w.time || '0');
      if (!d || !t) return best;
      const next = t / d;
      return best === 0 ? next : Math.min(best, next);
    }, 0);
    return {
      distance: runDistance,
      timeLabel: run.time || formatDurationInput(Math.round(runMinutes * 60)),
      paceLabel: paceLabel(pace),
      cardioType: run.cardioType || cardioType,
      longestRun: runDistance > previousLongest,
      fastestPace: pace > 0 && (previousFastest === 0 || pace < previousFastest),
    };
  };

  const saveWorkout = () => {
    let nextWorkout: Workout;
    if (mode === 'lift') {
      if (!exercise.trim()) { Alert.alert('Missing exercise', 'Add the lift you completed.'); return; }
      nextWorkout = { type: 'lift', date: editingIndex === null ? new Date().toISOString() : workouts[editingIndex].date, exercise: exercise.trim(), sets, reps, weight };
    } else {
      nextWorkout = { type: 'run', date: editingIndex === null ? new Date().toISOString() : workouts[editingIndex].date, distance, time, durationSeconds: getCardioElapsedSeconds(), cardioType };
    }
    editingIndex === null ? addWorkout(nextWorkout) : editWorkout(editingIndex, nextWorkout);
    if (mode === 'run') {
      setLastShareWorkout(nextWorkout);
      setRunSummary(buildRunSummary(nextWorkout));
    } else {
      setLastShareWorkout(nextWorkout);
    }
    impactHaptic(); clearForm(); resetCardioClock(); setRunTimerOpen(false);
  };

  const saveToSchedule = () => {
    const title = mode === 'run' ? cardioType : exercise.trim() || 'Lift Session';
    if (mode === 'lift' && !exercise.trim()) { Alert.alert('Add exercise first', 'Type or autofill a lift before scheduling it.'); return; }
    if (mode === 'run' && (!distance.trim() || !time.trim())) { Alert.alert('Add cardio details first', 'Add distance and time before scheduling it.'); return; }
    const next: ScheduledWorkout = { id: `${Date.now()}`, day: selectedDay, title, type: mode, exercise, sets, reps, weight, distance, time, cardioType: mode === 'run' ? cardioType : undefined };
    addScheduledWorkout(next); impactHaptic();
  };
  const startEdit = (workout: Workout) => { const index = workouts.indexOf(workout); setEditingIndex(index); fillFromWorkout(workout); };
  const confirmDelete = (workout: Workout) => {
    const index = workouts.indexOf(workout); warningHaptic();
    Alert.alert('Delete workout?', 'This removes the saved session from your history.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { animateListRemove(); deleteWorkout(index); } }]);
  };


  const addCurrentLiftToLiveStack = () => {
    if (mode !== 'lift') { setMode('lift'); return; }
    const cleanExercise = exercise.trim();
    if (!cleanExercise) { Alert.alert('Choose a lift', 'Pick from the lift library or type an exercise before adding it to your live session.'); return; }
    const nextSets = Math.max(1, Number(sets || 3) || 3);
    const nextReps = Math.max(1, Number(reps || 10) || 10);
    const nextItem: LiveLiftItem = {
      id: `${Date.now()}-${cleanExercise}`,
      name: cleanExercise,
      sets: nextSets,
      reps: nextReps,
      weight: weight.trim(),
      restSeconds: liveQueueRestSeconds,
    };
    animateListInsert();
    setLiveLiftStack((prev) => [...prev, nextItem]);
    impactHaptic();
  };

  const removeLiveStackItem = (id: string) => {
    tapHaptic();
    animateListRemove();
    setLiveLiftStack((prev) => prev.filter((item) => item.id !== id));
  };

  const beginLiveLiftRest = (seconds: number) => {
    liveRestTimer.start(seconds);
  };

  const beginLiveCardioRest = (seconds: number) => {
    liveCardioRestTimer.start(seconds);
  };

  const liveWorkoutPlan = useMemo(() => {
    return liveLiftStack.map((item) => ({
      name: item.name,
      sets: item.sets,
      reps: item.reps,
      weight: item.weight,
      restSeconds: item.restSeconds,
    }));
  }, [liveLiftStack]);

  const liveTotalSets = liveWorkoutPlan.reduce((sum, item) => sum + item.sets, 0);
  const liveCurrentExercise = liveWorkoutPlan[liveExerciseIndex] || liveWorkoutPlan[0];
  const liveProgress = Math.min(100, Math.round((liveCompletedSets / Math.max(1, liveTotalSets)) * 100));

  function startLiveWorkout() {
    tapHaptic();
    setMode('lift');
    if (liveLiftStack.length === 0) {
      Alert.alert('Build your live session', 'Add at least one lift to the live stack first.');
      return;
    }
    setLiveExerciseIndex(0);
    setLiveSetIndex(1);
    setLiveCompletedSets(0);
    liveRestTimer.stop();
    setLiveWorkoutOpen(true);
  }

  function completeLiveSet() {
    impactHaptic();
    const current = liveWorkoutPlan[liveExerciseIndex];
    if (!current) return;
    setSetBurstVisible(true);
    const nextCompleted = liveCompletedSets + 1;
    setLiveCompletedSets(nextCompleted);

    if (liveSetIndex < current.sets) {
      setLiveSetIndex((value) => value + 1);
      beginLiveLiftRest(current.restSeconds || 90);
      return;
    }

    if (liveExerciseIndex < liveWorkoutPlan.length - 1) {
      setLiveExerciseIndex((value) => value + 1);
      setLiveSetIndex(1);
      beginLiveLiftRest(current.restSeconds || 90);
      return;
    }

    const now = new Date().toISOString();
    const sessionLifts = liveWorkoutPlan.map((item) => ({
      exercise: item.name,
      sets: String(item.sets),
      reps: String(item.reps),
      weight: item.weight || weight,
    }));
    const totalSets = liveWorkoutPlan.reduce((sum, item) => sum + item.sets, 0);
    const savedWorkout: Workout = {
      type: 'lift',
      date: now,
      liveSession: true,
      liveSessionLifts: sessionLifts,
      sessionDurationSeconds: liveSessionTimer.elapsedSeconds,
      exercise: `Live Session · ${liveWorkoutPlan.length} lifts`,
      sets: String(totalSets),
      reps: String(liveWorkoutPlan[0]?.reps ?? ''),
      weight: liveWorkoutPlan[0]?.weight || weight,
    };
    addWorkout(savedWorkout);
    setLastShareWorkout(savedWorkout);
    setLastLiveCompletedSets(nextCompleted);
    setLiveWorkoutOpen(false);
    setLiveLiftStack([]);
    setLiveCelebrationOpen(true);
  }

  function applyLiveLiftRest(seconds: number) {
    impactHaptic();
    if (liveRestTimer.isRunning) liveRestTimer.setRemaining(seconds);
    const exerciseName = liveCurrentExercise?.name;
    if (!exerciseName) return;
    setLiveLiftStack((prev) =>
      prev.map((item) => (item.name === exerciseName ? { ...item, restSeconds: seconds } : item)),
    );
  }

  function applyLiveCardioRest(seconds: number) {
    impactHaptic();
    if (liveCardioRestTimer.isRunning) liveCardioRestTimer.setRemaining(seconds);
    const segmentName = liveCardioCurrentSegment?.name;
    if (!segmentName) return;
    setLiveCardioStack((prev) =>
      prev.map((item) => (item.name === segmentName ? { ...item, restSeconds: seconds } : item)),
    );
  }

  function cancelLiveWorkout() {
    warningHaptic();
    Alert.alert('End live workout?', 'This closes the live session without saving unfinished sets.', [
      { text: 'Keep training', style: 'cancel' },
      { text: 'End session', style: 'destructive', onPress: () => { liveRestTimer.stop(); setLiveWorkoutOpen(false); } },
    ]);
  }

  const addLiveCardioPreset = (preset: LiveCardioPreset) => {
    tapHaptic();
    const next: LiveCardioItem = { id: `${Date.now()}-${preset.title}`, ...preset.item };
    setLiveCardioStack((prev) => [...prev, next]);
    setIntervalName(preset.item.name);
    setIntervalRounds(String(preset.item.rounds));
    const workParts = splitWorkDurationSeconds(preset.item.workSeconds);
    setIntervalWorkMinutes(String(workParts.minutes));
    setIntervalWorkSecondsPart(String(workParts.seconds));
    setLiveCardioQueueRestSeconds(preset.item.restSeconds);
    setIntervalDistance(preset.item.distance);
  };

  const intervalWorkTotalSeconds = useMemo(
    () => parseWorkDurationSeconds(intervalWorkMinutes, intervalWorkSecondsPart),
    [intervalWorkMinutes, intervalWorkSecondsPart],
  );

  const addCurrentIntervalToLiveStack = () => {
    if (mode !== 'run') {
      setMode('run');
      return;
    }
    const cleanName = intervalName.trim() || `${cardioType} Interval`;
    const rounds = Math.max(1, Number(intervalRounds || 1) || 1);
    const workSeconds = intervalWorkTotalSeconds;
    const restSeconds = liveCardioQueueRestSeconds;
    const next: LiveCardioItem = {
      id: `${Date.now()}-${cleanName}`,
      name: cleanName,
      rounds,
      workSeconds,
      restSeconds,
      distance: intervalDistance.trim(),
    };
    animateListInsert();
    setLiveCardioStack((prev) => [...prev, next]);
    impactHaptic();
  };

  const removeLiveCardioStackItem = (id: string) => {
    tapHaptic();
    animateListRemove();
    setLiveCardioStack((prev) => prev.filter((item) => item.id !== id));
  };

  const liveCardioPresetsForType = useMemo(() => liveCardioPresetsByType[cardioType] ?? [], [cardioType]);

  const liveCardioPlan = useMemo(() => liveCardioStack, [liveCardioStack]);
  const liveCardioTotalRounds = liveCardioPlan.reduce((sum, item) => sum + item.rounds, 0);
  const liveCardioCurrentSegment = liveCardioPlan[liveCardioSegmentIndex] || liveCardioPlan[0];
  const liveCardioProgress = Math.min(100, Math.round((liveCardioCompletedRounds / Math.max(1, liveCardioTotalRounds)) * 100));
  const liveCardioWorkTarget = liveCardioCurrentSegment?.workSeconds ?? 0;
  const liveCardioIntervalIsCountdown = liveCardioCurrentSegment
    ? cardioIntervalUsesCountdown(liveCardioCurrentSegment)
    : false;
  const builderIntervalCountdown = cardioIntervalUsesCountdown({
    workSeconds: intervalWorkTotalSeconds,
    distance: intervalDistance,
  });
  const liveCardioSessionDisplayMs = liveCardioSessionStartedAtRef.current
    ? Date.now() - liveCardioSessionStartedAtRef.current
    : 0;
  const liveCardioIntervalDisplayMs = (() => {
    if (!liveCardioIntervalStartedAtRef.current) return 0;
    const elapsed = Date.now() - liveCardioIntervalStartedAtRef.current;
    if (liveCardioIntervalIsCountdown && liveCardioWorkTarget > 0) {
      return Math.max(0, liveCardioWorkTarget * 1000 - elapsed);
    }
    return elapsed;
  })();
  void liveCardioTimerTick;

  function startLiveCardioSession() {
    tapHaptic();
    setMode('run');
    if (liveCardioStack.length === 0) {
      Alert.alert('Build your cardio session', 'Add at least one interval block to the live stack first.');
      return;
    }
    setLiveCardioSegmentIndex(0);
    setLiveCardioRoundIndex(1);
    setLiveCardioCompletedRounds(0);
    liveCardioRestTimer.stop();
    liveCardioSessionStartedAtRef.current = Date.now();
    liveCardioIntervalStartedAtRef.current = null;
    setLiveCardioIntervalTimesMs([]);
    setLastLiveCardioAvgIntervalMs(null);
    setLiveCardioIntervalActive(false);
    setLiveCardioOpen(true);
  }

  function startLiveCardioSet() {
    tapHaptic();
    const current = liveCardioPlan[liveCardioSegmentIndex];
    if (!current || liveCardioRestTimer.isRunning) return;
    liveCardioIntervalStartedAtRef.current = Date.now();
    setLiveCardioIntervalActive(true);
  }

  function completeLiveCardioRound() {
    if (liveCardioRestTimer.isRunning || !liveCardioIntervalActive) return;
    impactHaptic();
    const current = liveCardioPlan[liveCardioSegmentIndex];
    if (!current) return;
    const elapsedMs = liveCardioIntervalStartedAtRef.current
      ? Date.now() - liveCardioIntervalStartedAtRef.current
      : 0;
    const nextIntervalTimesMs = [...liveCardioIntervalTimesMs, elapsedMs];
    setLiveCardioIntervalTimesMs(nextIntervalTimesMs);
    liveCardioIntervalStartedAtRef.current = null;
    setLiveCardioIntervalActive(false);
    const nextCompleted = liveCardioCompletedRounds + 1;
    setLiveCardioCompletedRounds(nextCompleted);

    setCardioSetBurstVisible(true);

    if (liveCardioRoundIndex < current.rounds) {
      setLiveCardioRoundIndex((value) => value + 1);
      beginLiveCardioRest(current.restSeconds || 60);
      return;
    }

    if (liveCardioSegmentIndex < liveCardioPlan.length - 1) {
      setLiveCardioSegmentIndex((value) => value + 1);
      setLiveCardioRoundIndex(1);
      beginLiveCardioRest(current.restSeconds || 60);
      return;
    }

    const now = new Date().toISOString();
    const totalDistance = liveCardioPlan.reduce((sum, item) => sum + Number(item.distance || 0) * item.rounds, 0);
    const totalWorkSeconds = liveCardioPlan.reduce((sum, item) => sum + item.workSeconds * item.rounds, 0);
    const totalRestSeconds = liveCardioPlan.reduce((sum, item) => sum + item.restSeconds * Math.max(0, item.rounds - 1), 0);
    const sessionMs = liveCardioSessionStartedAtRef.current
      ? Date.now() - liveCardioSessionStartedAtRef.current
      : 0;
    const durationSeconds = Math.max(Math.ceil(sessionMs / 1000), totalWorkSeconds + totalRestSeconds);
    const avgIntervalMs = nextIntervalTimesMs.length > 0
      ? Math.round(nextIntervalTimesMs.reduce((sum, value) => sum + value, 0) / nextIntervalTimesMs.length)
      : null;
    const savedWorkout: Workout = {
      type: 'run',
      date: now,
      cardioType,
      distance: totalDistance > 0 ? String(Number(totalDistance.toFixed(2))) : distance || '0',
      time: formatDurationInput(durationSeconds),
      durationSeconds,
      liveCardio: true,
      intervalTimesMs: nextIntervalTimesMs,
      avgIntervalMs: avgIntervalMs ?? undefined,
      sessionDurationSeconds: Math.ceil(sessionMs / 1000),
      liveCardioSegments: liveCardioPlan.map((item) => ({
        name: item.name,
        rounds: item.rounds,
        workSeconds: item.workSeconds,
        restSeconds: item.restSeconds,
        distance: item.distance,
      })),
    };
    addWorkout(savedWorkout);
    setLastShareWorkout(savedWorkout);
    setLastLiveCardioCompletedRounds(nextCompleted);
    setLastLiveCardioAvgIntervalMs(avgIntervalMs);
    setLiveCardioOpen(false);
    liveCardioSessionStartedAtRef.current = null;
    liveCardioIntervalStartedAtRef.current = null;
    setLiveCardioIntervalActive(false);
    setLiveCardioStack([]);
    setLiveCardioCelebrationOpen(true);
  }

  function cancelLiveCardioSession() {
    warningHaptic();
    Alert.alert('End live cardio?', 'This closes the session without saving unfinished intervals.', [
      { text: 'Keep training', style: 'cancel' },
      {
        text: 'End session',
        style: 'destructive',
        onPress: () => {
          setLiveCardioOpen(false);
          liveCardioRestTimer.stop();
          liveCardioSessionStartedAtRef.current = null;
          liveCardioIntervalStartedAtRef.current = null;
          setLiveCardioIntervalTimesMs([]);
          setLastLiveCardioAvgIntervalMs(null);
          setLiveCardioIntervalActive(false);
        },
      },
    ]);
  }

  return (
    <>
    {ShareCapture}
    <View style={styles.screen}>
    <Atmosphere variant={theme.mode === 'dark' ? 'dark' : 'light'} />
    <ScrollView
      ref={scrollRef}
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingTop: screenPadding.top, paddingBottom: screenPadding.bottom }]}
      showsVerticalScrollIndicator={false}
      scrollEnabled={!cardioWheelDragging}
      nestedScrollEnabled
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.label}>LOG SESSION</Text>
      <Text style={styles.title}>{editingIndex === null ? 'New workout' : 'Edit workout'}</Text>

      <View style={styles.modeSelector}>
        <TouchableOpacity style={[styles.modeButton, mode === 'lift' && styles.activeMode]} onPress={() => { tapHaptic(); setMode('lift'); }}><AppIcon name="dumbbell" size={20} color={mode === 'lift' ? 'white' : theme.muted} weight="semibold" /><Text style={[styles.modeText, mode === 'lift' && styles.activeModeText]}>Lift</Text></TouchableOpacity>
        <TouchableOpacity style={[styles.modeButton, mode === 'run' && styles.activeMode]} onPress={() => { tapHaptic(); setMode('run'); }}><AppIcon name="cardio" size={22} color={mode === 'run' ? 'white' : theme.muted} weight="semibold" /><Text style={[styles.modeText, mode === 'run' && styles.activeModeText]}>Cardio</Text></TouchableOpacity>
      </View>


      {mode === 'lift' ? (
        <View style={styles.liftModeRow}>
          <StaggeredFadeIn index={0} resetKey={`lift-${liftSectionTab}`} style={styles.liftModeTile}>
          <TouchableOpacity
            activeOpacity={0.9}
            style={[styles.liftModeBlock, styles.liftModeBlockLog, liftSectionTab === 'log' && styles.liftModeBlockActive]}
            onPress={() => switchLiftSectionTab('log')}
          >
            <View style={[styles.liftModeBlockIcon, styles.liftModeBlockIconLog]}>
              <AppIcon name="notebook" size={24} color={theme.red} weight="semibold" />
            </View>
            <Text style={styles.liftModeBlockKicker}>LOG MODE</Text>
            <Text style={styles.liftModeBlockTitle}>Log A Lift.</Text>
            <Text style={styles.liftModeBlockSub}>
              {liftSectionTab === 'log' && exercise.trim()
                ? `${exercise.trim()} · ${sets || 0}x${reps || 0}${weight ? ` @ ${weight} lb` : ''}`
                : 'Library, sets, reps, and save straight to history.'}
            </Text>
          </TouchableOpacity>
          </StaggeredFadeIn>

          <StaggeredFadeIn index={1} resetKey={`lift-${liftSectionTab}`} style={styles.liftModeTile}>
          <TouchableOpacity
            activeOpacity={0.9}
            style={[styles.liftModeBlock, styles.liftModeBlockLive, liftSectionTab === 'live' && styles.liftModeBlockActive]}
            onPress={() => switchLiftSectionTab('live')}
          >
            <View style={[styles.liftModeBlockIcon, styles.liftModeBlockIconLive]}>
              <AppIcon name="flash" size={24} color="white" weight="semibold" />
            </View>
            <Text style={[styles.liftModeBlockKicker, styles.liftModeBlockKickerLive]}>LIVE WORKOUT</Text>
            <Text style={styles.liftModeBlockTitle}>Train Set By Set.</Text>
            <Text style={styles.liftModeBlockSub}>
              {liveWorkoutOpen
                ? 'Session in progress — finish in the guided view.'
                : liveLiftStack.length > 0
                  ? `${liveLiftStack.length} lifts stacked · tap to build or start.`
                  : 'Stack lifts, run guided rounds, and rest timers.'}
            </Text>
          </TouchableOpacity>
          </StaggeredFadeIn>
        </View>
      ) : (
        <View style={styles.liftModeRow}>
          <StaggeredFadeIn index={0} resetKey={`cardio-${cardioSectionTab}`} style={styles.liftModeTile}>
          <TouchableOpacity
            activeOpacity={0.9}
            style={[styles.liftModeBlock, styles.cardioModeBlockLog, cardioSectionTab === 'log' && styles.liftModeBlockActive]}
            onPress={() => switchCardioSectionTab('log')}
          >
            <View style={[styles.liftModeBlockIcon, styles.cardioModeBlockIconLog]}>
              <AppIcon name="distance" size={24} color={theme.cougarBlue} weight="semibold" />
            </View>
            <Text style={styles.liftModeBlockKicker}>LOG MODE</Text>
            <Text style={styles.liftModeBlockTitle}>Log Cardio.</Text>
            <Text style={styles.liftModeBlockSub}>
              {cardioSectionTab === 'log' && (distance.trim() || time.trim() || getCardioElapsedSeconds() > 0)
                ? `${cardioType}${distance.trim() ? ` · ${distance} ${unit}` : ''}${time.trim() ? ` · ${time}` : ''}${getCardioElapsedSeconds() > 0 ? ` · ${formatStopwatch(getCardioElapsedSeconds())}` : ''}`
                : 'Distance, time, cardio clock, and save to history.'}
            </Text>
          </TouchableOpacity>
          </StaggeredFadeIn>

          <StaggeredFadeIn index={1} resetKey={`cardio-${cardioSectionTab}`} style={styles.liftModeTile}>
          <TouchableOpacity
            activeOpacity={0.9}
            style={[styles.liftModeBlock, styles.cardioModeBlockLive, cardioSectionTab === 'live' && styles.cardioModeBlockActive]}
            onPress={() => switchCardioSectionTab('live')}
          >
            <View style={[styles.liftModeBlockIcon, styles.cardioModeBlockIconLive]}>
              <AppIcon name="cardio" size={24} color="white" weight="semibold" />
            </View>
            <Text style={[styles.liftModeBlockKicker, styles.cardioModeBlockKickerLive]}>LIVE CARDIO</Text>
            <Text style={styles.liftModeBlockTitle}>Intervals & Rounds.</Text>
            <Text style={styles.liftModeBlockSub}>
              {liveCardioOpen
                ? 'Session in progress — finish in the guided view.'
                : liveCardioStack.length > 0
                  ? `${liveCardioStack.length} blocks · ${liveCardioTotalRounds} rounds ready.`
                  : 'Stack intervals, run guided rounds, and rest timers.'}
            </Text>
          </TouchableOpacity>
          </StaggeredFadeIn>
        </View>
      )}

      <StaggeredFadeIn index={2} resetKey={`${mode}-${liftSectionTab}-${cardioSectionTab}`}>
      <View style={styles.formCard}>
        <Text style={styles.cardTitle}>{mode === 'lift' ? 'LIFT DETAILS' : 'CARDIO DETAILS'}</Text>
        {mode === 'lift' ? (
          liftSectionTab === 'log' ? (
          <>
          <LiftLibraryPicker
            styles={styles}
            theme={theme}
            liftLibraryTab={liftLibraryTab}
            onLiftLibraryTabChange={setLiftLibraryTab}
            liftLibrary={liftLibrary}
            liftSourceByCategory={liftSourceByCategory}
            onLiftSourceChange={(category, source) => setLiftSourceByCategory((prev) => ({ ...prev, [category]: source }))}
            exercise={exercise}
            onChooseLift={chooseLift}
            onClearLiftSelection={clearLiftSelection}
            recentLifts={recentLifts}
            onApplyRecentLift={applyRecentLift}
            onClearRecentLiftSelection={clearRecentLiftSelection}
          />

          <TextInput style={styles.input} placeholder="Exercise name" placeholderTextColor={theme.muted} value={exercise} onChangeText={setExercise} />
          {smartFill && <TouchableOpacity style={styles.smartFill} onPress={() => { tapHaptic(); setSets(smartFill.sets || ''); setReps(smartFill.reps || ''); setWeight(smartFill.weight || ''); }}><Ionicons name="flash" size={16} color={theme.red} /><Text style={styles.smartFillText}>Smart fill from last {smartFill.exercise}: {workoutSub(smartFill)}</Text></TouchableOpacity>}
          <View style={styles.stepperRow}>
            <NumberStepper label="Sets" value={sets || '0'} onMinus={() => stepNumber(sets, setSets, -1, 0)} onPlus={() => stepNumber(sets, setSets, 1, 0)} styles={styles} theme={theme} />
            <NumberStepper label="Reps" value={reps || '0'} onMinus={() => stepNumber(reps, setReps, -1, 0)} onPlus={() => stepNumber(reps, setReps, 1, 0)} styles={styles} theme={theme} />
          </View>
          <TextInput style={styles.input} placeholder="Weight (optional)" placeholderTextColor={theme.muted} keyboardType="numeric" value={weight} onChangeText={setWeight} />
          {overload && <View style={[styles.overloadBox, !overload.positive && styles.overloadSoft]}><Ionicons name={overload.positive ? 'trending-up' : 'information-circle'} size={18} color={theme.red} /><Text style={styles.overloadText}>{overload.label}</Text></View>}

          <View style={styles.cardioSaveStack}>
            <PressableScale style={styles.runSaveButtonWide} glowColor={theme.red} onPress={saveWorkout}>
              <View style={styles.runSaveButtonInner}>
                <Text style={styles.saveButtonText}>{editingIndex === null ? 'SAVE LIFT' : 'UPDATE LIFT'}</Text>
              </View>
            </PressableScale>
            <TouchableOpacity
              style={styles.runIconAction}
              onPress={() => {
                toggleFavoriteWorkout(currentDraft);
                tapHaptic();
              }}
            >
              <Ionicons name={isFavoriteWorkout(currentDraft) ? 'star' : 'star-outline'} size={22} color={theme.red} />
            </TouchableOpacity>
          </View>
          </>
          ) : (
          <View style={styles.liftLivePanel}>
          <LiftLibraryPicker
            styles={styles}
            theme={theme}
            liftLibraryTab={liftLibraryTab}
            onLiftLibraryTabChange={setLiftLibraryTab}
            liftLibrary={liftLibrary}
            liftSourceByCategory={liftSourceByCategory}
            onLiftSourceChange={(category, source) => setLiftSourceByCategory((prev) => ({ ...prev, [category]: source }))}
            exercise={exercise}
            onChooseLift={chooseLift}
            onClearLiftSelection={clearLiftSelection}
            recentLifts={recentLifts}
            onApplyRecentLift={applyRecentLift}
            onClearRecentLiftSelection={clearRecentLiftSelection}
          />

          <TextInput style={styles.input} placeholder="Exercise name" placeholderTextColor={theme.muted} value={exercise} onChangeText={setExercise} />
          <View style={styles.stepperRow}>
            <NumberStepper label="Sets" value={sets || '0'} onMinus={() => stepNumber(sets, setSets, -1, 0)} onPlus={() => stepNumber(sets, setSets, 1, 0)} styles={styles} theme={theme} />
            <NumberStepper label="Reps" value={reps || '0'} onMinus={() => stepNumber(reps, setReps, -1, 0)} onPlus={() => stepNumber(reps, setReps, 1, 0)} styles={styles} theme={theme} />
          </View>
          <TextInput style={styles.input} placeholder="Weight (optional)" placeholderTextColor={theme.muted} keyboardType="numeric" value={weight} onChangeText={setWeight} />

          <LiveRestPicker
            label="QUEUE REST TIME"
            selectedSeconds={liveQueueRestSeconds}
            onSelect={setLiveQueueRestSeconds}
            styles={styles}
            theme={theme}
            variant="builder"
          />

          <TouchableOpacity style={styles.addToStackWideButton} onPress={addCurrentLiftToLiveStack}>
            <Ionicons name="add-circle" size={18} color={theme.red} />
            <Text style={styles.addToStackWideText}>ADD TO LIVE SESSION</Text>
          </TouchableOpacity>

          <View style={styles.liveBuilderBox}>
            <View style={styles.libraryHeader}>
              <View>
                <Text style={styles.timerTitle}>LIVE SESSION STACK</Text>
                <Text style={styles.libraryHint}>Review your lift order before starting.</Text>
              </View>
            </View>
            {liveLiftStack.length === 0 ? (
              <View style={styles.emptyStackBox}>
                <Ionicons name="layers-outline" size={22} color={theme.red} />
                <Text style={styles.emptyStackText}>Your live session stack is empty.</Text>
              </View>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.liveStackRow}>
                {liveLiftStack.map((item, index) => (
                  <ListMotionRow key={item.id} itemKey={item.id}>
                    <View style={styles.liveStackCard}>
                      <View style={styles.stackNumber}><Text style={styles.stackNumberText}>{index + 1}</Text></View>
                      <Text style={styles.liveStackName} numberOfLines={2}>{item.name}</Text>
                      <Text style={styles.liveStackMeta}>{item.sets} sets × {item.reps} reps</Text>
                      <Text style={styles.liveStackMeta}>{item.weight ? `${item.weight} lb` : 'Bodyweight / open'}</Text>
                      <Text style={styles.liveStackMeta}>{item.restSeconds}s rest</Text>
                      <TouchableOpacity style={styles.removeStackButton} onPress={() => removeLiveStackItem(item.id)}>
                        <Ionicons name="close" size={15} color={theme.muted} />
                      </TouchableOpacity>
                    </View>
                  </ListMotionRow>
                ))}
              </ScrollView>
            )}
            {liveLiftStack.length > 0 && (
              <TouchableOpacity style={styles.clearStackButton} onPress={() => { warningHaptic(); setLiveLiftStack([]); }}>
                <Text style={styles.clearStackText}>CLEAR STACK</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.liftActionStack}>
            <PressableScale style={styles.saveButton} glowColor={theme.red} onPress={startLiveWorkout}>
              <View style={styles.saveButtonInner}>
                <View style={styles.savePlayIconWrap}>
                  <Ionicons name="play" size={18} color="white" style={styles.savePlayIcon} />
                </View>
                <Text style={styles.saveButtonText}>{liveLiftStack.length > 0 ? `START ${liveLiftStack.length}-LIFT SESSION` : 'START LIVE SESSION'}</Text>
              </View>
            </PressableScale>
            <View style={styles.buttonRow}>
              <TouchableOpacity style={styles.iconAction} onPress={() => { toggleFavoriteWorkout(currentDraft); tapHaptic(); }}><Ionicons name={isFavoriteWorkout(currentDraft) ? 'star' : 'star-outline'} size={22} color={theme.red} /></TouchableOpacity>
              <TouchableOpacity style={styles.secondarySaveButton} onPress={saveWorkout}><Text style={styles.secondarySaveText}>{editingIndex === null ? 'SAVE WITHOUT LIVE SESSION' : 'UPDATE LIFT'}</Text></TouchableOpacity>
            </View>
          </View>
          </View>
          )
        ) : (
          cardioSectionTab === 'log' ? (
            <>
              <CardioTypePicker styles={styles} theme={theme} cardioType={cardioType} types={logCardioTypes} onSelectCardioType={setCardioType} />

              <TextInput style={styles.input} placeholder={`Distance (${unit})`} placeholderTextColor={theme.muted} keyboardType="numeric" value={distance} onChangeText={setDistance} />
              <TextInput style={styles.input} placeholder="Time (min or mm:ss)" placeholderTextColor={theme.muted} keyboardType="numbers-and-punctuation" value={time} onChangeText={setTime} />
              <View style={styles.cardioTimerBox}>
                <Text style={styles.cardioTimerTitle}>CARDIO CLOCK</Text>
                <View style={styles.cardioClockTabs}>
                  {(['stopwatch', 'timer'] as const).map((tab) => (
                    <TouchableOpacity
                      key={tab}
                      style={[styles.cardioClockTab, cardioClockTab === tab && styles.cardioClockTabActive]}
                      onPress={() => switchCardioClockTab(tab)}
                    >
                      <Text style={[styles.cardioClockTabText, cardioClockTab === tab && styles.cardioClockTabTextActive]}>
                        {tab === 'stopwatch' ? 'Stopwatch' : 'Timer'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                {cardioClockTab === 'stopwatch' ? (
                  <>
                    <Text style={styles.cardioTimerDigits}>{formatStopwatch(stopwatchSeconds)}</Text>
                    <TouchableOpacity style={styles.cardioStartButton} onPress={openCardioTimer}>
                      <Text style={styles.cardioStartButtonText}>
                        {stopwatchSeconds > 0 && !stopwatchRunning ? 'RESUME STOPWATCH' : 'START STOPWATCH'}
                      </Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <>
                    <View style={styles.durationWheelRow}>
                      <DurationWheel label="MIN" values={TIMER_MINUTE_VALUES} value={timerPickerMinutes} onChange={setTimerPickerMinutes} styles={styles} onDragStateChange={setCardioWheelDragState} />
                      <Text style={styles.durationWheelColon}>:</Text>
                      <DurationWheel label="SEC" values={TIMER_SECOND_VALUES} value={timerPickerSeconds} onChange={setTimerPickerSeconds} styles={styles} onDragStateChange={setCardioWheelDragState} />
                    </View>
                    <Text style={styles.cardioTimerPreset}>{formatStopwatch(timerPickerTotal)}</Text>
                    <TouchableOpacity style={styles.cardioStartButton} onPress={openCardioTimer}>
                      <Text style={styles.cardioStartButtonText}>
                        {countdownSeconds > 0 && cardioSessionMode === 'countdown' && !stopwatchRunning ? 'RESUME TIMER' : 'START TIMER'}
                      </Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
              <View style={styles.cardioSaveStack}>
                <PressableScale style={styles.runSaveButtonWide} glowColor={theme.red} onPress={saveWorkout}>
                  <View style={styles.runSaveButtonInner}>
                    <Text style={styles.saveButtonText}>{editingIndex === null ? 'SAVE CARDIO' : 'UPDATE CARDIO'}</Text>
                  </View>
                </PressableScale>
                <TouchableOpacity
                  style={styles.runIconAction}
                  onPress={() => {
                    toggleFavoriteWorkout(currentDraft);
                    tapHaptic();
                  }}
                >
                  <Ionicons name={isFavoriteWorkout(currentDraft) ? 'star' : 'star-outline'} size={22} color={theme.red} />
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <View style={styles.cardioLivePanel}>
              <CardioTypePicker styles={styles} theme={theme} cardioType={cardioType} onSelectCardioType={setCardioType} />

              <View style={styles.liveCardioPresetRow}>
                <Text style={styles.libraryHint}>Quick-add blocks for {cardioType}</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.liveCardioPresetScroll}>
                  {liveCardioPresetsForType.map((preset) => (
                    <TouchableOpacity key={`${cardioType}-${preset.title}`} style={styles.liveCardioPresetChip} onPress={() => addLiveCardioPreset(preset)}>
                      <Text style={styles.liveCardioPresetTitle}>{preset.title}</Text>
                      <Text style={styles.liveCardioPresetSub}>{preset.subtitle}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>

              <TextInput style={styles.input} placeholder="Interval name (e.g. 200m Sprint, Lap 1)" placeholderTextColor={theme.muted} value={intervalName} onChangeText={setIntervalName} />
              <View style={styles.stepperRow}>
                <NumberStepper label="Rounds" value={intervalRounds || '0'} onMinus={() => stepNumber(intervalRounds, setIntervalRounds, -1, 1)} onPlus={() => stepNumber(intervalRounds, setIntervalRounds, 1, 1)} styles={styles} theme={theme} />
              </View>

              <View style={styles.intervalWorkPickerBox}>
                <Text style={styles.intervalWorkPickerTitle}>WORK TIME</Text>
                <Text style={styles.libraryHint}>
                  {builderIntervalCountdown
                    ? 'Sets × time: live mode counts down from this work duration.'
                    : intervalDistance.trim()
                      ? 'Sets × distance: live mode uses a stopwatch — complete the set when you finish the distance.'
                      : 'Add work time for a countdown set, or distance for a stopwatch set.'}
                </Text>
                <View style={styles.durationWheelRow}>
                  <DurationWheel
                    label="MIN"
                    values={TIMER_MINUTE_VALUES}
                    value={Number(intervalWorkMinutes) || 0}
                    onChange={(next) => setIntervalWorkMinutes(String(next))}
                    styles={styles}
                    onDragStateChange={setCardioWheelDragState}
                  />
                  <Text style={styles.durationWheelColon}>:</Text>
                  <DurationWheel
                    label="SEC"
                    values={TIMER_SECOND_VALUES}
                    value={Number(intervalWorkSecondsPart) || 0}
                    onChange={(next) => setIntervalWorkSecondsPart(String(next))}
                    styles={styles}
                    onDragStateChange={setCardioWheelDragState}
                  />
                </View>
                <Text style={styles.intervalWorkPickerTotal}>{formatStopwatch(intervalWorkTotalSeconds)}</Text>
              </View>
              <LiveRestPicker
                label="QUEUE REST TIME"
                selectedSeconds={liveCardioQueueRestSeconds}
                onSelect={setLiveCardioQueueRestSeconds}
                styles={styles}
                theme={theme}
                accent={theme.cougarBlue}
                variant="builder"
              />
              <View style={styles.stepperRow}>
                <View style={[styles.stepperCard, { flex: 1 }]}>
                  <Text style={styles.stepperLabel}>Distance ({unit})</Text>
                  <TextInput style={styles.intervalDistanceInput} placeholder="Optional" placeholderTextColor={theme.muted} keyboardType="decimal-pad" value={intervalDistance} onChangeText={setIntervalDistance} />
                </View>
              </View>

              <TouchableOpacity style={styles.addToStackWideButtonCardio} onPress={addCurrentIntervalToLiveStack}>
                <Ionicons name="add-circle" size={18} color={theme.cougarBlue} />
                <Text style={styles.addToStackWideTextCardio}>ADD TO LIVE SESSION</Text>
              </TouchableOpacity>

              <View style={styles.liveBuilderBoxCardio}>
                <View style={styles.libraryHeader}>
                  <View>
                    <Text style={styles.liveCardioStackTitle}>LIVE SESSION STACK</Text>
                    <Text style={styles.libraryHint}>Review your interval order before starting.</Text>
                  </View>
                </View>
                {liveCardioStack.length === 0 ? (
                  <View style={styles.emptyStackBox}>
                    <Ionicons name="layers-outline" size={22} color={theme.cougarBlue} />
                    <Text style={styles.emptyStackText}>Your live cardio stack is empty.</Text>
                  </View>
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.liveStackRow}>
                    {liveCardioStack.map((item, index) => (
                      <ListMotionRow key={item.id} itemKey={item.id}>
                        <View style={styles.liveStackCardCardio}>
                          <View style={styles.stackNumberCardio}><Text style={styles.stackNumberText}>{index + 1}</Text></View>
                          <Text style={styles.liveStackName} numberOfLines={2}>{item.name}</Text>
                          <Text style={styles.liveStackMeta}>{item.rounds} rounds</Text>
                          <Text style={styles.liveStackMeta}>{formatCardioIntervalTarget(item, unit)}</Text>
                          <Text style={styles.liveStackMeta}>{item.restSeconds}s rest</Text>
                          <TouchableOpacity style={styles.removeStackButton} onPress={() => removeLiveCardioStackItem(item.id)}>
                            <Ionicons name="close" size={15} color={theme.muted} />
                          </TouchableOpacity>
                        </View>
                      </ListMotionRow>
                    ))}
                  </ScrollView>
                )}
                {liveCardioStack.length > 0 && (
                  <TouchableOpacity style={styles.clearStackButton} onPress={() => { warningHaptic(); setLiveCardioStack([]); }}>
                    <Text style={styles.clearStackTextCardio}>CLEAR STACK</Text>
                  </TouchableOpacity>
                )}
              </View>

              <View style={styles.liftActionStack}>
                <PressableScale style={styles.saveButtonCardio} glowColor={theme.cougarBlue} onPress={startLiveCardioSession}>
                  <View style={styles.saveButtonInner}>
                    <View style={styles.savePlayIconWrap}>
                      <Ionicons name="play" size={18} color="white" style={styles.savePlayIcon} />
                    </View>
                    <Text style={styles.saveButtonText}>
                      {liveCardioStack.length > 0 ? `START ${liveCardioTotalRounds}-ROUND SESSION` : 'START LIVE CARDIO'}
                    </Text>
                  </View>
                </PressableScale>
                <View style={styles.buttonRow}>
                  <TouchableOpacity style={styles.iconAction} onPress={() => { toggleFavoriteWorkout(currentDraft); tapHaptic(); }}>
                    <Ionicons name={isFavoriteWorkout(currentDraft) ? 'star' : 'star-outline'} size={22} color={theme.red} />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.secondarySaveButton} onPress={saveWorkout}>
                    <Text style={styles.secondarySaveText}>{editingIndex === null ? 'SAVE WITHOUT LIVE SESSION' : 'UPDATE CARDIO'}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )
        )}
        {editingIndex !== null && <TouchableOpacity style={styles.cancelButton} onPress={clearForm}><Text style={styles.cancelText}>Cancel Edit</Text></TouchableOpacity>}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>SMART TOOLS</Text>
        <View style={styles.toolTabs}>{smartToolTabs.map((tab) => <TouchableOpacity key={tab} style={[styles.toolTab, toolTab === tab && styles.toolTabActive]} onPress={() => { tapHaptic(); setToolTab(tab); }}><Text style={[styles.toolTabText, toolTab === tab && styles.toolTabTextActive]}>{tab}</Text></TouchableOpacity>)}</View>
        {toolTab === 'recent' && (recentAutofill.length === 0 ? <Text style={styles.emptyLine}>Recent workouts will appear here after you log a few.</Text> : <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.templateRow}>{recentAutofill.map((workout, idx) => <AutofillChip key={`${workout.date}-${idx}`} workout={workout} theme={theme} styles={styles} unit={unit} onPress={() => fillFromWorkout(workout)} />)}</ScrollView>)}
        {toolTab === 'favorites' && (favoriteWorkouts.length === 0 ? <Text style={styles.emptyLine}>Tap the star on a workout to save it here.</Text> : <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.templateRow}>{favoriteWorkouts.map((workout, idx) => <AutofillChip key={`fav-${idx}`} workout={workout} theme={theme} styles={styles} unit={unit} onPress={() => fillFromWorkout(workout)} favorite />)}</ScrollView>)}
        {toolTab === 'templates' && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.templateRow}>{mode === 'lift' ? liftTemplates.map((t) => <TemplateChip key={t.name} styles={styles} title={t.name} subtitle={t.exercise} onPress={() => { tapHaptic(); setExercise(t.exercise); setSets(t.sets); setReps(t.reps); setWeight(t.weight); }} />) : cardioTemplates.map((t) => <TemplateChip key={t.name} styles={styles} title={t.name} subtitle={`${t.distance} ${unit}`} onPress={() => { tapHaptic(); setDistance(t.distance); setTime(t.time); setCardioType(t.cardioType); }} />)}</ScrollView>}
      </View>
      </StaggeredFadeIn>

      <StaggeredFadeIn index={3} resetKey={mode}>
      <View style={styles.coachCard}>
        <View style={styles.coachHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>AI COACH CHAT</Text>
            <Text style={styles.coachTitle}>Ask For Workouts, Plans, or Adjustments.</Text>
          </View>
          <TouchableOpacity style={styles.coachCollapseButton} onPress={() => { tapHaptic(); setCoachCollapsed((value) => !value); }}>
            <Ionicons name={coachCollapsed ? "add" : "remove"} size={22} color={theme.red} />
          </TouchableOpacity>
        </View>

        {coachCollapsed ? (
          <View style={styles.coachCollapsedPreview}>
            <Ionicons name="chatbubbles" size={20} color={theme.red} />
            <Text style={styles.coachPreviewText} numberOfLines={3}>
              {coachMessages.slice().reverse().find((msg) => msg.role === 'coach')?.text || 'AI coach is ready when you are.'}
            </Text>
          </View>
        ) : (
          <>
            {coachMessages.map((msg, index) => <View key={`${msg.role}-${index}`} style={[styles.messageBubble, msg.role === 'user' && styles.userBubble]}><Text style={[styles.messageText, msg.role === 'user' && styles.userMessageText]}>{msg.text}</Text></View>)}
            <View style={styles.promptRow}>{['Plan my week', 'What should I do today?', 'Build cardio plan'].map((prompt) => <TouchableOpacity key={prompt} style={styles.promptChip} onPress={() => { setCoachInput(prompt); }}><Text style={styles.promptText}>{prompt}</Text></TouchableOpacity>)}</View>
            <View style={styles.coachInputRow}><TextInput style={styles.coachInput} placeholder="Ex: build me a 4-day muscle plan" placeholderTextColor={theme.muted} value={coachInput} onChangeText={setCoachInput} /><TouchableOpacity style={[styles.sendButton, coachLoading && styles.sendButtonDisabled]} disabled={coachLoading} onPress={sendCoachMessage}><Ionicons name={coachLoading ? "hourglass" : "send"} size={18} color="white" /></TouchableOpacity></View>
          </>
        )}
      </View>
      </StaggeredFadeIn>


      <View style={styles.recentHistorySection}>
        <View style={styles.recentHeader}>
          <Text style={styles.sectionTitle}>RECENT HISTORY</Text>
          <Text style={styles.countText}>{workouts.length} total</Text>
        </View>
        {recentHistory.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="calendar-clear-outline" size={38} color={theme.red} />
            <Text style={styles.emptyTitle}>No Sessions Yet</Text>
            <Text style={styles.emptyText}>Add your first workout and your history will appear here.</Text>
          </View>
        ) : (
          <ScrollView
            nestedScrollEnabled
            showsVerticalScrollIndicator
            style={styles.recentHistoryList}
            contentContainerStyle={styles.recentHistoryListContent}
          >
            {recentHistory.map((workout, idx) => {
              const globalIndex = workouts.indexOf(workout);
              return (
                <StaggeredFadeIn key={`${workout.date}-${idx}`} index={idx} resetKey={`history-${workouts.length}`}>
                  <HistoryCard
                    workout={workout}
                    unit={unit}
                    favorite={isFavoriteWorkout(workout)}
                    theme={theme}
                    styles={styles}
                    onPress={() => { tapHaptic(); setHistoryDetailIndex(globalIndex); }}
                    onShare={() => { tapHaptic(); shareHistoryWorkout(workout); }}
                    onFavorite={() => toggleFavoriteWorkout(workout)}
                    onEdit={() => startEdit(workout)}
                    onDelete={() => confirmDelete(workout)}
                  />
                </StaggeredFadeIn>
              );
            })}
          </ScrollView>
        )}
      </View>
    </ScrollView>
    </View>

    <Modal visible={liveWorkoutOpen} animationType="slide" onRequestClose={cancelLiveWorkout}>
      <View style={styles.screen}>
      <Atmosphere variant="dark" />
      <View style={styles.liveScreen}>
        <View style={styles.liveHeader}>
          <TouchableOpacity style={styles.liveCloseButton} onPress={cancelLiveWorkout}><Ionicons name="close" size={24} color={theme.text} /></TouchableOpacity>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={styles.liveKicker}>LIVE WORKOUT</Text>
            <Text style={styles.liveHeaderTitle}>SET {liveCompletedSets + 1} OF {liveTotalSets}</Text>
          </View>
          <View style={styles.liveCloseButton}><Text style={styles.livePercent}>{liveProgress}%</Text></View>
        </View>

        <View style={styles.liveProgressTrack}><View style={[styles.liveProgressFill, { width: `${liveProgress}%` }]} /></View>

        <View style={styles.liveMainCard}>
          <SetCompleteBurst visible={setBurstVisible} onDone={() => setSetBurstVisible(false)} />
          <Text style={styles.liveExerciseCount}>EXERCISE {liveExerciseIndex + 1}/{liveWorkoutPlan.length}</Text>
          <Text style={styles.liveExerciseName}>{liveCurrentExercise?.name}</Text>
          <Text style={styles.livePrescription}>{liveCurrentExercise?.weight ? `${liveCurrentExercise.weight} lb • ` : ''}{liveCurrentExercise?.reps} reps</Text>
          <View style={styles.liveSetPill}><Text style={styles.liveSetPillText}>Set {liveSetIndex} of {liveCurrentExercise?.sets}</Text></View>

          {liveRestTimer.isRunning ? (
            <View style={styles.liveRestBox}>
              <RestCountdownRing
                remainingSeconds={liveRestTimer.remainingSeconds}
                totalSeconds={liveRestTimer.totalSeconds || liveRestTimer.remainingSeconds}
                color={theme.red}
                trackColor={theme.field}
                size={230}
                stroke={14}
              >
                <Text style={styles.liveRestTimeRing}>{formatStopwatch(liveRestTimer.remainingSeconds)}</Text>
                <Text style={styles.liveRestLabelRing}>RESTING</Text>
              </RestCountdownRing>
              <TouchableOpacity style={styles.liveSkipButton} onPress={() => liveRestTimer.stop()}><Text style={styles.liveSkipText}>SKIP REST</Text></TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity style={styles.liveCompleteButton} onPress={completeLiveSet}>
              <Ionicons name="checkmark-circle" size={34} color="white" />
              <Text style={styles.liveCompleteText}>COMPLETE SET</Text>
            </TouchableOpacity>
          )}
          {!liveRestTimer.isRunning && (
            <LiveRestPicker
              label="REST TIME"
              selectedSeconds={liveCurrentExercise?.restSeconds ?? liveQueueRestSeconds}
              onSelect={applyLiveLiftRest}
              styles={styles}
              theme={theme}
            />
          )}
        </View>

        <View style={styles.liveQueueCard}>
          <Text style={styles.liveQueueTitle}>SESSION QUEUE</Text>
          <ScrollView
            style={styles.liveQueueScroll}
            contentContainerStyle={styles.liveQueueScrollContent}
            showsVerticalScrollIndicator={false}
            nestedScrollEnabled
          >
            {liveWorkoutPlan.map((item, index) => (
              <View key={`${item.name}-${index}`} style={[styles.liveQueueRow, index === liveExerciseIndex && styles.liveQueueActive]}>
                <Text style={[styles.liveQueueName, index === liveExerciseIndex && styles.liveQueueNameActive]}>{item.name}</Text>
                <Text style={[styles.liveQueueMeta, index === liveExerciseIndex && styles.liveQueueNameActive]}>{item.sets}x{item.reps}</Text>
              </View>
            ))}
          </ScrollView>
        </View>

        <View style={styles.liveSessionTimerBar}>
          <Text style={styles.liveSessionTimerLabel}>SESSION TIMER</Text>
          <Text style={styles.liveSessionTimerValue}>{formatStopwatch(liveSessionTimer.elapsedSeconds)}</Text>
        </View>
      </View>
      </View>
    </Modal>

    <Modal visible={liveCardioOpen} animationType="slide" onRequestClose={cancelLiveCardioSession}>
      <View style={styles.screen}>
      <Atmosphere variant="dark" />
      <View style={styles.liveScreen}>
        <View style={styles.liveHeader}>
          <TouchableOpacity style={styles.liveCloseButton} onPress={cancelLiveCardioSession}><Ionicons name="close" size={24} color={theme.text} /></TouchableOpacity>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={styles.liveCardioKicker}>LIVE CARDIO</Text>
            <Text style={styles.liveHeaderTitle}>ROUND {liveCardioCompletedRounds + 1} OF {liveCardioTotalRounds}</Text>
          </View>
          <View style={styles.liveCloseButton}><Text style={styles.livePercentCardio}>{liveCardioProgress}%</Text></View>
        </View>

        <View style={styles.liveProgressTrackCardio}><View style={[styles.liveProgressFillCardio, { width: `${liveCardioProgress}%` }]} /></View>

        <View style={styles.liveMainCardCardio}>
          <SetCompleteBurst visible={cardioSetBurstVisible} color="white" onDone={() => setCardioSetBurstVisible(false)} />
          <Text style={styles.liveExerciseCount}>BLOCK {liveCardioSegmentIndex + 1}/{liveCardioPlan.length}</Text>
          <Text style={styles.liveExerciseName}>{liveCardioCurrentSegment?.name}</Text>
          <Text style={styles.livePrescription}>
            {liveCardioCurrentSegment ? formatCardioIntervalTarget(liveCardioCurrentSegment, unit) : ''}
          </Text>
          <View style={styles.liveSetPillCardio}>
            <Text style={styles.liveSetPillTextCardio}>Round {liveCardioRoundIndex} of {liveCardioCurrentSegment?.rounds}</Text>
          </View>

          {liveCardioRestTimer.isRunning ? (
            <View style={[styles.liveRestBox, styles.liveRestBoxCardio]}>
              <RestCountdownRing
                remainingSeconds={liveCardioRestTimer.remainingSeconds}
                totalSeconds={liveCardioRestTimer.totalSeconds || liveCardioRestTimer.remainingSeconds}
                color={theme.cougarBlue}
                trackColor={theme.field}
                size={230}
                stroke={14}
              >
                <Text style={styles.liveRestTimeRing}>{formatStopwatch(liveCardioRestTimer.remainingSeconds)}</Text>
                <Text style={styles.liveRestLabelRing}>RESTING</Text>
              </RestCountdownRing>
              <TouchableOpacity
                style={styles.liveSkipButtonCardio}
                onPress={() => {
                  liveCardioRestTimer.stop();
                  liveCardioIntervalStartedAtRef.current = null;
                  setLiveCardioIntervalActive(false);
                }}
              >
                <Text style={styles.liveSkipTextCardio}>SKIP REST</Text>
              </TouchableOpacity>
            </View>
          ) : liveCardioIntervalActive ? (
            <>
              <View style={styles.liveIntervalClockCardio}>
                <Text style={styles.liveIntervalClockLabel}>
                  {liveCardioIntervalIsCountdown ? 'INTERVAL TIMER' : 'INTERVAL STOPWATCH'}
                </Text>
                {liveCardioIntervalIsCountdown && liveCardioWorkTarget > 0 && (
                  <Text style={styles.liveIntervalTargetTop}>{formatStopwatchMs(liveCardioWorkTarget * 1000)}</Text>
                )}
                <Text style={styles.liveIntervalClockValueMs}>{formatStopwatchMs(liveCardioIntervalDisplayMs)}</Text>
                {liveCardioIntervalIsCountdown && liveCardioWorkTarget > 0 ? (
                  <Text style={styles.liveIntervalClockSub}>Sets × time — counting down to your work target.</Text>
                ) : (
                  <Text style={styles.liveIntervalClockSub}>Sets × distance — stopwatch runs until you complete the set.</Text>
                )}
              </View>
              <TouchableOpacity style={styles.liveCompleteButtonCardio} onPress={completeLiveCardioRound}>
                <Ionicons name="checkmark-circle" size={34} color="white" />
                <Text style={styles.liveCompleteText}>COMPLETE SET</Text>
              </TouchableOpacity>
            </>
          ) : (
            <TouchableOpacity style={styles.liveStartButtonCardio} onPress={startLiveCardioSet}>
              <Ionicons name="play-circle" size={34} color="white" />
              <Text style={styles.liveCompleteText}>START SET</Text>
            </TouchableOpacity>
          )}
          {!liveCardioRestTimer.isRunning && (
            <LiveRestPicker
              label="REST TIME"
              selectedSeconds={liveCardioCurrentSegment?.restSeconds ?? liveCardioQueueRestSeconds}
              onSelect={applyLiveCardioRest}
              styles={styles}
              theme={theme}
              accent={theme.cougarBlue}
            />
          )}
        </View>

        <View style={styles.liveQueueCardCardio}>
          <Text style={styles.liveQueueTitle}>SESSION QUEUE</Text>
          <ScrollView
            style={styles.liveQueueScroll}
            contentContainerStyle={styles.liveQueueScrollContent}
            showsVerticalScrollIndicator={false}
            nestedScrollEnabled
          >
            {liveCardioPlan.map((item, index) => (
              <View key={item.id} style={[styles.liveQueueRow, index === liveCardioSegmentIndex && styles.liveQueueActiveCardio]}>
                <Text style={[styles.liveQueueName, index === liveCardioSegmentIndex && styles.liveQueueNameActiveCardio]}>{item.name}</Text>
                <Text style={[styles.liveQueueMeta, index === liveCardioSegmentIndex && styles.liveQueueNameActiveCardio]}>{item.rounds} rounds</Text>
              </View>
            ))}
          </ScrollView>
        </View>

        <View style={[styles.liveSessionTimerBar, styles.liveSessionTimerBarCardio]}>
          <Text style={[styles.liveSessionTimerLabel, styles.liveSessionTimerLabelCardio]}>SESSION TIMER</Text>
          <Text style={[styles.liveSessionTimerValue, styles.liveSessionTimerValueMs]}>{formatStopwatchMs(liveCardioSessionDisplayMs)}</Text>
        </View>
      </View>
      </View>
    </Modal>

    <Modal visible={liveCelebrationOpen} transparent animationType="fade" onRequestClose={() => setLiveCelebrationOpen(false)}>
      <View style={styles.modalShade}>
        <Animated.View style={[styles.celebrationCard, { opacity: celebrationOpacity, transform: [{ scale: celebrationScale }] }]}>
          <View style={styles.celebrationIconWrap}>
            <Ionicons name="trophy" size={46} color={theme.red} />
          </View>
          <Text style={styles.celebrationTitle}>SESSION COMPLETE</Text>
          <Text style={styles.celebrationSub}>You completed {lastLiveCompletedSets} working sets. Your live session was saved as one workout in history.</Text>
          {sharePayload ? (
            <CelebrationShareActions
              payload={sharePayload}
              theme={theme}
              onDone={() => setLiveCelebrationOpen(false)}
            />
          ) : (
            <PressableScale style={styles.modalPrimary} onPress={() => setLiveCelebrationOpen(false)}>
              <Text style={styles.modalPrimaryText}>LOCK IT IN</Text>
            </PressableScale>
          )}
        </Animated.View>
        {liveCelebrationOpen && (
          <ConfettiCannon
            count={120}
            origin={{ x: -20, y: 0 }}
            fadeOut
            fallSpeed={3100}
            explosionSpeed={420}
            colors={[theme.red, '#9CA3AF', theme.coral, '#FFFFFF']}
          />
        )}
      </View>
    </Modal>

    <Modal visible={restTimerOpen} transparent animationType="fade" onRequestClose={() => setRestTimerOpen(false)}>
      <View style={styles.modalShade}>
        <View style={styles.timerModalCard}>
          <Text style={styles.modalLabel}>REST TIMER</Text>
          <View style={styles.restRing}>
            <View style={[styles.restRingFill, { transform: [{ scale: 0.65 + restProgress * 0.35 }] }]} />
            <Text style={styles.modalTimerText}>{formatStopwatch(restTimer.remainingSeconds)}</Text>
          </View>
          <Text style={styles.modalSub}>{restTimer.isRunning ? 'Recover. Breathe. Attack the next set.' : 'Rest complete. Get back to work.'}</Text>
          <View style={styles.modalActions}>
            {[60, 90, 120].map((sec) => <TouchableOpacity key={sec} style={styles.modalChip} onPress={() => startRestTimer(sec)}><Text style={styles.modalChipText}>{sec}s</Text></TouchableOpacity>)}
          </View>
          <TouchableOpacity style={styles.modalPrimary} onPress={() => { restTimer.stop(); setRestTimerOpen(false); }}><Text style={styles.modalPrimaryText}>DONE</Text></TouchableOpacity>
        </View>
      </View>
    </Modal>

    <Modal visible={runTimerOpen} transparent animationType="slide" onRequestClose={pauseCardioHud}>
      <View style={styles.modalShade}>
        <View style={styles.runHudCard}>
          <View style={styles.runHudHeader}>
            <Text style={styles.runHudKicker}>CARDIO TIMER</Text>
            <Text style={styles.runHudType} numberOfLines={1}>{cardioType}</Text>
            <View style={[styles.runHudStatus, stopwatchRunning && styles.runHudStatusLive]}>
              <View style={[styles.runHudDot, stopwatchRunning && styles.runHudDotLive]} />
              <Text style={[styles.runHudStatusText, stopwatchRunning && styles.runHudStatusTextLive]}>{stopwatchRunning ? 'LIVE' : 'PAUSED'}</Text>
            </View>
          </View>

          <View style={styles.runHudTimeRow}>
            <View style={styles.runHudTimeBlock}>
              <Text style={styles.runHudTimeValue}>{String(Math.floor(cardioHudSeconds / 60)).padStart(2, '0')}</Text>
              <Text style={styles.runHudTimeLabel}>MIN</Text>
            </View>
            <Text style={styles.runHudTimeColon}>:</Text>
            <View style={styles.runHudTimeBlock}>
              <Text style={styles.runHudTimeValue}>{String(cardioHudSeconds % 60).padStart(2, '0')}</Text>
              <Text style={styles.runHudTimeLabel}>SEC</Text>
            </View>
          </View>

          <View style={styles.runHudActions}>
            <TouchableOpacity style={styles.runHudSide} onPress={() => { tapHaptic(); cancelCardioTimer(); }} accessibilityLabel="Close timer">
              <Ionicons name="close" size={26} color={theme.red} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.runHudMain} onPress={() => { tapHaptic(); setStopwatchRunning((v) => !v); }} accessibilityLabel={stopwatchRunning ? 'Pause timer' : 'Start timer'}>
              <Ionicons name={stopwatchRunning ? 'pause' : 'play'} size={44} color="white" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.runHudSide} onPress={() => { tapHaptic(); resetCardioHud(); }} accessibilityLabel="Restart timer">
              <Ionicons name="refresh" size={26} color={theme.red} />
            </TouchableOpacity>
          </View>
          <PressableScale style={styles.runHudFinish} glowColor={theme.red} onPress={finishRun}>
            <View style={styles.runHudFinishInner}>
              <Text style={styles.modalPrimaryText}>FINISH CARDIO</Text>
            </View>
          </PressableScale>
        </View>
      </View>
    </Modal>

    <Modal visible={liveCardioCelebrationOpen} transparent animationType="fade" onRequestClose={() => setLiveCardioCelebrationOpen(false)}>
      <View style={styles.modalShade}>
        <Animated.View style={[styles.celebrationCard, { opacity: celebrationOpacity, transform: [{ scale: celebrationScale }] }]}>
          <View style={[styles.celebrationIconWrap, styles.celebrationIconWrapCardio]}>
            <AppIcon name="cardio" size={46} color={theme.cougarBlue} weight="semibold" />
          </View>
          <Text style={styles.celebrationTitle}>CARDIO SESSION COMPLETE</Text>
          <Text style={styles.celebrationSub}>
            You finished {lastLiveCardioCompletedRounds} interval rounds. Your session was saved to history.
            {lastLiveCardioAvgIntervalMs != null ? `\n\nAverage interval time: ${formatStopwatchMs(lastLiveCardioAvgIntervalMs)}` : ''}
          </Text>
          {sharePayload ? (
            <CelebrationShareActions
              payload={sharePayload}
              theme={theme}
              primaryColor={theme.cougarBlue}
              onDone={() => setLiveCardioCelebrationOpen(false)}
            />
          ) : (
            <PressableScale style={styles.modalPrimaryCardio} onPress={() => setLiveCardioCelebrationOpen(false)}>
              <Text style={styles.modalPrimaryText}>LOCK IT IN</Text>
            </PressableScale>
          )}
        </Animated.View>
        {liveCardioCelebrationOpen && (
          <ConfettiCannon
            count={120}
            origin={{ x: -20, y: 0 }}
            fadeOut
            fallSpeed={3100}
            explosionSpeed={420}
            colors={[theme.cougarBlue, '#9CA3AF', theme.red, '#FFFFFF']}
          />
        )}
      </View>
    </Modal>

    <Modal visible={historyDetail !== null} transparent animationType="slide" onRequestClose={() => setHistoryDetailIndex(null)}>
      <View style={styles.modalShade}>
        <View style={styles.historyDetailCard}>
          <View style={styles.historyDetailHeader}>
            <View style={styles.historyDetailIcon}>
              <WorkoutIcon type={historyDetailWorkout?.type ?? 'lift'} color={historyDetailWorkout?.type === 'run' ? theme.cougarBlue : theme.red} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.historyDetailTitle}>{historyDetail?.headline}</Text>
              <Text style={styles.historyDetailSub}>{historyDetail?.subtitle}</Text>
            </View>
            <TouchableOpacity style={styles.historyDetailClose} onPress={() => { tapHaptic(); setHistoryDetailIndex(null); }}>
              <Ionicons name="close" size={22} color={theme.text} />
            </TouchableOpacity>
          </View>
          {historyDetail && historyDetail.prBadges.length > 0 && (
            <View style={styles.historyDetailPrRow}>
              {historyDetail.prBadges.map((badge) => (
                <View key={badge} style={styles.historyDetailPrPill}>
                  <Ionicons name="trophy" size={14} color={theme.red} />
                  <Text style={styles.historyDetailPrText}>{badge}</Text>
                </View>
              ))}
            </View>
          )}
          <ScrollView style={styles.historyDetailScroll} showsVerticalScrollIndicator={false}>
            {historyDetail?.sections.map((section) => (
              <View key={section.title} style={styles.historyDetailSection}>
                <Text style={styles.historyDetailSectionTitle}>{section.title}</Text>
                {section.lines.map((line) => (
                  <Text key={`${section.title}-${line}`} style={styles.historyDetailLine}>{line}</Text>
                ))}
              </View>
            ))}
          </ScrollView>
          {historyDetailWorkout && (
            <View style={styles.historyDetailActions}>
              <TouchableOpacity
                style={styles.historyDetailActionBtn}
                onPress={() => {
                  tapHaptic();
                  shareHistoryWorkout(historyDetailWorkout);
                }}
              >
                <Ionicons name="share-outline" size={18} color={theme.red} />
                <Text style={styles.historyDetailActionText}>Share</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.historyDetailActionBtn}
                onPress={() => {
                  tapHaptic();
                  setHistoryDetailIndex(null);
                  startEdit(historyDetailWorkout);
                }}
              >
                <Text style={styles.historyDetailActionText}>Edit</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.historyDetailActionBtn, styles.historyDetailActionBtnDanger]}
                onPress={() => {
                  setHistoryDetailIndex(null);
                  confirmDelete(historyDetailWorkout);
                }}
              >
                <Text style={styles.historyDetailActionTextDanger}>Delete</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </Modal>

    <Modal visible={!!runSummary} transparent animationType="fade" onRequestClose={() => setRunSummary(null)}>
      <View style={styles.modalShade}>
        <Animated.View style={[styles.recapCard, { opacity: runRecapOpacity, transform: [{ scale: runRecapScale }] }]}>
          <Ionicons name="trophy" size={36} color={theme.red} />
          <Text style={styles.recapTitle}>CARDIO COMPLETE</Text>
          <Text style={styles.modalSub}>Nice work. Here’s your cardio breakdown.</Text>
          {runSummary && <Text style={styles.recapType}>{runSummary.cardioType}</Text>}
          {runSummary && <View style={styles.recapGrid}>
            <View style={styles.recapStat}><Text style={styles.recapValue}>{runSummary.distance.toFixed(2)}</Text><Text style={styles.recapLabel}>{unit}</Text></View>
            <View style={styles.recapStat}><Text style={styles.recapValue}>{runSummary.timeLabel}</Text><Text style={styles.recapLabel}>TIME</Text></View>
            <View style={styles.recapStat}><Text style={styles.recapValue}>{runSummary.paceLabel}</Text><Text style={styles.recapLabel}>PACE</Text></View>
          </View>}
          {runSummary?.longestRun && <Text style={styles.prLine}>NEW DISTANCE PR</Text>}
          {runSummary?.fastestPace && <Text style={styles.prLine}>NEW PACE PR</Text>}
          {sharePayload ? (
            <CelebrationShareActions
              payload={sharePayload}
              theme={theme}
              onDone={() => setRunSummary(null)}
            />
          ) : (
            <PressableScale style={styles.modalPrimary} onPress={() => setRunSummary(null)}>
              <Text style={styles.modalPrimaryText}>LOCK IT IN</Text>
            </PressableScale>
          )}
        </Animated.View>
        {!!runSummary && (
          <ConfettiCannon
            count={110}
            origin={{ x: -20, y: 0 }}
            fadeOut
            fallSpeed={3000}
            explosionSpeed={420}
            colors={[theme.red, '#9CA3AF', theme.coral, '#FFFFFF']}
          />
        )}
      </View>
    </Modal>
    </>
  );
}

function WorkoutIcon({ type, size = 22, color }: { type: Mode; size?: number; color: string }) { return <AppIcon name={type === 'run' ? 'cardio' : 'dumbbell'} size={size} color={color} weight="semibold" />; }
function TemplateChip({ title, subtitle, onPress, styles }: { title: string; subtitle: string; onPress: () => void; styles: any }) { return <TouchableOpacity style={styles.templateChip} onPress={onPress}><Text style={styles.templateTitle}>{title}</Text><Text style={styles.templateSub}>{subtitle}</Text></TouchableOpacity>; }

function NumberStepper({ label, value, onMinus, onPlus, styles, theme }: { label: string; value: string; onMinus: () => void; onPlus: () => void; styles: any; theme: any }) {
  return (
    <View style={styles.stepperCard}>
      <Text style={styles.stepperLabel}>{label}</Text>
      <View style={styles.stepperControls}>
        <TouchableOpacity style={styles.stepperButton} onPress={onMinus}>
          <Ionicons name="remove" size={18} color={theme.text} />
        </TouchableOpacity>
        <Text style={styles.stepperValue}>{value}</Text>
        <TouchableOpacity style={styles.stepperButtonActive} onPress={onPlus}>
          <Ionicons name="add" size={18} color="white" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

function DurationWheel({
  label,
  values,
  value,
  onChange,
  styles,
  onDragStateChange,
}: {
  label: string;
  values: number[];
  value: number;
  onChange: (next: number) => void;
  styles: any;
  onDragStateChange?: (dragging: boolean) => void;
}) {
  const scrollRef = useRef<ScrollView>(null);
  const settlingRef = useRef(false);
  const lastSyncedValueRef = useRef(value);
  const itemHeight = WHEEL_ITEM_HEIGHT;
  const padding = itemHeight * 2;
  const initialIndex = Math.max(0, values.indexOf(value));
  const [highlightIndex, setHighlightIndex] = useState(initialIndex);

  const indexFromOffset = (offsetY: number) =>
    Math.min(values.length - 1, Math.max(0, Math.round(offsetY / itemHeight)));

  const scrollToIndex = (index: number, animated: boolean) => {
    const clamped = Math.min(Math.max(index, 0), values.length - 1);
    scrollRef.current?.scrollTo({ y: clamped * itemHeight, animated });
    setHighlightIndex(clamped);
  };

  const settleAt = (offsetY: number) => {
    if (settlingRef.current) return;
    const index = indexFromOffset(offsetY);
    const next = values[index];
    settlingRef.current = true;
    scrollToIndex(index, true);
    lastSyncedValueRef.current = next;
    if (next !== value) {
      onChange(next);
      tapHaptic();
    }
    setTimeout(() => {
      settlingRef.current = false;
    }, 120);
  };

  useEffect(() => {
    requestAnimationFrame(() => scrollToIndex(initialIndex, false));
  }, []);

  useEffect(() => {
    if (value === lastSyncedValueRef.current || settlingRef.current) return;
    lastSyncedValueRef.current = value;
    const index = Math.max(0, values.indexOf(value));
    requestAnimationFrame(() => scrollToIndex(index, false));
  }, [value, values]);

  return (
    <View style={styles.durationWheelColumn}>
      <Text style={styles.durationWheelLabel}>{label}</Text>
      <View style={styles.durationWheelFrame}>
        <View style={styles.durationWheelHighlight} pointerEvents="none" />
        <ScrollView
          ref={scrollRef}
          nestedScrollEnabled
          showsVerticalScrollIndicator={false}
          snapToInterval={itemHeight}
          snapToAlignment="start"
          decelerationRate="fast"
          scrollEventThrottle={16}
          contentContainerStyle={{ paddingVertical: padding }}
          onScrollBeginDrag={() => onDragStateChange?.(true)}
          onScrollEndDrag={(event) => {
            onDragStateChange?.(false);
            settleAt(event.nativeEvent.contentOffset.y);
          }}
          onMomentumScrollBegin={() => onDragStateChange?.(true)}
          onMomentumScrollEnd={(event) => {
            onDragStateChange?.(false);
            settleAt(event.nativeEvent.contentOffset.y);
          }}
        >
          {values.map((item, index) => (
            <View key={`${label}-${item}`} style={styles.durationWheelItem}>
              <Text style={[styles.durationWheelItemText, index === highlightIndex && styles.durationWheelItemTextActive]}>
                {String(item).padStart(2, '0')}
              </Text>
            </View>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

function CardioTypePicker({
  styles,
  theme,
  cardioType,
  types = cardioTypes,
  onSelectCardioType,
}: {
  styles: any;
  theme: any;
  cardioType: CardioType;
  types?: { label: CardioType; helper: string; icon: any }[];
  onSelectCardioType: (type: CardioType) => void;
}) {
  return (
    <View style={styles.cardioTypeWrap}>
      <Text style={styles.timerTitle}>CARDIO TYPE</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cardioTypeRow}>
        {types.map((item) => (
          <TouchableOpacity
            key={item.label}
            style={[styles.cardioTypeChip, cardioType === item.label && styles.cardioTypeActive]}
            onPress={() => {
              tapHaptic();
              onSelectCardioType(item.label);
            }}
          >
            <AppIcon name={item.icon} size={18} color={cardioType === item.label ? 'white' : theme.red} weight="semibold" />
            <Text style={[styles.cardioTypeText, cardioType === item.label && styles.cardioTypeTextActive]}>{item.label}</Text>
            <Text style={[styles.cardioTypeSub, cardioType === item.label && styles.cardioTypeTextActive]}>{item.helper}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

function LiftLibraryPicker({
  styles,
  theme,
  liftLibraryTab,
  onLiftLibraryTabChange,
  liftLibrary,
  liftSourceByCategory,
  onLiftSourceChange,
  exercise,
  onChooseLift,
  onClearLiftSelection,
  recentLifts,
  onApplyRecentLift,
  onClearRecentLiftSelection,
}: {
  styles: any;
  theme: any;
  liftLibraryTab: 'popular' | 'recent';
  onLiftLibraryTabChange: (tab: 'popular' | 'recent') => void;
  liftLibrary: { category: string; normal: string[]; machine: string[] }[];
  liftSourceByCategory: Record<string, LiftSource>;
  onLiftSourceChange: (category: string, source: LiftSource) => void;
  exercise: string;
  onChooseLift: (name: string) => void;
  onClearLiftSelection: () => void;
  recentLifts: Workout[];
  onApplyRecentLift: (workout: Workout) => void;
  onClearRecentLiftSelection: () => void;
}) {
  return (
    <View style={styles.liftLibraryBox}>
      <View style={styles.liftLibrarySubTabs}>
        {(
          [
            { key: 'popular' as const, label: 'Popular Lifts' },
            { key: 'recent' as const, label: 'Recent Lifts' },
          ] as const
        ).map((tab) => (
          <TouchableOpacity
            key={tab.key}
            style={[styles.liftLibrarySubTab, liftLibraryTab === tab.key && styles.liftLibrarySubTabActive]}
            onPress={() => {
              tapHaptic();
              onLiftLibraryTabChange(tab.key);
            }}
          >
            <Text style={[styles.liftLibrarySubTabText, liftLibraryTab === tab.key && styles.liftLibrarySubTabTextActive]}>{tab.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {liftLibraryTab === 'popular' ? (
        <>
          <Text style={styles.libraryHint}>Choose Normal Or Machine Lifts</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.liftCategoryRow}>
            {liftLibrary.map((group) => {
              const source = liftSourceByCategory[group.category] || 'normal';
              const items = group[source];
              return (
                <View key={group.category} style={styles.liftCategoryCard}>
                  <View style={styles.liftCategoryHeader}>
                    <Text style={styles.liftCategoryTitle}>{group.category}</Text>
                    <View style={styles.liftSourceToggle}>
                      {(['normal', 'machine'] as LiftSource[]).map((option) => (
                        <TouchableOpacity
                          key={`${group.category}-${option}`}
                          style={[styles.liftSourceButton, source === option && styles.liftSourceButtonActive]}
                          onPress={() => {
                            tapHaptic();
                            onLiftSourceChange(group.category, option);
                          }}
                        >
                          <Text style={[styles.liftSourceText, source === option && styles.liftSourceTextActive]}>{option === 'normal' ? 'Normal' : 'Machine'}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                  <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false} style={styles.liftOptionScroll} contentContainerStyle={styles.liftOptionList}>
                    {items.map((name) => (
                      <TouchableOpacity key={`${group.category}-${source}-${name}`} style={[styles.liftOptionRow, exercise === name && styles.liftOptionActive]} onPress={() => onChooseLift(name)}>
                        <Text style={[styles.liftOptionText, exercise === name && styles.liftOptionTextActive]}>{name}</Text>
                        {exercise === name && <LiftSelectionClear onPress={onClearLiftSelection} styles={styles} />}
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              );
            })}
          </ScrollView>
        </>
      ) : (
        <>
          <Text style={styles.libraryHint}>Tap a lift to fill sets, reps, and weight</Text>
          <View style={styles.liftRecentPanel}>
            {recentLifts.length === 0 ? (
              <View style={styles.liftRecentEmpty}>
                <Ionicons name="time-outline" size={22} color={theme.red} />
                <Text style={styles.liftRecentEmptyText}>Your recent lifts will show up here after you log a few sessions.</Text>
              </View>
            ) : (
              <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false} style={styles.liftOptionScroll} contentContainerStyle={styles.liftOptionList}>
                {recentLifts.map((workout, idx) => {
                  const name = workout.exercise || 'Lift';
                  const active = exercise.trim().toLowerCase() === name.trim().toLowerCase();
                  return (
                    <TouchableOpacity key={`recent-lift-${workout.date}-${idx}`} style={[styles.liftOptionRow, active && styles.liftOptionActive]} onPress={() => onApplyRecentLift(workout)}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.liftOptionText, active && styles.liftOptionTextActive]}>{name}</Text>
                        <Text style={[styles.liftRecentMeta, active && styles.liftOptionTextActive]}>{workoutSub(workout)}</Text>
                      </View>
                      {active && <LiftSelectionClear onPress={onClearRecentLiftSelection} styles={styles} />}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </>
      )}
    </View>
  );
}

function LiveRestPicker({
  selectedSeconds,
  onSelect,
  styles,
  theme,
  accent = theme.red,
  label = 'REST TIME',
  variant = 'session',
}: {
  selectedSeconds: number;
  onSelect: (seconds: number) => void;
  styles: any;
  theme: any;
  accent?: string;
  label?: string;
  variant?: 'builder' | 'session';
}) {
  return (
    <View style={variant === 'builder' ? styles.liveRestPickerWrapBuilder : styles.liveRestPickerWrap}>
      <Text style={styles.liveRestPickerLabel}>{label}</Text>
      <View style={styles.liveRestPickerRow}>
        {LIVE_REST_OPTIONS.map((option) => {
          const active = selectedSeconds === option.seconds;
          return (
            <TouchableOpacity
              key={option.seconds}
              style={[
                styles.liveRestPickerChip,
                active && { backgroundColor: accent, borderColor: accent },
              ]}
              onPress={() => {
                tapHaptic();
                onSelect(option.seconds);
              }}
            >
              <Text style={[styles.liveRestPickerChipText, active && styles.liveRestPickerChipTextActive]}>
                {option.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

function LiftSelectionClear({ onPress, styles }: { onPress: () => void; styles: any }) {
  return (
    <TouchableOpacity
      style={styles.liftClearButton}
      onPress={(e) => {
        e.stopPropagation?.();
        onPress();
      }}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      accessibilityLabel="Clear lift selection"
    >
      <Ionicons name="close" size={17} color="white" />
    </TouchableOpacity>
  );
}

function AutofillChip({ workout, onPress, favorite, styles, theme, unit }: { workout: Workout; onPress: () => void; favorite?: boolean; styles: any; theme: any; unit: string }) { return <TouchableOpacity style={styles.autofillChip} onPress={onPress}><View style={styles.chipIcon}><WorkoutIcon type={workout.type} size={18} color={theme.red} /></View><Text style={styles.templateTitle}>{workoutTitle(workout)}</Text><Text style={styles.templateSub}>{workoutSub(workout, unit)}</Text>{favorite && <Ionicons name="star" size={14} color={theme.red} />}</TouchableOpacity>; }
function ScheduleRow({ item, onDelete, styles, theme }: { item: ScheduledWorkout; onDelete: () => void; styles: any; theme: any }) { return <View style={styles.scheduleRow}><View style={styles.scheduleIcon}><WorkoutIcon type={item.type} size={18} color={theme.red} /></View><View style={{ flex: 1 }}><Text style={styles.scheduleTitle}>{item.day} • {item.title}</Text><Text style={styles.scheduleSub}>{item.type === 'run' ? `${item.cardioType || 'Cardio'} • ${item.distance} mi • ${item.time}` : `${item.sets || 0}x${item.reps || 0}${item.weight ? ` @ ${item.weight} lb` : ''}`}</Text></View><TouchableOpacity onPress={onDelete}><Ionicons name="close-circle" size={22} color={theme.muted} /></TouchableOpacity></View>; }
function HistoryCard({ workout, favorite, onPress, onShare, onFavorite, onEdit, onDelete, styles, theme, unit }: { workout: Workout; favorite: boolean; onPress: () => void; onShare: () => void; onFavorite: () => void; onEdit: () => void; onDelete: () => void; styles: any; theme: any; unit: string }) {
  const liveLifts = workout.liveSessionLifts ?? [];
  const isLiveSession = workout.liveSession && liveLifts.length > 0;
  const accent = workout.type === 'run' ? theme.cougarBlue : theme.red;
  return (
    <View style={[styles.historyCard, isLiveSession && styles.historyCardLive]}>
      <TouchableOpacity
        style={isLiveSession ? styles.historyCardTop : styles.historyCardRow}
        onPress={onPress}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel={`View details for ${workoutTitle(workout)}`}
      >
        <View style={styles.historyIcon}><WorkoutIcon type={workout.type} color={accent} /></View>
        <View style={styles.historyMiddle}>
          <Text style={styles.historyTitle}>{workoutTitle(workout)}</Text>
          <Text style={styles.historySub}>{new Date(workout.date).toLocaleDateString()} • {workoutSub(workout, unit)}</Text>
          <Text style={styles.historyTapHint}>Tap For Details</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.muted} />
      </TouchableOpacity>
      <View style={styles.historyActions}>
        <TouchableOpacity style={styles.circleButton} onPress={onShare} accessibilityLabel="Share workout">
          <Ionicons name="share-outline" size={18} color={accent} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.circleButton} onPress={onFavorite}><Ionicons name={favorite ? 'star' : 'star-outline'} size={18} color={theme.red} /></TouchableOpacity>
        <TouchableOpacity style={styles.actionButton} onPress={onEdit}><Text style={styles.actionText}>Edit</Text></TouchableOpacity>
        <TouchableOpacity style={[styles.actionButton, styles.deleteButton]} onPress={onDelete}><Text style={styles.deleteText}>Del</Text></TouchableOpacity>
      </View>
      {isLiveSession && (
        <TouchableOpacity onPress={onPress} activeOpacity={0.85}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.historyLiftScrollFull}
            contentContainerStyle={styles.historyLiftScroll}
          >
            {liveLifts.map((lift, index) => (
              <View key={`${lift.exercise}-${index}`} style={styles.historyLiftChip}>
                <Text style={styles.historyLiftChipTitle} numberOfLines={2}>{lift.exercise}</Text>
                <Text style={styles.historyLiftChipMeta}>{lift.sets}x{lift.reps}{lift.weight ? ` @ ${lift.weight} lb` : ''}</Text>
              </View>
            ))}
          </ScrollView>
        </TouchableOpacity>
      )}
    </View>
  );
}

const makeStyles = (theme: any) => {
  return StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.bg },
  container: { flex: 1, backgroundColor: 'transparent' }, content: { paddingHorizontal: 20 }, label: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '900', letterSpacing: 3, marginBottom: 10, textTransform: 'uppercase' }, title: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(42), lineHeight: typeLine(46), fontWeight: '900', marginBottom: 22, textTransform: 'uppercase', letterSpacing: -1, textShadowColor: theme.mode === 'dark' ? 'rgba(255,56,92,0.22)' : 'rgba(200,16,46,0.10)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 10 },
  modeSelector: { flexDirection: 'row', backgroundColor: theme.card2, borderRadius: 22, padding: 6, marginBottom: 16, borderWidth: 1.25, borderColor: theme.border2, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.40 : 0.10, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 6 }, modeButton: { flex: 1, paddingVertical: 14, borderRadius: 17, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 }, activeMode: { backgroundColor: theme.red }, modeText: { color: theme.muted, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(15) }, activeModeText: { color: 'white' },
  aiCard: { backgroundColor: theme.mode === 'dark' ? '#24101E' : theme.field2, borderRadius: 34, padding: 18, borderWidth: 1.5, borderColor: theme.border, marginBottom: 16, flexDirection: 'row', alignItems: 'center', gap: 12, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.36 : 0.22, shadowRadius: 24 }, aiIcon: { width: 46, height: 46, borderRadius: 17, backgroundColor: theme.softRed, alignItems: 'center', justifyContent: 'center' }, aiTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(18), fontWeight: '900', marginTop: 2 }, aiSub: { color: theme.mode === 'cream' ? theme.red : theme.muted, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '700', marginTop: 4 }, useButton: { backgroundColor: theme.red, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14 }, useButtonText: { color: 'white', fontFamily: fontSport, fontWeight: '900' },
  coachCard: { backgroundColor: theme.mode === 'dark' ? '#101826' : theme.card2, borderTopLeftRadius: 36, borderTopRightRadius: 20, borderBottomLeftRadius: 24, borderBottomRightRadius: 40, padding: 18, borderWidth: 1.25, borderColor: theme.border2, marginBottom: 16, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.52 : 0.14, shadowRadius: 28, shadowOffset: { width: 0, height: 16 }, elevation: 10 }, coachHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }, coachTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(17), fontWeight: '900', marginTop: -6, marginBottom: 6 }, messageBubble: { alignSelf: 'flex-start', maxWidth: '92%', backgroundColor: theme.field2, borderRadius: 18, padding: 12, marginTop: 8, borderWidth: 1, borderColor: theme.border2 }, userBubble: { alignSelf: 'flex-end', backgroundColor: theme.red }, messageText: { color: theme.text, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '700', lineHeight: typeLine(19) }, userMessageText: { color: 'white' }, coachCollapseButton: { width: 38, height: 38, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.softRed, borderWidth: 1.25, borderColor: theme.border2 }, coachCollapsedPreview: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: theme.field2, borderRadius: 18, padding: 12, borderWidth: 1.25, borderColor: theme.border2 }, coachPreviewText: { flex: 1, color: theme.text, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '800', lineHeight: typeLine(19) }, coachInputRow: { flexDirection: 'row', gap: 10, marginTop: 12, alignItems: 'center' }, coachInput: { flex: 1, backgroundColor: theme.field2, borderRadius: 18, padding: 14, color: theme.text, fontWeight: '800', borderWidth: 1.25, borderColor: theme.border2 }, sendButton: { width: 48, height: 48, borderRadius: 18, backgroundColor: theme.red, alignItems: 'center', justifyContent: 'center' }, sendButtonDisabled: { opacity: 0.55 }, promptRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }, promptChip: { backgroundColor: theme.softGold, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 11, borderWidth: 1, borderColor: theme.border2 }, promptText: { color: theme.mode === 'dark' ? theme.text : theme.maroon, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(12) }, toolTabs: { flexDirection: 'row', backgroundColor: theme.field2, padding: 5, borderRadius: 18, marginBottom: 14, borderWidth: 1.25, borderColor: theme.border2 }, toolTab: { flex: 1, paddingVertical: 10, borderRadius: 14, alignItems: 'center' }, toolTabActive: { backgroundColor: theme.red }, toolTabText: { color: theme.muted, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(12), textTransform: 'capitalize' }, toolTabTextActive: { color: 'white' },
  card: { backgroundColor: theme.card2, borderRadius: 26, padding: 18, borderWidth: 1.25, borderColor: theme.border2, marginBottom: 16, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.42 : 0.12, shadowRadius: 24, shadowOffset: { width: 0, height: 14 }, elevation: 8 }, formCard: { backgroundColor: theme.mode === 'dark' ? theme.card2 : theme.card2, borderTopLeftRadius: 28, borderTopRightRadius: 44, borderBottomLeftRadius: 42, borderBottomRightRadius: 24, padding: 20, borderWidth: 1.25, borderColor: theme.border2, marginBottom: 18, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.46 : 0.14, shadowRadius: 26, shadowOffset: { width: 0, height: 16 }, elevation: 9 }, cardTitle: { color: theme.mode === 'cream' ? theme.red : theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900', letterSpacing: 2, marginBottom: 14 }, emptyLine: { color: theme.muted, fontFamily: fontSport, fontWeight: '700', lineHeight: typeLine(20) },
  templateRow: { gap: 10, paddingRight: 4 }, templateChip: { width: 150, backgroundColor: theme.field2, borderRadius: 20, padding: 14, borderWidth: 1.25, borderColor: theme.border2 }, autofillChip: { width: 170, backgroundColor: theme.field2, borderRadius: 20, padding: 14, borderWidth: 1.25, borderColor: theme.border2, minHeight: 106 }, chipIcon: { width: 32, height: 32, borderRadius: 12, backgroundColor: theme.card2, alignItems: 'center', justifyContent: 'center', marginBottom: 8, borderWidth: 1, borderColor: theme.border2 }, templateTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(15), fontWeight: '900' }, templateSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '700', marginTop: 5 },
  input: { fontFamily: fontSport, backgroundColor: theme.field2, borderRadius: 18, padding: 16, color: theme.text, fontSize: typeSize(16), fontWeight: '800', marginBottom: 12, borderWidth: 1.25, borderColor: theme.border2 }, inputRow: { flexDirection: 'row', gap: 12 }, smallInput: { flex: 1 }, buttonRow: { flexDirection: 'row', alignItems: 'center', width: '100%', gap: 10 },
  iconAction: { width: 56, height: 56, borderRadius: 20, backgroundColor: theme.field2, alignItems: 'center', justifyContent: 'center', borderWidth: 1.25, borderColor: theme.border2, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.40 : 0.10, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 6 },
  saveButton: { flex: 1, backgroundColor: theme.red, borderRadius: 22, paddingVertical: 17, marginTop: 2, shadowColor: theme.red, shadowOpacity: theme.mode === 'dark' ? 0.46 : 0.24, shadowRadius: 28, shadowOffset: { width: 0, height: 14 }, elevation: 10 },
  saveButtonInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, width: '100%' },
  savePlayIconWrap: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  savePlayIcon: { marginLeft: 2 },
  saveButtonText: { color: 'white', fontFamily: fontSport, fontWeight: '900', letterSpacing: 1, textAlign: 'center' },
  runSaveButtonInner: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  cardioSaveStack: { width: '100%', alignSelf: 'stretch', alignItems: 'stretch', gap: 10, marginTop: 2 }, runSaveButtonWide: { width: '100%', minHeight: 56, backgroundColor: theme.red, borderRadius: 22, paddingVertical: 17, shadowColor: theme.red, shadowOpacity: theme.mode === 'dark' ? 0.46 : 0.24, shadowRadius: 28, shadowOffset: { width: 0, height: 14 }, elevation: 10 }, runIconAction: { alignSelf: 'center', width: 56, height: 56, borderRadius: 20, backgroundColor: theme.field2, alignItems: 'center', justifyContent: 'center', borderWidth: 1.25, borderColor: theme.border2, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.40 : 0.10, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 6 },
  cancelButton: { alignItems: 'center', paddingTop: 14 }, cancelText: { color: theme.muted, fontFamily: fontSport, fontWeight: '900' },
  smartFill: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: theme.field2, borderRadius: 16, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: theme.border }, smartFillText: { color: theme.text, fontFamily: fontSport, fontWeight: '800', flex: 1 }, overloadBox: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: theme.field2, borderRadius: 16, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: theme.border }, overloadSoft: { opacity: 0.8 }, overloadText: { color: theme.text, fontFamily: fontSport, fontWeight: '900', flex: 1 }, timerBox: { backgroundColor: theme.mode === 'dark' ? '#101014' : theme.card2, borderRadius: 22, padding: 16, borderWidth: 1.5, borderColor: theme.border, marginBottom: 14 }, timerTitle: { color: theme.muted, fontFamily: fontSport, fontWeight: '900', letterSpacing: 1 }, timerDigits: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(38), fontWeight: '900', marginVertical: 8 }, timerButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, timerChip: { backgroundColor: theme.field, borderRadius: 14, paddingVertical: 9, paddingHorizontal: 12 }, timerChipText: { color: theme.text, fontFamily: fontSport, fontWeight: '900' }, cardioTimerBox: { backgroundColor: theme.mode === 'dark' ? '#101826' : theme.field2, borderTopLeftRadius: 40, borderTopRightRadius: 22, borderBottomLeftRadius: 24, borderBottomRightRadius: 40, padding: 20, borderWidth: 1.5, borderColor: theme.border, marginBottom: 14, alignItems: 'stretch' }, cardioTimerTitle: { color: theme.muted, fontFamily: fontSport, fontWeight: '900', letterSpacing: 1.5, textAlign: 'center', marginBottom: 12 }, cardioClockTabs: { flexDirection: 'row', backgroundColor: theme.card2, padding: 4, borderRadius: 16, marginBottom: 14, borderWidth: 1.25, borderColor: theme.border2 }, cardioClockTab: { flex: 1, paddingVertical: 9, borderRadius: 12, alignItems: 'center' }, cardioClockTabActive: { backgroundColor: theme.red }, cardioClockTabText: { color: theme.muted, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(12) }, cardioClockTabTextActive: { color: 'white' }, cardioTimerDigits: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(44), fontWeight: '900', marginVertical: 10, textAlign: 'center', alignSelf: 'center' }, cardioTimerPreset: { color: theme.muted, fontFamily: fontSport, fontWeight: '900', letterSpacing: 1.2, textAlign: 'center', marginBottom: 12 }, durationWheelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 8 }, durationWheelColumn: { width: 88, alignItems: 'center' }, durationWheelLabel: { color: theme.muted, fontFamily: fontSport, fontWeight: '900', letterSpacing: 1.5, fontSize: typeSize(11), marginBottom: 8 }, durationWheelFrame: { width: 88, height: WHEEL_ITEM_HEIGHT * 5, borderRadius: 18, overflow: 'hidden', backgroundColor: theme.card2, borderWidth: 1.25, borderColor: theme.border2 }, durationWheelHighlight: { position: 'absolute', top: WHEEL_ITEM_HEIGHT * 2, left: 6, right: 6, height: WHEEL_ITEM_HEIGHT, borderRadius: 12, borderWidth: 1.25, borderColor: theme.red, backgroundColor: theme.mode === 'dark' ? 'rgba(255,56,92,0.14)' : 'rgba(200,16,46,0.08)', zIndex: 1 }, durationWheelItem: { height: WHEEL_ITEM_HEIGHT, alignItems: 'center', justifyContent: 'center' }, durationWheelItemText: { color: theme.muted, fontFamily: fontTitle, fontSize: typeSize(24), fontWeight: '900' }, durationWheelItemTextActive: { color: theme.text, fontSize: typeSize(30) }, durationWheelColon: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(34), fontWeight: '900', marginTop: 24 }, cardioStartButton: { backgroundColor: theme.red, borderRadius: 20, paddingVertical: 15, paddingHorizontal: 28, alignSelf: 'center', minWidth: 190, alignItems: 'center', justifyContent: 'center', marginTop: 4 }, cardioStartButtonText: { color: 'white', fontFamily: fontSport, fontWeight: '900', letterSpacing: 1, textAlign: 'center' }, cardioTypeWrap: { marginBottom: 14 }, cardioTypeRow: { gap: 10, paddingTop: 10, paddingBottom: 4 }, cardioTypeChip: { width: 142, backgroundColor: theme.field, borderRadius: 18, padding: 12, borderWidth: 1.5, borderColor: theme.border }, cardioTypeActive: { backgroundColor: theme.red, borderColor: theme.red }, cardioTypeText: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(14), fontWeight: '900', marginTop: 8 }, cardioTypeTextActive: { color: 'white' },   cardioTypeSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(11), fontWeight: '800', marginTop: 3 },
  liftModeRow: { flexDirection: 'row', gap: 10, marginBottom: 18 }, liftModeTile: { flex: 1 }, liftModeBlock: { flex: 1, minHeight: 168, padding: 16, borderWidth: 1.5, borderColor: theme.border2, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.34 : 0.14, shadowRadius: 22, shadowOffset: { width: 0, height: 12 }, elevation: 8 }, liftModeBlockLog: { backgroundColor: theme.mode === 'dark' ? '#101014' : theme.card2, borderTopLeftRadius: 40, borderTopRightRadius: 18, borderBottomLeftRadius: 22, borderBottomRightRadius: 36 }, liftModeBlockLive: { backgroundColor: theme.mode === 'dark' ? '#24101E' : theme.field2, borderTopLeftRadius: 18, borderTopRightRadius: 40, borderBottomLeftRadius: 36, borderBottomRightRadius: 22 }, liftModeBlockActive: { borderColor: theme.red, borderWidth: 2.5, shadowColor: theme.red, shadowOpacity: theme.mode === 'dark' ? 0.42 : 0.22 }, cardioModeBlockLog: { backgroundColor: theme.mode === 'dark' ? '#101014' : theme.card2, borderTopLeftRadius: 40, borderTopRightRadius: 18, borderBottomLeftRadius: 22, borderBottomRightRadius: 36 }, cardioModeBlockLive: { backgroundColor: theme.mode === 'dark' ? '#101826' : 'rgba(117, 178, 221, 0.14)', borderTopLeftRadius: 18, borderTopRightRadius: 40, borderBottomLeftRadius: 36, borderBottomRightRadius: 22 }, cardioModeBlockActive: { borderColor: theme.cougarBlue, borderWidth: 2.5, shadowColor: theme.cougarBlue, shadowOpacity: theme.mode === 'dark' ? 0.38 : 0.2 }, cardioModeBlockIconLog: { backgroundColor: theme.mode === 'dark' ? '#2A2A34' : 'rgba(117, 178, 221, 0.18)', borderWidth: 1.25, borderColor: theme.border2 }, cardioModeBlockIconLive: { backgroundColor: theme.cougarBlue }, cardioModeBlockKickerLive: { color: theme.cougarBlue }, liftModeBlockIcon: { width: 46, height: 46, borderRadius: 17, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }, liftModeBlockIconLog: { backgroundColor: theme.mode === 'dark' ? '#2A2A34' : theme.softRed, borderWidth: 1.25, borderColor: theme.border2 }, liftModeBlockIconLive: { backgroundColor: theme.red }, liftModeBlockKicker: { color: theme.muted, fontFamily: fontSport, fontWeight: '900', letterSpacing: 2, fontSize: typeSize(10), marginBottom: 6 }, liftModeBlockKickerLive: { color: theme.red }, liftModeBlockTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(17), fontWeight: '900', lineHeight: typeLine(20), marginBottom: 8, includeFontPadding: false }, liftModeBlockSub: { color: theme.muted, fontFamily: fontSport, fontWeight: '700', fontSize: typeSize(11), lineHeight: typeLine(16) }, liftLivePanel: { marginTop: 2 }, cardioLivePanel: { marginTop: 2 },
  liftLibraryBox: { backgroundColor: theme.mode === 'dark' ? '#101014' : theme.card2, borderRadius: 22, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12, borderWidth: 1.5, borderColor: theme.border, marginBottom: 10 }, liftLibrarySubTabs: { flexDirection: 'row', backgroundColor: theme.field2, padding: 4, borderRadius: 16, marginBottom: 8, borderWidth: 1.25, borderColor: theme.border2 }, liftLibrarySubTab: { flex: 1, paddingVertical: 8, borderRadius: 12, alignItems: 'center' }, liftLibrarySubTabActive: { backgroundColor: theme.red }, liftLibrarySubTabText: { color: theme.muted, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(11), textAlign: 'center' }, liftLibrarySubTabTextActive: { color: 'white' }, liftRecentPanel: { minHeight: 268, backgroundColor: theme.mode === 'dark' ? '#23243A' : theme.field2, borderTopLeftRadius: 30, borderTopRightRadius: 18, borderBottomLeftRadius: 20, borderBottomRightRadius: 36, padding: 12, borderWidth: 1.5, borderColor: theme.border }, liftRecentEmpty: { flex: 1, minHeight: 224, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, gap: 10 }, liftRecentEmptyText: { color: theme.muted, fontFamily: fontSport, fontWeight: '700', fontSize: typeSize(13), textAlign: 'center', lineHeight: typeLine(20) }, liftRecentMeta: { color: theme.muted, fontFamily: fontSport, fontWeight: '700', fontSize: typeSize(11), marginTop: 3 }, libraryHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 10 }, libraryHint: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(11), fontWeight: '800', marginBottom: 6 }, liftCategoryRow: { gap: 12, paddingRight: 4 }, liftCategoryCard: { width: 260, height: 268, backgroundColor: theme.mode === 'dark' ? '#23243A' : theme.field2, borderTopLeftRadius: 30, borderTopRightRadius: 18, borderBottomLeftRadius: 20, borderBottomRightRadius: 36, padding: 12, borderWidth: 1.5, borderColor: theme.border }, liftCategoryHeader: { marginBottom: 10 }, liftCategoryTitle: { color: theme.red, fontFamily: fontSport, fontWeight: '900', letterSpacing: 1, marginBottom: 9, textTransform: 'uppercase' }, liftSourceToggle: { flexDirection: 'row', backgroundColor: theme.card, borderRadius: 999, padding: 4, borderWidth: 1.5, borderColor: theme.border }, liftSourceButton: { flex: 1, borderRadius: 999, paddingVertical: 8, alignItems: 'center' }, liftSourceButtonActive: { backgroundColor: theme.red }, liftSourceText: { color: theme.muted, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(11), textTransform: 'uppercase' }, liftSourceTextActive: { color: 'white' }, liftOptionScroll: { maxHeight: 190 }, liftOptionList: { gap: 8, paddingBottom: 8 }, liftClearButton: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.18)' }, liftOptionRow: { minHeight: 42, borderRadius: 15, backgroundColor: theme.card, borderWidth: 1.5, borderColor: theme.border, paddingHorizontal: 12, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, liftOptionActive: { backgroundColor: theme.red, borderColor: theme.red }, liftOptionText: { color: theme.text, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(12), flex: 1 }, liftOptionTextActive: { color: 'white' }, liftChipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, liftChip: { backgroundColor: theme.card, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 10, borderWidth: 1.5, borderColor: theme.border }, liftChipActive: { backgroundColor: theme.red, borderColor: theme.red }, liftChipText: { color: theme.text, fontFamily: fontSport, fontWeight: '800', fontSize: typeSize(12) }, liftChipTextActive: { color: 'white' }, stepperRow: { flexDirection: 'row', gap: 12, marginBottom: 12 }, stepperCard: { backgroundColor: theme.mode === 'dark' ? '#211B30' : theme.field2,  flex: 1, borderRadius: 20, padding: 12, borderWidth: 1.5, borderColor: theme.border }, stepperLabel: { color: theme.red, fontFamily: fontSport, fontWeight: '900', letterSpacing: 1, fontSize: typeSize(12), marginBottom: 10, textAlign: 'center' }, stepperControls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, stepperButton: { width: 36, height: 36, borderRadius: 14, backgroundColor: theme.card, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: theme.border }, stepperButtonActive: { width: 36, height: 36, borderRadius: 14, backgroundColor: theme.red, alignItems: 'center', justifyContent: 'center' }, stepperValue: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(30), fontWeight: '900', minWidth: 42, textAlign: 'center' },
  scheduleCard: { backgroundColor: theme.mode === 'dark' ? '#111114' : theme.card2, borderRadius: 28, padding: 18, borderWidth: 1.5, borderColor: theme.border, marginBottom: 18 }, dayRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }, dayChip: { paddingVertical: 9, paddingHorizontal: 12, borderRadius: 14, backgroundColor: theme.field, borderWidth: 1.5, borderColor: theme.border }, dayChipActive: { backgroundColor: theme.red }, dayChipText: { color: theme.muted, fontFamily: fontSport, fontWeight: '900' }, dayChipTextActive: { color: 'white' }, scheduleButton: { backgroundColor: theme.text, borderRadius: 18, paddingVertical: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, marginBottom: 12 }, scheduleButtonText: { color: theme.mode === 'dark' ? '#111114' : 'white', fontFamily: fontSport, fontWeight: '900' }, scheduleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: theme.card, padding: 12, borderRadius: 18, marginBottom: 8, borderWidth: 1.5, borderColor: theme.border }, scheduleIcon: { width: 38, height: 38, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.field }, scheduleTitle: { color: theme.text, fontFamily: fontTitle, fontWeight: '900' }, scheduleSub: { color: theme.muted, fontFamily: fontSport, fontWeight: '700', marginTop: 3 },
  recentHistorySection: { marginBottom: 16 }, recentHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }, recentHistoryList: { maxHeight: 400 }, recentHistoryListContent: { paddingBottom: 8 }, sectionTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(16), fontWeight: '900', letterSpacing: 2 }, countText: { color: theme.red, fontFamily: fontSport, fontWeight: '900' }, emptyCard: { backgroundColor: theme.card, borderRadius: 30, padding: 24, alignItems: 'center', borderWidth: 1.5, borderColor: theme.border, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.34 : 0.12, shadowRadius: 22, shadowOffset: { width: 0, height: 14 }, elevation: 6 }, emptyTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(21), fontWeight: '900', marginTop: 12, marginBottom: 6, textTransform: 'uppercase' }, emptyText: { color: theme.muted, fontFamily: fontSport, textAlign: 'center', fontWeight: '700', lineHeight: typeLine(20) },

  liveBuilderBox: { backgroundColor: theme.mode === 'dark' ? '#101014' : theme.card2, borderRadius: 22, padding: 16, borderWidth: 1.5, borderColor: theme.border, marginTop: 18, marginBottom: 18 },
  addToStackButton: { backgroundColor: theme.red, borderRadius: 999, paddingVertical: 9, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 5 },
  addToStackText: { color: 'white', fontFamily: fontSport, fontWeight: '900', letterSpacing: 1, fontSize: typeSize(12) },
  emptyStackBox: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: theme.card, borderRadius: 16, padding: 12, borderWidth: 1.5, borderColor: theme.border },
  emptyStackText: { color: theme.muted, fontFamily: fontSport, fontWeight: '800', flex: 1 },
  liveStackRow: { gap: 10, paddingVertical: 6, paddingRight: 4 },
  liveStackCard: { transform: [{ rotate: '-0.4deg' }],  shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.34 : 0.16, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 10, width: 160, minHeight: 138, backgroundColor: theme.mode === 'dark' ? '#171827' : theme.card, borderTopLeftRadius: 24, borderTopRightRadius: 14, borderBottomLeftRadius: 16, borderBottomRightRadius: 28, padding: 13, borderWidth: 1.5, borderColor: theme.border, position: 'relative' },
  stackNumber: { width: 28, height: 28, borderRadius: 12, backgroundColor: theme.red, alignItems: 'center', justifyContent: 'center', marginBottom: 9 },
  stackNumberText: { color: 'white', fontFamily: fontTitle, fontWeight: '900' },
  liveStackName: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(18), fontWeight: '900', textTransform: 'uppercase', lineHeight: typeLine(20) },
  liveStackMeta: { color: theme.muted, fontFamily: fontSport, fontWeight: '800', marginTop: 5, fontSize: typeSize(12) },
  removeStackButton: { position: 'absolute', right: 10, top: 10, width: 28, height: 28, borderRadius: 12, backgroundColor: theme.field, alignItems: 'center', justifyContent: 'center' },
  clearStackButton: { alignSelf: 'flex-end', marginTop: 8, paddingVertical: 8, paddingHorizontal: 10 },
  clearStackText: { color: theme.red, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(12), letterSpacing: 1 },
  clearStackTextCardio: { color: theme.cougarBlue, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(12), letterSpacing: 1 },
  liveCardioPresetRow: { marginBottom: 12 },
  liveCardioPresetScroll: { gap: 10, paddingRight: 4 },
  liveCardioPresetChip: { width: 132, backgroundColor: theme.mode === 'dark' ? '#101826' : theme.field2, borderRadius: 18, padding: 12, borderWidth: 1.5, borderColor: theme.border2 },
  liveCardioPresetTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(14), fontWeight: '900' },
  liveCardioPresetSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(11), fontWeight: '800', marginTop: 4 },
  intervalDistanceInput: { fontFamily: fontTitle, fontSize: typeSize(28), fontWeight: '900', color: theme.text, textAlign: 'center', paddingVertical: 4 },
  addToStackWideButtonCardio: { borderWidth: 1, borderColor: theme.cougarBlue, borderRadius: 18, paddingVertical: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, backgroundColor: theme.mode === 'dark' ? 'rgba(117, 178, 221, 0.12)' : 'rgba(117, 178, 221, 0.14)', marginTop: 4, marginBottom: 18 },
  addToStackWideTextCardio: { color: theme.cougarBlue, fontWeight: '900', letterSpacing: 1 },
  liveBuilderBoxCardio: { backgroundColor: theme.mode === 'dark' ? '#101826' : theme.field2, borderRadius: 22, padding: 16, borderWidth: 1.5, borderColor: theme.border2, marginBottom: 18 },
  liveCardioStackTitle: { color: theme.cougarBlue, fontFamily: fontSport, fontWeight: '900', letterSpacing: 1 },
  liveStackCardCardio: { transform: [{ rotate: '0.35deg' }], shadowColor: theme.cougarBlue, shadowOpacity: theme.mode === 'dark' ? 0.28 : 0.14, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 10, width: 168, minHeight: 148, backgroundColor: theme.mode === 'dark' ? '#101826' : theme.card, borderTopLeftRadius: 24, borderTopRightRadius: 14, borderBottomLeftRadius: 16, borderBottomRightRadius: 28, padding: 13, borderWidth: 1.5, borderColor: theme.border2, position: 'relative' },
  stackNumberCardio: { width: 28, height: 28, borderRadius: 12, backgroundColor: theme.cougarBlue, alignItems: 'center', justifyContent: 'center', marginBottom: 9 },
  saveButtonCardio: { flex: 1, backgroundColor: theme.cougarBlue, borderRadius: 22, paddingVertical: 17, marginTop: 2, shadowColor: theme.cougarBlue, shadowOpacity: theme.mode === 'dark' ? 0.36 : 0.24, shadowRadius: 28, shadowOffset: { width: 0, height: 14 }, elevation: 10 },
  liveCardioKicker: { color: theme.cougarBlue, fontFamily: fontSport, fontWeight: '900', letterSpacing: 3, fontSize: typeSize(12) },
  livePercentCardio: { color: theme.cougarBlue, fontFamily: fontSport, fontWeight: '900' },
  liveProgressTrackCardio: { height: 12, backgroundColor: theme.field2, borderRadius: 99, overflow: 'hidden', marginBottom: 20, borderWidth: 1, borderColor: theme.border2 },
  liveProgressFillCardio: { height: '100%', backgroundColor: theme.cougarBlue, borderRadius: 99 },
  liveMainCardCardio: { flexShrink: 0, backgroundColor: theme.mode === 'dark' ? '#0D0E14' : theme.card2, borderRadius: 38, padding: 24, borderWidth: 1.25, borderColor: theme.border2, alignItems: 'center', justifyContent: 'center', shadowColor: theme.cougarBlue, shadowOpacity: theme.mode === 'dark' ? 0.32 : 0.12, shadowRadius: 34, shadowOffset: { width: 0, height: 20 }, elevation: 14 },
  liveSetPillCardio: { marginTop: 18, backgroundColor: theme.mode === 'dark' ? 'rgba(117, 178, 221, 0.14)' : 'rgba(117, 178, 221, 0.12)', borderRadius: 999, paddingVertical: 10, paddingHorizontal: 18, borderWidth: 1, borderColor: theme.border2 },
  liveSetPillTextCardio: { color: theme.cougarBlue, fontFamily: fontSport, fontWeight: '900' },
  liveCompleteButtonCardio: { marginTop: 20, width: 230, height: 230, borderRadius: 115, backgroundColor: theme.cougarBlue, alignItems: 'center', justifyContent: 'center', shadowColor: theme.cougarBlue, shadowOpacity: theme.mode === 'dark' ? 0.42 : 0.24, shadowRadius: 34, shadowOffset: { width: 0, height: 18 }, elevation: 18 },
  liveStartButtonCardio: { marginTop: 36, width: 230, height: 230, borderRadius: 115, backgroundColor: theme.cougarBlue, alignItems: 'center', justifyContent: 'center', shadowColor: theme.cougarBlue, shadowOpacity: theme.mode === 'dark' ? 0.42 : 0.24, shadowRadius: 34, shadowOffset: { width: 0, height: 18 }, elevation: 18 },
  liveIntervalClockCardio: { alignItems: 'center', marginTop: 16, marginBottom: 4, paddingVertical: 12, paddingHorizontal: 20, borderRadius: 22, backgroundColor: theme.mode === 'dark' ? '#101826' : 'rgba(117, 178, 221, 0.12)', borderWidth: 1.25, borderColor: theme.border2, alignSelf: 'stretch' },
  liveIntervalClockLabel: { color: theme.cougarBlue, fontFamily: fontSport, fontWeight: '900', letterSpacing: 2, fontSize: typeSize(11), marginBottom: 8 },
  liveIntervalClockValue: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(48), fontWeight: '900', lineHeight: typeLine(52) },
  liveIntervalTargetTop: { color: theme.cougarBlue, fontFamily: fontTitle, fontSize: typeSize(28), fontWeight: '900', lineHeight: typeLine(32), marginBottom: 4, letterSpacing: 0.5 },
  liveIntervalClockValueMs: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(40), fontWeight: '900', lineHeight: typeLine(46), fontVariant: ['tabular-nums'] },
  liveSessionTimerValueMs: { fontSize: typeSize(20), fontVariant: ['tabular-nums'] },
  liveIntervalClockSub: { color: theme.muted, fontFamily: fontSport, fontWeight: '800', fontSize: typeSize(12), marginTop: 8, textAlign: 'center', lineHeight: typeLine(17) },
  intervalWorkPickerBox: { backgroundColor: theme.mode === 'dark' ? '#101826' : theme.field2, borderRadius: 22, padding: 16, borderWidth: 1.25, borderColor: theme.border2, marginBottom: 12 }, intervalWorkPickerTitle: { color: theme.cougarBlue, fontFamily: fontSport, fontWeight: '900', letterSpacing: 1.5, fontSize: typeSize(12), marginBottom: 6, textAlign: 'center' }, intervalWorkPickerTotal: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(22), fontWeight: '900', textAlign: 'center', marginTop: 10 },
  liveSessionTimerBarCardio: { backgroundColor: theme.mode === 'dark' ? '#101826' : 'rgba(117, 178, 221, 0.12)', borderColor: theme.border2 },
  liveSessionTimerLabelCardio: { color: theme.cougarBlue },
  liveSkipButtonCardio: { marginTop: 14, backgroundColor: theme.mode === 'dark' ? 'rgba(117, 178, 221, 0.14)' : theme.field2, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 20, borderWidth: 1, borderColor: theme.border2 },
  liveSkipTextCardio: { color: theme.cougarBlue, fontFamily: fontSport, fontWeight: '900' },
  liveQueueCardCardio: { flex: 1, minHeight: 0, marginTop: 18, backgroundColor: theme.mode === 'dark' ? '#0F1016' : theme.card2, borderRadius: 26, padding: 16, borderWidth: 1.25, borderColor: theme.border2, overflow: 'hidden', shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.60 : 0.12, shadowRadius: 24, shadowOffset: { width: 0, height: 14 }, elevation: 10 },
  liveQueueActiveCardio: { backgroundColor: theme.cougarBlue, borderColor: theme.cougarBlue },
  liveQueueNameActiveCardio: { color: 'white' },
  celebrationIconWrapCardio: { backgroundColor: theme.mode === 'dark' ? 'rgba(117, 178, 221, 0.16)' : 'rgba(117, 178, 221, 0.14)', borderColor: theme.border2 },
  modalPrimaryCardio: { backgroundColor: theme.cougarBlue, borderRadius: 20, paddingVertical: 15, paddingHorizontal: 24, alignItems: 'center', alignSelf: 'stretch' },

  liftActionStack: { gap: 14, marginTop: 12 },
  addToStackWideButton: {
    borderWidth: 1,
    borderColor: theme.red,
    borderRadius: 18,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    backgroundColor: theme.softRed,
    marginTop: 0,
    marginBottom: 18,
  },
  addToStackWideText: { color: theme.red, fontWeight: '900', letterSpacing: 1 },
  secondarySaveButton: { flex: 1, height: 56, marginRight: 6, borderRadius: 20, paddingVertical: 0, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1.25, borderColor: theme.border2, backgroundColor: theme.field2 },
  secondarySaveText: { color: theme.text, fontWeight: '900', fontSize: typeSize(12), letterSpacing: 0.5 },
  liveEntryCard: { backgroundColor: theme.mode === 'dark' ? '#24101E' : theme.field2, borderTopLeftRadius: 46, borderTopRightRadius: 24, borderBottomLeftRadius: 26, borderBottomRightRadius: 46, padding: 20, borderWidth: 1.5, borderColor: theme.border, marginBottom: 18, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.42 : 0.26, shadowRadius: 28, shadowOffset: { width: 0, height: 14 }, elevation: 8 }, liveEntryCardCardio: { backgroundColor: theme.mode === 'dark' ? '#101826' : 'rgba(117, 178, 221, 0.14)', borderTopLeftRadius: 46, borderTopRightRadius: 24, borderBottomLeftRadius: 26, borderBottomRightRadius: 46, padding: 20, borderWidth: 1.5, borderColor: theme.border2, marginBottom: 18, shadowColor: theme.cougarBlue, shadowOpacity: theme.mode === 'dark' ? 0.28 : 0.18, shadowRadius: 28, shadowOffset: { width: 0, height: 14 }, elevation: 8 }, liveEntryTop: { flexDirection: 'row', gap: 14, alignItems: 'center' }, liveEntryIcon: { width: 52, height: 52, borderRadius: 19, backgroundColor: theme.red, alignItems: 'center', justifyContent: 'center' }, liveEntryIconCardio: { width: 52, height: 52, borderRadius: 19, backgroundColor: theme.cougarBlue, alignItems: 'center', justifyContent: 'center' }, liveEntryKickerCardio: { color: theme.cougarBlue, fontFamily: fontSport, fontWeight: '900', letterSpacing: 2.5, fontSize: typeSize(12) }, liveEntryTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(25), fontWeight: '900', textTransform: 'uppercase' }, liveEntrySub: { color: theme.muted, fontFamily: fontSport, fontWeight: '800', lineHeight: typeLine(20), marginTop: 4 }, liveStartButton: { backgroundColor: theme.red, borderRadius: 22, paddingVertical: 16, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10 }, liveStartText: { color: 'white', fontFamily: fontSport, fontWeight: '900', letterSpacing: 1 },
  liveScreen: { flex: 1, backgroundColor: 'transparent', padding: 22, paddingTop: 58, paddingBottom: 28 }, liveHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 }, liveCloseButton: { width: 46, height: 46, borderRadius: 18, backgroundColor: theme.mode === 'dark' ? '#0F1016' : theme.card2, alignItems: 'center', justifyContent: 'center', borderWidth: 1.25, borderColor: theme.border2, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.60 : 0.12, shadowRadius: 22, shadowOffset: { width: 0, height: 14 }, elevation: 8 }, liveKicker: { color: theme.red, fontFamily: fontSport, fontWeight: '900', letterSpacing: 3, fontSize: typeSize(12) }, liveHeaderTitle: { color: theme.text, fontFamily: fontTitle, fontWeight: '900', fontSize: typeSize(19), marginTop: 2 }, livePercent: { color: theme.muted, fontFamily: fontSport, fontWeight: '900' }, liveProgressTrack: { height: 12, backgroundColor: theme.field2, borderRadius: 99, overflow: 'hidden', marginBottom: 20, borderWidth: 1, borderColor: theme.border2 }, liveProgressFill: { height: '100%', backgroundColor: theme.red, borderRadius: 99 }, liveMainCard: { flexShrink: 0, backgroundColor: theme.mode === 'dark' ? '#0D0E14' : theme.card2, borderRadius: 38, padding: 24, borderWidth: 1.25, borderColor: theme.border2, alignItems: 'center', justifyContent: 'center', shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.72 : 0.16, shadowRadius: 34, shadowOffset: { width: 0, height: 20 }, elevation: 14 }, liveExerciseCount: { color: theme.muted, fontFamily: fontSport, fontWeight: '900', letterSpacing: 2, marginBottom: 10 }, liveExerciseName: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(44), lineHeight: typeLine(48), fontWeight: '900', textAlign: 'center', textTransform: 'uppercase' }, livePrescription: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(18), fontWeight: '900', marginTop: 10 }, liveSetPill: { marginTop: 18, backgroundColor: theme.field2, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 18, borderWidth: 1, borderColor: theme.border2 }, liveSetPillText: { color: theme.text, fontFamily: fontSport, fontWeight: '900' }, liveCompleteButton: { marginTop: 36, width: 230, height: 230, borderRadius: 115, backgroundColor: theme.red, alignItems: 'center', justifyContent: 'center', shadowColor: theme.red, shadowOpacity: theme.mode === 'dark' ? 0.55 : 0.28, shadowRadius: 34, shadowOffset: { width: 0, height: 18 }, elevation: 18 }, liveCompleteText: { color: 'white', fontFamily: fontSport, fontSize: typeSize(18), fontWeight: '900', letterSpacing: 1, marginTop: 8 }, liveRestBox: { marginTop: 36, width: 230, alignSelf: 'center', alignItems: 'center' }, liveRestBoxCardio: { marginTop: 20 }, liveRestTimeRing: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(52), fontWeight: '900', lineHeight: typeLine(52), textAlign: 'center' }, liveRestLabelRing: { color: theme.muted, fontFamily: fontSport, fontWeight: '900', letterSpacing: 2.5, fontSize: typeSize(11), marginTop: 6, textAlign: 'center' }, liveRestLabel: { color: theme.muted, fontFamily: fontSport, fontWeight: '900', letterSpacing: 3 }, liveRestTime: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(72), fontWeight: '900', marginVertical: 8 }, liveSkipButton: { marginTop: 14, backgroundColor: theme.field2, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 20, borderWidth: 1, borderColor: theme.border2 }, liveSkipText: { color: theme.text, fontFamily: fontSport, fontWeight: '900' }, liveRestPickerWrap: { width: '100%', marginTop: 16, alignSelf: 'stretch' }, liveRestPickerWrapBuilder: { width: '100%', marginTop: 12, marginBottom: 14, alignSelf: 'stretch' }, liveRestPickerLabel: { color: theme.muted, fontFamily: fontSport, fontWeight: '900', letterSpacing: 1.5, fontSize: typeSize(10), textAlign: 'center', marginBottom: 8 }, liveRestPickerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }, liveRestPickerChip: { minWidth: 52, paddingVertical: 9, paddingHorizontal: 10, borderRadius: 14, backgroundColor: theme.field2, borderWidth: 1.25, borderColor: theme.border2, alignItems: 'center' }, liveRestPickerChipText: { color: theme.text, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(11) }, liveRestPickerChipTextActive: { color: 'white' }, liveQueueCard: { flex: 1, minHeight: 0, marginTop: 18, backgroundColor: theme.mode === 'dark' ? '#0F1016' : theme.card2, borderRadius: 26, padding: 16, borderWidth: 1.25, borderColor: theme.border2, overflow: 'hidden', shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.60 : 0.12, shadowRadius: 24, shadowOffset: { width: 0, height: 14 }, elevation: 10 }, liveQueueScroll: { flex: 1, minHeight: 0 }, liveQueueScrollContent: { paddingBottom: 6 }, liveQueueTitle: { color: theme.muted, fontFamily: fontSport, fontWeight: '900', letterSpacing: 2, marginBottom: 10 }, liveQueueRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 11, paddingHorizontal: 12, borderRadius: 16, backgroundColor: theme.field2, marginBottom: 8, borderWidth: 1, borderColor: theme.border2 }, liveQueueActive: { backgroundColor: theme.red, borderColor: theme.red }, liveQueueName: { color: theme.text, fontFamily: fontSport, fontWeight: '900' }, liveQueueNameActive: { color: 'white' }, liveQueueMeta: { color: theme.muted, fontFamily: fontSport, fontWeight: '900' }, liveSessionTimerBar: { flexShrink: 0, marginTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: theme.mode === 'dark' ? '#171827' : theme.card2, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 16, borderWidth: 1.25, borderColor: theme.border2 }, liveSessionTimerLabel: { color: theme.muted, fontFamily: fontSport, fontWeight: '900', letterSpacing: 1.5, fontSize: typeSize(11) }, liveSessionTimerValue: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(22), fontWeight: '900' }, celebrationCard: { backgroundColor: theme.card2, borderRadius: 34, padding: 26, borderWidth: 1.25, borderColor: theme.border2, alignItems: 'center', shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.50 : 0.14, shadowRadius: 28, shadowOffset: { width: 0, height: 16 }, elevation: 10 }, celebrationIconWrap: { width: 86, height: 86, borderRadius: 30, backgroundColor: theme.softGold, borderWidth: 1.25, borderColor: theme.border2, alignItems: 'center', justifyContent: 'center', shadowColor: theme.red, shadowOpacity: theme.mode === 'dark' ? 0.22 : 0.14, shadowRadius: 18, shadowOffset: { width: 0, height: 12 }, elevation: 8 }, celebrationTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(32), fontWeight: '900', marginTop: 10, marginBottom: 8, textAlign: 'center' }, celebrationSub: { color: theme.muted, fontFamily: fontSport, fontWeight: '800', textAlign: 'center', lineHeight: typeLine(21), marginBottom: 18 },
  modalShade: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'center', padding: 22 }, timerModalCard: { backgroundColor: theme.card, borderRadius: 34, padding: 24, borderWidth: 1.5, borderColor: theme.border, alignItems: 'center' }, modalLabel: { color: theme.red, fontFamily: fontSport, fontWeight: '900', letterSpacing: 3, fontSize: typeSize(13), marginBottom: 14 }, restRing: { width: 210, height: 210, borderRadius: 105, borderWidth: 12, borderColor: theme.field, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', marginVertical: 12 }, restRingFill: { position: 'absolute', width: 190, height: 190, borderRadius: 95, backgroundColor: theme.field2 }, modalTimerText: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(58), fontWeight: '900' }, modalSub: { color: theme.muted, fontFamily: fontSport, fontWeight: '800', textAlign: 'center', lineHeight: typeLine(21), marginBottom: 18 }, modalActions: { flexDirection: 'row', gap: 10, marginBottom: 14 }, modalChip: { backgroundColor: theme.field, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14 }, modalChipText: { color: theme.text, fontFamily: fontSport, fontWeight: '900' }, modalPrimary: { backgroundColor: theme.red, borderRadius: 20, paddingVertical: 15, paddingHorizontal: 24, alignItems: 'center', alignSelf: 'stretch' }, modalPrimaryText: { color: 'white', fontFamily: fontSport, fontWeight: '900', letterSpacing: 1.2, textAlign: 'center' }, runHudCard: { width: '100%', maxWidth: 460, backgroundColor: theme.mode === 'dark' ? '#0B0D12' : theme.card, borderRadius: 36, padding: 22, paddingTop: 26, borderWidth: 1.25, borderColor: theme.border2, alignItems: 'stretch', alignSelf: 'stretch', shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.70 : 0.16, shadowRadius: 34, shadowOffset: { width: 0, height: 20 }, elevation: 14 }, runHudHeader: { width: '100%', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }, runHudKicker: { color: theme.muted, fontFamily: fontSport, fontWeight: '900', letterSpacing: 3, fontSize: typeSize(12), textAlign: 'center' }, runHudType: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(20), fontWeight: '900', marginTop: 6, marginBottom: 12, textTransform: 'uppercase', textAlign: 'center', maxWidth: '100%' }, runHudStatus: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, backgroundColor: theme.field2, borderWidth: 1, borderColor: theme.border2 }, runHudStatusLive: { backgroundColor: theme.softRed }, runHudDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.muted, marginRight: 8 }, runHudDotLive: { backgroundColor: theme.red }, runHudStatusText: { color: theme.muted, fontFamily: fontSport, fontWeight: '900', letterSpacing: 2, fontSize: typeSize(11) }, runHudStatusTextLive: { color: theme.red }, runHudTimeRow: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 22 }, runHudTimeBlock: { flex: 1, minWidth: 0, maxWidth: 148, backgroundColor: theme.mode === 'dark' ? '#121420' : theme.field2, borderRadius: 24, paddingVertical: 14, paddingHorizontal: 12, borderWidth: 1.25, borderColor: theme.border2, alignItems: 'center' }, runHudTimeValue: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(52), fontWeight: '900', letterSpacing: -2 }, runHudTimeLabel: { color: theme.muted, fontFamily: fontSport, fontWeight: '900', letterSpacing: 3, fontSize: typeSize(11), marginTop: 4 }, runHudTimeColon: { color: theme.red, fontFamily: fontTitle, fontSize: typeSize(48), fontWeight: '900', marginTop: -8, flexShrink: 0 }, runHudActions: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 18 }, runHudSide: { width: 56, height: 56, borderRadius: 28, backgroundColor: theme.softRed, borderWidth: 1.25, borderColor: theme.border2, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }, runHudMain: { width: 112, height: 112, borderRadius: 56, backgroundColor: theme.red, alignItems: 'center', justifyContent: 'center', shadowColor: theme.red, shadowOpacity: theme.mode === 'dark' ? 0.36 : 0.22, shadowRadius: 26, shadowOffset: { width: 0, height: 14 }, elevation: 12, flexShrink: 0 }, runHudFinish: { width: '100%', backgroundColor: theme.red, borderRadius: 22, paddingVertical: 18, shadowColor: theme.red, shadowOpacity: theme.mode === 'dark' ? 0.58 : 0.28, shadowRadius: 30, shadowOffset: { width: 0, height: 18 }, elevation: 16 }, runHudFinishInner: { width: '100%', alignItems: 'center', justifyContent: 'center' }, recapCard: { backgroundColor: theme.card, borderRadius: 34, padding: 24, borderWidth: 1.5, borderColor: theme.border, alignItems: 'center' }, recapTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(34), fontWeight: '900', marginTop: 8, marginBottom: 4 }, recapType: { color: theme.red, fontFamily: fontSport, fontWeight: '900', letterSpacing: 1, marginBottom: 2 }, recapGrid: { flexDirection: 'row', gap: 10, marginVertical: 16 }, recapStat: { width: 88, backgroundColor: theme.field, borderRadius: 22, padding: 14, alignItems: 'center' }, recapValue: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(28), fontWeight: '900' }, recapLabel: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(11), fontWeight: '900', letterSpacing: 1 }, prLine: { color: theme.red, fontFamily: fontSport, fontWeight: '900', letterSpacing: 1, marginBottom: 8 },
  historyCard: { backgroundColor: theme.card, borderRadius: 24, padding: 14, borderWidth: 1.5, borderColor: theme.border, marginBottom: 12 }, historyCardRow: { flexDirection: 'row', alignItems: 'center' }, historyCardLive: { flexDirection: 'column', alignItems: 'stretch', paddingBottom: 16 }, historyCardTop: { flexDirection: 'row', alignItems: 'center', width: '100%' }, historyLiftScrollFull: { width: '100%', marginTop: 12, marginHorizontal: -14, paddingHorizontal: 14 }, historyLiftScroll: { gap: 10, paddingRight: 14 }, historyLiftChip: { width: 132, minHeight: 72, backgroundColor: theme.field2, borderRadius: 16, padding: 10, borderWidth: 1.25, borderColor: theme.border2 }, historyLiftChipTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(13), fontWeight: '900', textTransform: 'uppercase', lineHeight: typeLine(16) }, historyLiftChipMeta: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(11), fontWeight: '800', marginTop: 6 }, historyIcon: { width: 52, height: 52, borderRadius: 18, backgroundColor: theme.field, justifyContent: 'center', alignItems: 'center', marginRight: 12 }, historyMiddle: { flex: 1 }, historyTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(16), fontWeight: '900' }, historySub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '700', marginTop: 4 }, historyTapHint: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(10), fontWeight: '800', marginTop: 5, letterSpacing: 0.5, opacity: 0.85 }, historyActions: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: theme.border2 }, circleButton: { width: 34, height: 34, borderRadius: 14, backgroundColor: theme.field, alignItems: 'center', justifyContent: 'center' }, actionButton: { paddingVertical: 8, paddingHorizontal: 10, borderRadius: 12, backgroundColor: theme.field }, actionText: { color: theme.text, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900' }, deleteButton: { backgroundColor: theme.softRed }, deleteText: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900' },
  historyDetailCard: { width: '100%', maxHeight: '88%', backgroundColor: theme.card2, borderRadius: 34, padding: 22, borderWidth: 1.5, borderColor: theme.border2, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.50 : 0.14, shadowRadius: 28, shadowOffset: { width: 0, height: 16 }, elevation: 12 }, historyDetailHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 14 }, historyDetailIcon: { width: 52, height: 52, borderRadius: 18, backgroundColor: theme.field2, alignItems: 'center', justifyContent: 'center', borderWidth: 1.25, borderColor: theme.border2 }, historyDetailTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(22), fontWeight: '900', lineHeight: typeLine(26) }, historyDetailSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '700', marginTop: 4, lineHeight: typeLine(18) }, historyDetailClose: { width: 40, height: 40, borderRadius: 16, backgroundColor: theme.field2, alignItems: 'center', justifyContent: 'center', borderWidth: 1.25, borderColor: theme.border2 }, historyDetailPrRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }, historyDetailPrPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: theme.softRed, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 12, borderWidth: 1, borderColor: theme.border2 }, historyDetailPrText: { color: theme.red, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(11), letterSpacing: 0.5 }, historyDetailScroll: { maxHeight: 340 }, historyDetailSection: { backgroundColor: theme.field2, borderRadius: 20, padding: 14, marginBottom: 10, borderWidth: 1.25, borderColor: theme.border2 }, historyDetailSectionTitle: { color: theme.red, fontFamily: fontSport, fontWeight: '900', letterSpacing: 1.5, fontSize: typeSize(11), marginBottom: 10, textTransform: 'uppercase' }, historyDetailLine: { color: theme.text, fontFamily: fontSport, fontWeight: '800', fontSize: typeSize(14), lineHeight: typeLine(22), marginBottom: 4 }, historyDetailActions: { flexDirection: 'row', gap: 10, marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: theme.border2 }, historyDetailActionBtn: { flex: 1, backgroundColor: theme.field2, borderRadius: 16, paddingVertical: 14, alignItems: 'center', borderWidth: 1.25, borderColor: theme.border2 }, historyDetailActionBtnDanger: { backgroundColor: theme.softRed }, historyDetailActionText: { color: theme.text, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(13) }, historyDetailActionTextDanger: { color: theme.red, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(13) },
});
};
