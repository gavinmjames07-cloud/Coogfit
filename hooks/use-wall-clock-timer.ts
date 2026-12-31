import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

const TICK_MS = 250;

function useAppStateResync(sync: () => void) {
  useEffect(() => {
    const onChange = (next: AppStateStatus) => {
      if (next === 'active') sync();
    };
    const sub = AppState.addEventListener('change', onChange);
    return () => sub.remove();
  }, [sync]);
}

export function useWallClockCountdown() {
  const endsAtRef = useRef<number | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [totalSeconds, setTotalSeconds] = useState(0);

  const sync = useCallback(() => {
    if (!endsAtRef.current) {
      setRemainingSeconds(0);
      return;
    }
    const next = Math.max(0, Math.ceil((endsAtRef.current - Date.now()) / 1000));
    setRemainingSeconds(next);
    if (next === 0) endsAtRef.current = null;
  }, []);

  const start = useCallback((seconds: number) => {
    const total = Math.max(1, seconds);
    setTotalSeconds(total);
    endsAtRef.current = Date.now() + total * 1000;
    setRemainingSeconds(total);
  }, []);

  const stop = useCallback(() => {
    endsAtRef.current = null;
    setRemainingSeconds(0);
  }, []);

  const setRemaining = useCallback((seconds: number) => {
    const clamped = Math.max(0, seconds);
    if (clamped <= 0) {
      stop();
      return;
    }
    setTotalSeconds(clamped);
    endsAtRef.current = Date.now() + clamped * 1000;
    setRemainingSeconds(clamped);
  }, [stop]);

  useAppStateResync(sync);

  useEffect(() => {
    if (remainingSeconds <= 0 || !endsAtRef.current) return;
    const id = setInterval(sync, TICK_MS);
    return () => clearInterval(id);
  }, [remainingSeconds, sync]);

  return {
    remainingSeconds,
    totalSeconds,
    isRunning: remainingSeconds > 0,
    start,
    stop,
    setRemaining,
  };
}

export function useWallClockStopwatch(active: boolean) {
  const startedAtRef = useRef<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [running, setRunning] = useState(false);

  const sync = useCallback(() => {
    if (!startedAtRef.current) return;
    setElapsedSeconds(Math.floor((Date.now() - startedAtRef.current) / 1000));
  }, []);

  const reset = useCallback(() => {
    startedAtRef.current = null;
    setElapsedSeconds(0);
    setRunning(false);
  }, []);

  useAppStateResync(sync);

  useEffect(() => {
    if (!active) {
      reset();
      return;
    }

    startedAtRef.current = Date.now();
    setElapsedSeconds(0);
    setRunning(true);
    sync();

    const id = setInterval(sync, TICK_MS);
    return () => {
      clearInterval(id);
      startedAtRef.current = null;
      setRunning(false);
    };
  }, [active, reset, sync]);

  return {
    elapsedSeconds,
    isRunning: running,
    reset,
  };
}
