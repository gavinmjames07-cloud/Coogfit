import { useFocusEffect } from "expo-router/react-navigation";
import { useCallback, useRef, type RefObject } from 'react';
import type { ScrollView } from 'react-native';

export function useTabScrollToTop(existingRef?: RefObject<ScrollView | null>) {
  const fallbackRef = useRef<ScrollView>(null);
  const scrollRef = existingRef ?? fallbackRef;

  useFocusEffect(
    useCallback(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }, [scrollRef]),
  );

  return scrollRef;
}
