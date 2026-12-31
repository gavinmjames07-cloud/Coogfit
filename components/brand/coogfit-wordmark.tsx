import { CoogFitMark } from '@/components/brand/coogfit-mark';
import {
  COOGFIT_LOCKUP_SPEC,
  getCoogFitLockupDesignHeight,
  getCoogFitLockupScale,
} from '@/components/brand/coogfit-lockup-spec';
import { fontBrandTitle } from '@/constants/typography';
import { useState } from 'react';
import { StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { useWorkouts } from '@/context/WorkoutContext';

const DESIGN = COOGFIT_LOCKUP_SPEC;
const DESIGN_HEIGHT = getCoogFitLockupDesignHeight();
const DESIGN_TARGET_WIDTH = DESIGN.designBandWidth * DESIGN.stretch;

type Props = {
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  /** Skip onLayout — use for off-screen share captures. */
  layoutWidth?: number;
};

function StretchWord({
  text,
  scaleX,
  nudgeX = 0,
  isDark,
  wordColor,
  style,
  lineStyle,
}: {
  text: string;
  scaleX: number;
  nudgeX?: number;
  isDark: boolean;
  wordColor: string;
  style: StyleProp<TextStyle>;
  lineStyle?: StyleProp<ViewStyle>;
}) {
  const transform =
    nudgeX !== 0 ? [{ translateX: nudgeX }, { scaleX }] : [{ scaleX }];
  const wordBase = [styles.base, styles.word, style];
  const undertone = isDark ? styles.wordDarkUndertone : styles.wordLightUndertone;
  const bloom = isDark ? styles.wordDarkBloom : styles.wordLightBloom;
  const face = isDark ? styles.wordDarkFace : styles.wordLightFace;

  return (
    <View style={[styles.textLine, lineStyle]}>
      <View style={[styles.wordBand, { width: DESIGN_TARGET_WIDTH }]}>
        <View style={[styles.stretchWrap, { transform }]}>
          <Text accessible={false} style={[...wordBase, undertone]}>
            {text}
          </Text>
          <Text accessible={false} style={[...wordBase, bloom, styles.wordGlowLayer]}>
            {text}
          </Text>
          <Text style={[...wordBase, face, styles.wordGlowLayer, { color: wordColor }]}>
            {text}
          </Text>
        </View>
      </View>
    </View>
  );
}

/**
 * COOG / cougar / FIT lockup — fixed design proportions, scaled as one unit.
 */
export function CoogFitWordmark({ style, textStyle, layoutWidth }: Props) {
  const { theme } = useWorkouts();
  const isDark = theme.mode === 'dark';
  const wordColor = isDark ? theme.cougarBlue : theme.text;
  const [measuredWidth, setMeasuredWidth] = useState(0);
  const [coogNatural, setCoogNatural] = useState(0);
  const [fitNatural, setFitNatural] = useState(0);

  const containerWidth = layoutWidth && layoutWidth > 0 ? layoutWidth : measuredWidth;
  const lockupScale = getCoogFitLockupScale(containerWidth);
  const slotHeight = DESIGN_HEIGHT * lockupScale;

  const coogNaturalWidth = coogNatural > 0 ? coogNatural : layoutWidth ? 118 : 0;
  const fitNaturalWidth = fitNatural > 0 ? fitNatural : layoutWidth ? 72 : 0;
  const coogScaleX = coogNaturalWidth > 0 ? DESIGN_TARGET_WIDTH / coogNaturalWidth : 1;
  const fitScaleX = fitNaturalWidth > 0 ? DESIGN_TARGET_WIDTH / fitNaturalWidth : 1;

  return (
    <View
      style={[styles.slot, { height: slotHeight }, style]}
      onLayout={(event) => {
        if (!layoutWidth) setMeasuredWidth(event.nativeEvent.layout.width);
      }}
      accessibilityRole="header"
      accessibilityLabel="CoogFit"
    >
      <View
        style={[
          styles.designCanvas,
          { transform: [{ scale: lockupScale }, { skewX: `${DESIGN.skewXDeg}deg` }] },
        ]}
      >
        <View style={styles.measureBand} pointerEvents="none">
          <Text
            style={[styles.base, styles.word]}
            onLayout={(event) => setCoogNatural(event.nativeEvent.layout.width)}
          >
            COOG
          </Text>
          <Text
            style={[styles.base, styles.word]}
            onLayout={(event) => setFitNatural(event.nativeEvent.layout.width)}
          >
            FIT
          </Text>
        </View>

        <StretchWord
          text="COOG"
          scaleX={coogScaleX}
          nudgeX={DESIGN.coogNudgeX}
          isDark={isDark}
          wordColor={wordColor}
          lineStyle={styles.coogLine}
          style={textStyle}
        />

        <View style={styles.cougarLane} pointerEvents="none">
          <CoogFitMark height={DESIGN.cougarHeight} style={styles.cougar} />
        </View>

        <StretchWord
          text="FIT"
          scaleX={fitScaleX}
          nudgeX={DESIGN.fitNudgeX}
          isDark={isDark}
          wordColor={wordColor}
          lineStyle={styles.fitLine}
          style={textStyle}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  designCanvas: {
    width: DESIGN.designBandWidth,
    alignItems: 'center',
    overflow: 'visible',
  },
  measureBand: {
    position: 'absolute',
    opacity: 0,
    zIndex: -1,
  },
  textLine: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'center',
    overflow: 'visible',
  },
  wordBand: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  stretchWrap: {
    alignSelf: 'center',
  },
  base: {
    fontFamily: fontBrandTitle,
    textTransform: 'uppercase',
    includeFontPadding: false,
  },
  word: {
    fontSize: DESIGN.wordFontSize,
    lineHeight: DESIGN.wordLineHeight,
  },
  wordGlowLayer: {
    marginTop: -DESIGN.wordLineHeight,
  },
  /** Light mode — red undertone under dark letterforms. */
  wordLightUndertone: {
    color: 'rgba(200, 16, 46, 0.16)',
    textShadowColor: 'rgba(200, 16, 46, 0.42)',
    textShadowOffset: { width: 0, height: 9 },
    textShadowRadius: 16,
  },
  wordLightBloom: {
    color: 'rgba(200, 16, 46, 0.34)',
    textShadowColor: 'rgba(200, 16, 46, 0.36)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 9,
  },
  wordLightFace: {
    textShadowColor: 'rgba(200, 16, 46, 0.28)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  /** Dark mode — blue undertone under cougar-blue letterforms. */
  wordDarkUndertone: {
    color: 'rgba(117, 178, 221, 0.18)',
    textShadowColor: 'rgba(117, 178, 221, 0.48)',
    textShadowOffset: { width: 0, height: 9 },
    textShadowRadius: 16,
  },
  wordDarkBloom: {
    color: 'rgba(117, 178, 221, 0.5)',
    textShadowColor: 'rgba(117, 178, 221, 0.42)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 9,
  },
  wordDarkFace: {
    textShadowColor: 'rgba(117, 178, 221, 0.32)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  coogLine: {
    marginBottom: DESIGN.coogMarginBelow,
  },
  cougarLane: {
    minHeight: DESIGN.cougarHeight + DESIGN.cougarLanePad,
    width: '100%',
    marginVertical: DESIGN.cougarMarginVertical,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cougar: {
    transform: [{ rotate: `${DESIGN.cougarRotateDeg}deg` }],
  },
  fitLine: {
    marginTop: DESIGN.fitMarginAbove,
  },
});
