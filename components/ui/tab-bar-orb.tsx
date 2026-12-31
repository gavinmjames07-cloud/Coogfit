import { useWorkouts } from '@/context/WorkoutContext';
import { BlurView } from 'expo-blur';
import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';

export const TAB_BAR_ORB_SIZE = 63;

/** Vertical offset so the orb centers on the icon row (not the labels). */
export const TAB_BAR_ORB_TOP = 7;

export function TabBarGlassOrb() {
  const { theme } = useWorkouts();
  const dark = theme.mode === 'dark';

  return (
    <View
      style={[
        styles.orb,
        {
          borderColor: dark ? 'rgba(117, 178, 221, 0.52)' : 'rgba(117, 178, 221, 0.72)',
        },
      ]}
    >
      <BlurView
        intensity={Platform.OS === 'android' ? 20 : 26}
        tint={dark ? 'dark' : 'light'}
        style={StyleSheet.absoluteFill}
      />
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: dark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(255, 255, 255, 0.48)' },
        ]}
      />
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: dark ? 'rgba(200, 16, 46, 0.14)' : 'rgba(200, 16, 46, 0.10)' },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  orb: {
    width: TAB_BAR_ORB_SIZE,
    height: TAB_BAR_ORB_SIZE,
    borderRadius: TAB_BAR_ORB_SIZE / 2,
    overflow: 'hidden',
    borderWidth: 1,
  },
});
