import { HapticTab } from '@/components/haptic-tab';
import { CenteredTabBar } from '@/components/ui/centered-tab-bar';
import { AppIcon } from '@/components/ui/app-icon';
import type { AppIconName } from '@/components/ui/app-icon.types';
import { fontSport, typeSize, typeLine } from '@/constants/typography';
import { Tabs } from 'expo-router';
import React from 'react';
import { Platform, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useWorkouts } from '@/context/WorkoutContext';

const TAB_BAR_ITEM_GAP = 2;

function TabIcon({ name, color, focused }: { name: AppIconName; color: string; focused: boolean }) {
  return (
    <View style={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}>
      <AppIcon size={focused ? 27 : 24} name={name} color={color} weight={focused ? 'semibold' : 'regular'} />
    </View>
  );
}

function InnerTabs() {
  const { theme } = useWorkouts();

  return (
    <Tabs
      tabBar={(props) => <CenteredTabBar {...props} pillBorderColor={theme.border2} />}
      screenOptions={{
        headerShown: false,
        animation: 'shift',
        transitionSpec: {
          animation: 'timing',
          config: { duration: 260 },
        },
        tabBarButton: HapticTab,
        tabBarActiveTintColor: theme.red,
        tabBarInactiveTintColor: theme.muted,
        tabBarBackground: () => (
          <View style={{ flex: 1, overflow: 'hidden', borderRadius: 30 }}>
            <BlurView intensity={Platform.OS === 'android' ? 22 : 28} tint={theme.mode === 'dark' ? 'dark' : 'light'} style={{ flex: 1 }} />
          </View>
        ),
        tabBarStyle: {
          backgroundColor: theme.mode === 'dark' ? 'rgba(15,16,22,0.72)' : 'rgba(255,240,245,0.76)',
          borderWidth: 0,
          borderTopWidth: 0,
          height: Platform.OS === 'ios' ? 78 : 64,
          paddingTop: 6,
          paddingBottom: Platform.OS === 'ios' ? 12 : 6,
          paddingHorizontal: 4,
          borderRadius: 30,
          shadowColor: theme.shadow,
          shadowOpacity: theme.mode === 'dark' ? 0.82 : 0.22,
          shadowRadius: theme.mode === 'dark' ? 40 : 28,
          shadowOffset: { width: 0, height: 18 },
          elevation: 22,
        },
        tabBarLabelStyle: {
          fontFamily: fontSport,
          fontSize: typeSize(10.5),
          letterSpacing: 0.4,
          textAlign: 'center',
          lineHeight: typeLine(12),
          marginTop: 0,
        },
        tabBarIconStyle: { marginTop: 0 },
        tabBarItemStyle: {
          flex: 1,
          minWidth: 0,
          justifyContent: 'center',
          alignItems: 'center',
          paddingTop: 4,
          paddingBottom: 4,
          paddingHorizontal: 0,
          borderRadius: 0,
          marginHorizontal: TAB_BAR_ITEM_GAP,
        },
        tabBarActiveBackgroundColor: 'transparent',
        tabBarInactiveBackgroundColor: 'transparent',
        sceneStyle: { backgroundColor: theme.bg },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarLabel: 'Home', tabBarIcon: ({ color, focused }) => <TabIcon name="home" color={color} focused={focused} /> }} />
      <Tabs.Screen name="workout" options={{ title: 'Train', tabBarLabel: 'Train', tabBarIcon: ({ color, focused }) => <TabIcon name="train" color={color} focused={focused} /> }} />
      <Tabs.Screen name="explore" options={{ title: 'Stats', tabBarLabel: 'Stats', tabBarIcon: ({ color, focused }) => <TabIcon name="stats" color={color} focused={focused} /> }} />
      <Tabs.Screen name="leaderboard" options={{ title: 'Rank', tabBarLabel: 'Rank', tabBarIcon: ({ color, focused }) => <TabIcon name="rank" color={color} focused={focused} /> }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarLabel: 'Settings', tabBarIcon: ({ color, focused }) => <TabIcon name="settings" color={color} focused={focused} /> }} />
    </Tabs>
  );
}

export default function TabLayout() {
  return <InnerTabs />;
}
