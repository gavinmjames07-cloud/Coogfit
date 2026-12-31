import { getOnboardingComplete } from '@/utils/onboarding';
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

export default function Index() {
  const [route, setRoute] = useState<'loading' | 'onboarding' | 'app'>('loading');

  useEffect(() => {
    getOnboardingComplete()
      .then((complete) => setRoute(complete ? 'app' : 'onboarding'))
      .catch(() => setRoute('onboarding'));
  }, []);

  if (route === 'loading') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </View>
    );
  }

  if (route === 'onboarding') return <Redirect href="/onboarding" />;
  return <Redirect href="/(tabs)" />;
}
