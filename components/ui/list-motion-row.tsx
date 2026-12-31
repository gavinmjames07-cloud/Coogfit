import { useEffect, useRef, type ReactNode } from 'react';
import { Animated } from 'react-native';

type ListMotionRowProps = {
  itemKey: string;
  children: ReactNode;
};

export function ListMotionRow({ itemKey, children }: ListMotionRowProps) {
  const translateX = useRef(new Animated.Value(20)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    translateX.setValue(20);
    opacity.setValue(0);
    Animated.parallel([
      Animated.timing(translateX, { toValue: 0, duration: 280, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: true }),
    ]).start();
  }, [itemKey, opacity, translateX]);

  return (
    <Animated.View style={{ opacity, transform: [{ translateX }] }}>
      {children}
    </Animated.View>
  );
}
