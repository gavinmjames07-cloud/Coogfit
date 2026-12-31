import { BottomTabBar, type BottomTabBarProps } from "expo-router/js-tabs";
import React, { useEffect } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tabBarBottomOffset } from '@/constants/tab-layout';
import { TAB_BAR_ORB_SIZE, TAB_BAR_ORB_TOP, TabBarGlassOrb } from './tab-bar-orb';

/** Halfway between the original full-width bar and the narrow 236px pill */
export function getTabBarPillWidth(screenWidth: number) {
  const originalWidth = screenWidth - 24;
  const narrowWidth = 236;
  return Math.round(narrowWidth + (originalWidth - narrowWidth) * 0.64);
}

const TAB_BAR_PADDING_H = 4;

function getOrbTranslateX(index: number, barWidth: number, tabCount: number) {
  const innerWidth = barWidth - TAB_BAR_PADDING_H * 2;
  const tabWidth = innerWidth / tabCount;
  return TAB_BAR_PADDING_H + index * tabWidth + tabWidth / 2 - TAB_BAR_ORB_SIZE / 2;
}

type Props = BottomTabBarProps & {
  bottomOffset?: number;
  pillBorderColor?: string;
};

export function CenteredTabBar({
  bottomOffset,
  pillBorderColor = 'rgba(117, 178, 221, 0.78)',
  state,
  ...props
}: Props) {
  const insets = useSafeAreaInsets();
  const resolvedBottomOffset = bottomOffset ?? tabBarBottomOffset(insets.bottom);
  const { width: screenWidth } = useWindowDimensions();
  const pillWidth = getTabBarPillWidth(screenWidth);
  const tabCount = state.routes.length;
  const activeIndex = state.index;

  const orbX = useSharedValue(getOrbTranslateX(activeIndex, pillWidth, tabCount));

  useEffect(() => {
    orbX.value = withSpring(getOrbTranslateX(activeIndex, pillWidth, tabCount), {
      damping: 20,
      stiffness: 220,
      mass: 0.85,
    });
  }, [activeIndex, pillWidth, tabCount, orbX]);

  const orbAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: orbX.value }],
  }));

  return (
    <View pointerEvents="box-none" style={[styles.slot, { paddingBottom: resolvedBottomOffset }]}>
      <View style={[styles.pill, { width: pillWidth, borderColor: pillBorderColor }]}>
        <View pointerEvents="none" style={[styles.orbTrack, { width: pillWidth }]}>
          <Animated.View style={[styles.orbWrap, orbAnimatedStyle]}>
            <TabBarGlassOrb />
          </Animated.View>
        </View>
        <BottomTabBar
          {...props}
          state={state}
          style={[
            props.style,
            {
              position: 'relative',
              start: undefined,
              end: undefined,
              left: undefined,
              right: undefined,
              bottom: undefined,
              width: pillWidth,
              alignSelf: 'center',
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
  },
  pill: {
    maxWidth: '96%',
    borderRadius: 30,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  orbTrack: {
    position: 'absolute',
    top: TAB_BAR_ORB_TOP,
    left: 0,
    height: TAB_BAR_ORB_SIZE,
    zIndex: 0,
  },
  orbWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
});
