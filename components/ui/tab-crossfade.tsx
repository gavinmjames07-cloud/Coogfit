import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, ViewStyle } from 'react-native';

type TabCrossfadeProps = {
  activeKey: string | number;
  children: ReactNode;
  style?: ViewStyle;
  duration?: number;
};

export function TabCrossfade({ activeKey, children, style, duration = 220 }: TabCrossfadeProps) {
  const opacity = useRef(new Animated.Value(1)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const keyRef = useRef(activeKey);

  useEffect(() => {
    if (keyRef.current === activeKey) return;
    keyRef.current = activeKey;
    opacity.setValue(0);
    translateY.setValue(8);
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();
  }, [activeKey, duration, opacity, translateY]);

  return (
    <Animated.View style={[style, { opacity, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}
