import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleProp, Text, TextStyle } from 'react-native';

type AnimatedNumberProps = {
  value: number;
  style?: StyleProp<TextStyle>;
  duration?: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  formatter?: (value: number) => string;
};

export function AnimatedNumber({
  value,
  style,
  duration = 600,
  decimals = 0,
  prefix = '',
  suffix = '',
  formatter,
}: AnimatedNumberProps) {
  const anim = useRef(new Animated.Value(value)).current;
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const listenerId = anim.addListener(({ value: next }) => setDisplay(next));
    Animated.timing(anim, {
      toValue: value,
      duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    return () => anim.removeListener(listenerId);
  }, [anim, duration, value]);

  const formatted = formatter
    ? formatter(display)
    : decimals > 0
      ? display.toFixed(decimals)
      : String(Math.round(display));

  return <Text style={style}>{`${prefix}${formatted}${suffix}`}</Text>;
}
