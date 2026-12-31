import * as Haptics from 'expo-haptics';

export const tapHaptic = () => {
  Haptics.selectionAsync();
};

export const successHaptic = () => {
  Haptics.notificationAsync(
    Haptics.NotificationFeedbackType.Success
  );
};

export const warningHaptic = () => {
  Haptics.notificationAsync(
    Haptics.NotificationFeedbackType.Warning
  );
};

export const impactHaptic = () => {
  Haptics.impactAsync(
    Haptics.ImpactFeedbackStyle.Medium
  );
};
