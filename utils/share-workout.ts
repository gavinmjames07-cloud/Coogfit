import * as Sharing from 'expo-sharing';
import type { RefObject } from 'react';
import { Alert, Platform, Share, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import type { WorkoutSharePayload } from '@/components/share/workout-share-card';

export function buildShareMessage(payload: WorkoutSharePayload) {
  const hero = payload.heroStats.map((stat) => `${stat.label}: ${stat.value}${stat.unit ? ` ${stat.unit}` : ''}`).join(' · ');
  const breakdown = payload.breakdown.slice(0, 6).map((row) => `${row.label}: ${row.value}`).join('\n');
  const intervals = payload.intervalLines?.length ? `\n\nIntervals\n${payload.intervalLines.join('\n')}` : '';
  const prs = payload.prLines?.length ? `\n\n${payload.prLines.join(' · ')}` : '';
  return `${payload.headline}\n${payload.subline || ''}\n${payload.dateLabel}\n\n${hero}\n\n${breakdown}${intervals}${prs}\n\n#CoogFit`;
}

function waitForPaint() {
  return new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve());
    });
  });
}

export async function shareWorkoutCard(cardRef: RefObject<View | null>, payload: WorkoutSharePayload) {
  const message = buildShareMessage(payload);

  try {
    if (cardRef.current && Platform.OS !== 'web') {
      await waitForPaint();
      const uri = await captureRef(cardRef, {
        format: 'png',
        quality: 1,
        result: 'tmpfile',
      });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share your workout' });
        return;
      }
    }
  } catch (error) {
    console.log('Share image capture failed:', error);
  }

  try {
    await Share.share({ title: payload.headline, message });
  } catch {
    Alert.alert('Workout saved', message);
  }
}
