import { COUGAR_ASPECT } from '@/components/brand/coogfit-lockup-spec';
import { Image, ImageStyle, StyleProp, ViewStyle } from 'react-native';

export { COUGAR_ASPECT };

type Props = {
  /** Shorthand height; width scales from asset aspect ratio. */
  size?: number;
  width?: number;
  height?: number;
  style?: StyleProp<ViewStyle>;
  imageStyle?: StyleProp<ImageStyle>;
};

export function CoogFitMark({ size, width, height, style, imageStyle }: Props) {
  const resolvedHeight = height ?? size ?? 48;
  const resolvedWidth = width ?? resolvedHeight * COUGAR_ASPECT;

  return (
    <Image
      source={require('../../assets/images/coogfit-cougar.png')}
      style={[{ width: resolvedWidth, height: resolvedHeight }, imageStyle, style as ImageStyle]}
      resizeMode="contain"
      accessibilityLabel="CoogFit cougar"
    />
  );
}
