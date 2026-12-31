import { LayoutAnimation, Platform, UIManager } from 'react-native';

let androidEnabled = false;

function ensureAndroidLayoutAnimation() {
  if (androidEnabled || Platform.OS !== 'android') return;
  if (UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
    androidEnabled = true;
  }
}

export function animateListChange() {
  ensureAndroidLayoutAnimation();
  LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
}

export function animateListInsert() {
  ensureAndroidLayoutAnimation();
  LayoutAnimation.configureNext({
    duration: 280,
    create: {
      type: LayoutAnimation.Types.easeInEaseOut,
      property: LayoutAnimation.Properties.opacity,
    },
    update: {
      type: LayoutAnimation.Types.easeInEaseOut,
    },
    delete: {
      type: LayoutAnimation.Types.easeInEaseOut,
      property: LayoutAnimation.Properties.opacity,
    },
  });
}

export function animateListRemove() {
  ensureAndroidLayoutAnimation();
  LayoutAnimation.configureNext({
    duration: 240,
    update: {
      type: LayoutAnimation.Types.easeInEaseOut,
    },
    delete: {
      type: LayoutAnimation.Types.easeInEaseOut,
      property: LayoutAnimation.Properties.opacity,
    },
  });
}
