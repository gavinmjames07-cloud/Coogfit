import { useColorScheme } from '@/hooks/use-color-scheme';
import {
  Exo2_800ExtraBold_Italic,
  Exo2_900Black_Italic,
  useFonts,
} from '@expo-google-fonts/exo-2';
import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router/react-navigation";
import '@aws-amplify/react-native';
import { Amplify } from 'aws-amplify';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import 'react-native-reanimated';
import awsconfig from '../aws-exports';
import { WorkoutProvider } from '@/context/WorkoutContext';
import { syncNotificationScheduleFromStorage } from '../utils/push-notifications';

Amplify.configure(awsconfig);
SplashScreen.preventAutoHideAsync();

export const unstable_settings = {
  anchor: 'index',
};

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [fontsLoaded] = useFonts({
    Exo2_900Black_Italic,
    Exo2_800ExtraBold_Italic,
  });

  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync();
  }, [fontsLoaded]);

  useEffect(() => {
    syncNotificationScheduleFromStorage().catch(() => null);
  }, []);

  if (!fontsLoaded) return null;

  return (
    <SafeAreaProvider>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <WorkoutProvider>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="onboarding" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Modal' }} />
          </Stack>
        </WorkoutProvider>
        <StatusBar style="auto" />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
