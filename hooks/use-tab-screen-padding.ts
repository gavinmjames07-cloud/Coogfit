import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tabScreenBottomPadding, tabScreenTopPadding } from '@/constants/tab-layout';

export function useTabScreenPadding() {
  const insets = useSafeAreaInsets();

  return {
    top: tabScreenTopPadding(insets.top),
    bottom: tabScreenBottomPadding(insets.bottom),
    insets,
  };
}
