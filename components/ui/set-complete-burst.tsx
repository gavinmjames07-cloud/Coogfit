import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

type SetCompleteBurstProps = {
  visible: boolean;
  color?: string;
  onDone?: () => void;
};

export function SetCompleteBurst({ visible, color = 'white', onDone }: SetCompleteBurstProps) {
  const scale = useRef(new Animated.Value(0.5)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;
    scale.setValue(0.5);
    opacity.setValue(0);
    Animated.parallel([
      Animated.spring(scale, { toValue: 1.1, useNativeDriver: true, speed: 26, bounciness: 10 }),
      Animated.timing(opacity, { toValue: 1, duration: 120, useNativeDriver: true }),
    ]).start(() => {
      Animated.parallel([
        Animated.timing(scale, { toValue: 1.35, duration: 180, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0, duration: 180, useNativeDriver: true }),
      ]).start(() => onDone?.());
    });
  }, [onDone, opacity, scale, visible]);

  if (!visible) return null;

  return (
    <View style={styles.overlay} pointerEvents="none">
      <Animated.View style={[styles.burst, { opacity, transform: [{ scale }] }]}>
        <Ionicons name="checkmark-circle" size={76} color={color} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  burst: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
