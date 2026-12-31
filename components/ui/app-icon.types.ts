import type { SymbolWeight } from 'expo-symbols';
import type { OpaqueColorValue, StyleProp, TextStyle, ViewStyle } from 'react-native';

export type AppIconName =
  | 'home'
  | 'train'
  | 'stats'
  | 'rank'
  | 'settings'
  | 'dumbbell'
  | 'cardio'
  | 'trophy'
  | 'flame'
  | 'medal'
  | 'camera'
  | 'chart'
  | 'calendar'
  | 'person'
  | 'people'
  | 'star'
  | 'star-outline'
  | 'flash'
  | 'sparkles'
  | 'play'
  | 'pause'
  | 'close'
  | 'check'
  | 'add'
  | 'remove'
  | 'chevron-right'
  | 'send'
  | 'chat'
  | 'layers'
  | 'timer'
  | 'refresh'
  | 'eye'
  | 'eye-off'
  | 'notebook'
  | 'distance'
  | 'trending-up'
  | 'info'
  | 'lock'
  | 'ribbon'
  | 'sun'
  | 'moon'
  | 'map'
  | 'speedometer'
  | 'weight'
  | 'compass'
  | 'sync'
  | 'walk'
  | 'stairs'
  | 'pulse'
  | 'bolt'
  | 'hourglass'
  | 'fire';

const ALIASES: Record<string, AppIconName> = {
  'run-fast': 'cardio',
  run: 'cardio',
  barbell: 'dumbbell',
  lift: 'dumbbell',
  fire: 'flame',
  'map-marker-distance': 'distance',
  'weight-lifter': 'weight',
  'calendar-number': 'calendar',
  'lightning-bolt': 'bolt',
  'heart-pulse': 'pulse',
  'timer-sand': 'hourglass',
  'star-four-points': 'sparkles',
  sunny: 'sun',
};

export function resolveAppIconName(name: string): AppIconName {
  return ALIASES[name] ?? (name as AppIconName);
}

export type AppIconProps = {
  name: AppIconName | string;
  size?: number;
  color: string | OpaqueColorValue;
  style?: StyleProp<TextStyle | ViewStyle>;
  weight?: SymbolWeight;
};
