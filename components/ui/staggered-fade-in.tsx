import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';

export const STAGGER_TILE_DELAY_MS = 70;
export const STAGGER_TILE_FADE_MS = 380;
export const STAGGER_TILE_OFFSET_Y = 14;

export function useStaggeredEntrance(index = 0, resetKey?: string | number) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(STAGGER_TILE_OFFSET_Y)).current;

  useEffect(() => {
    opacity.setValue(0);
    translateY.setValue(STAGGER_TILE_OFFSET_Y);
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: STAGGER_TILE_FADE_MS,
        delay: index * STAGGER_TILE_DELAY_MS,
        useNativeDriver: true,
      }),
      Animated.spring(translateY, {
        toValue: 0,
        speed: 18,
        bounciness: 4,
        delay: index * STAGGER_TILE_DELAY_MS,
        useNativeDriver: true,
      }),
    ]).start();
  }, [index, opacity, translateY, resetKey]);

  return { opacity, translateY };
}

type StaggeredFadeInProps = {
  index?: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  resetKey?: string | number;
};

export function StaggeredFadeIn({ index = 0, children, style, resetKey }: StaggeredFadeInProps) {
  const { opacity, translateY } = useStaggeredEntrance(index, resetKey);

  return (
    <Animated.View style={[{ opacity, transform: [{ translateY }] }, style]}>
      {children}
    </Animated.View>
  );
}
