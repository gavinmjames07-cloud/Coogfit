import { useEffect, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, Text, TouchableOpacity, View, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { fontSport, typeSize } from '@/constants/typography';
import type { AppPalette } from '@/context/WorkoutContext';
import { radii } from '@/constants/tokens';
import { tapHaptic } from '@/utils/haptics';

type SegmentOption<T extends string> = {
  id: T;
  label: string;
};

type SegmentControlProps<T extends string> = {
  options: SegmentOption<T>[];
  value: T;
  onChange: (next: T) => void;
  theme: AppPalette;
  style?: ViewStyle;
};

const SEGMENT_GAP = 4;
const SEGMENT_PADDING = 5;

export function SegmentControl<T extends string>({
  options,
  value,
  onChange,
  theme,
  style,
}: SegmentControlProps<T>) {
  const activeIndex = Math.max(0, options.findIndex((option) => option.id === value));
  const [segmentWidth, setSegmentWidth] = useState(0);
  const thumbX = useSharedValue(0);

  useEffect(() => {
    if (segmentWidth <= 0) return;
    thumbX.value = withSpring(activeIndex * (segmentWidth + SEGMENT_GAP), {
      damping: 20,
      stiffness: 220,
      mass: 0.85,
    });
  }, [activeIndex, segmentWidth, thumbX]);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: thumbX.value }],
  }));

  const onTrackLayout = (event: LayoutChangeEvent) => {
    const innerWidth = event.nativeEvent.layout.width - SEGMENT_PADDING * 2;
    const nextSegmentWidth = (innerWidth - SEGMENT_GAP * (options.length - 1)) / options.length;
    if (nextSegmentWidth > 0) setSegmentWidth(nextSegmentWidth);
  };

  return (
    <View
      style={[styles.wrap, { backgroundColor: theme.card, borderColor: theme.border2 }, style]}
      onLayout={onTrackLayout}
    >
      {segmentWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.thumb,
            { width: segmentWidth, backgroundColor: theme.red },
            thumbStyle,
          ]}
        />
      )}
      {options.map((option) => {
        const active = option.id === value;
        return (
          <TouchableOpacity
            key={option.id}
            style={styles.btn}
            onPress={() => {
              tapHaptic();
              onChange(option.id);
            }}
          >
            <Text style={[styles.text, { color: active ? 'white' : theme.muted }]}>{option.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    borderRadius: radii.md,
    padding: SEGMENT_PADDING,
    borderWidth: 1.25,
    gap: SEGMENT_GAP,
    position: 'relative',
    overflow: 'hidden',
  },
  thumb: {
    position: 'absolute',
    top: SEGMENT_PADDING,
    bottom: SEGMENT_PADDING,
    left: SEGMENT_PADDING,
    borderRadius: 15,
  },
  btn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 15,
    zIndex: 1,
  },
  text: {
    fontFamily: fontSport,
    fontSize: typeSize(10),
    fontWeight: '900',
    letterSpacing: 0.6,
  },
});
