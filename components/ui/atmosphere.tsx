import React from 'react';
import { StyleSheet, View } from 'react-native';

import { electricSurfaces, ELECTRIC_RED, UH_COUGAR_BLUE } from '../../constants/brand';

type Props = {
  variant?: 'light' | 'dark';
};

const ACCENT_ANGLE = '-14deg';

export function Atmosphere({ variant = 'light' }: Props) {
  const dark = variant === 'dark';
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[styles.baseWash, dark ? styles.baseWashDark : styles.baseWashLight]} />
      <View style={[styles.orbPrimary, dark ? styles.orbPrimaryDark : styles.orbPrimaryLight]} />
      <View style={[styles.orbSecondary, dark ? styles.orbSecondaryDark : styles.orbSecondaryLight]} />
      <View style={[styles.accentLine, styles.accentLineOne, dark ? styles.accentDark : styles.accentLight]} />
      <View style={[styles.accentLine, styles.accentLineTwo, dark ? styles.accentDark : styles.accentLight]} />
      <View style={[styles.horizonGlow, dark ? styles.horizonGlowDark : styles.horizonGlowLight]} />
    </View>
  );
}

const styles = StyleSheet.create({
  baseWash: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.14,
  },
  baseWashLight: { backgroundColor: electricSurfaces.atmosphereWash },
  baseWashDark: { backgroundColor: '#090A10' },

  orbPrimary: {
    position: 'absolute',
    top: -72,
    right: -64,
    width: 200,
    height: 200,
    borderRadius: 999,
  },
  orbPrimaryLight: { backgroundColor: ELECTRIC_RED, opacity: 0.18 },
  orbPrimaryDark: { backgroundColor: '#C8102E', opacity: 0.12 },

  orbSecondary: {
    position: 'absolute',
    bottom: -128,
    left: -108,
    width: 300,
    height: 300,
    borderRadius: 999,
  },
  orbSecondaryLight: { backgroundColor: UH_COUGAR_BLUE, opacity: 0.22 },
  orbSecondaryDark: { backgroundColor: UH_COUGAR_BLUE, opacity: 0.18 },

  accentLine: {
    position: 'absolute',
    height: 4,
    borderRadius: 999,
    transform: [{ rotate: ACCENT_ANGLE }],
  },
  accentLineOne: {
    top: 98,
    left: -28,
    width: 268,
  },
  accentLineTwo: {
    top: 136,
    right: -36,
    width: 228,
    height: 3,
    opacity: 0.85,
  },
  accentLight: { backgroundColor: '#C8102E', opacity: 0.11 },
  accentDark: { backgroundColor: '#FF6B6B', opacity: 0.09 },

  horizonGlow: {
    position: 'absolute',
    left: '12%',
    right: '12%',
    bottom: -96,
    height: 180,
    borderRadius: 999,
  },
  horizonGlowLight: { backgroundColor: '#C8102E', opacity: 0.05 },
  horizonGlowDark: { backgroundColor: '#C8102E', opacity: 0.07 },
});
