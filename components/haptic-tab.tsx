import { TAB_BAR_ORB_SIZE } from '@/components/ui/tab-bar-orb';
import { BottomTabBarButtonProps } from "expo-router/js-tabs";
import { PlatformPressable } from "expo-router/react-navigation";
import * as Haptics from 'expo-haptics';
import React from 'react';
import { StyleSheet, View } from 'react-native';

export function HapticTab({ style, children, ...props }: BottomTabBarButtonProps) {
  const childArray = React.Children.toArray(children);
  const iconChild = childArray[0];
  const labelChild = childArray.slice(1);

  return (
    <PlatformPressable
      {...props}
      style={[style, styles.pressable]}
      onPressIn={(ev) => {
        if (process.env.EXPO_OS === 'ios') {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
        props.onPressIn?.(ev);
      }}
    >
      <View style={styles.slot}>
        <View style={styles.iconWell}>{iconChild}</View>
        {labelChild}
      </View>
    </PlatformPressable>
  );
}

const styles = StyleSheet.create({
  pressable: {
    flex: 1,
    minWidth: 0,
    backgroundColor: 'transparent',
  },
  slot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWell: {
    width: TAB_BAR_ORB_SIZE,
    height: TAB_BAR_ORB_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
});
