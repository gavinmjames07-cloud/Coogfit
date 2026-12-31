import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { SymbolView } from 'expo-symbols';
import { AppIconProps, resolveAppIconName } from './app-icon.types';
import { ION_MAP, MCI_MAP, SF_MAP } from './app-icon.maps';

function FallbackIcon({ name, size, color }: { name: ReturnType<typeof resolveAppIconName>; size: number; color: string }) {
  const mci = MCI_MAP[name];
  if (mci) {
    return <MaterialCommunityIcons name={mci} size={size} color={color} />;
  }
  const ion = ION_MAP[name] ?? 'ellipse-outline';
  return <Ionicons name={ion} size={size} color={color} />;
}

/**
 * Unified icons: SF Symbols on iOS, distinct Material + Ionic fallbacks elsewhere.
 * Sport icons use Material Community so dumbbell / run / map read differently.
 */
export function AppIcon({ name, size = 24, color, style, weight = 'regular' }: AppIconProps) {
  const resolved = resolveAppIconName(name);
  const symbol = SF_MAP[resolved] ?? 'circle.fill';
  const tint = String(color);

  return (
    <SymbolView
      name={symbol}
      tintColor={tint}
      weight={weight}
      size={size}
      style={style}
      resizeMode="scaleAspectFit"
      fallback={<FallbackIcon name={resolved} size={size} color={tint} />}
    />
  );
}
