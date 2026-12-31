import { Platform } from 'react-native';

export const TAB_BAR_HEIGHT = Platform.OS === 'ios' ? 78 : 64;
export const TAB_BAR_BOTTOM_GAP = Platform.OS === 'ios' ? 8 : 6;
export const TAB_CONTENT_EXTRA_BOTTOM = 16;
export const TAB_CONTENT_TOP_GAP = 12;

export function tabBarBottomOffset(safeBottom: number) {
  return Math.max(safeBottom + TAB_BAR_BOTTOM_GAP, TAB_BAR_BOTTOM_GAP);
}

export function tabScreenBottomPadding(safeBottom: number) {
  return tabBarBottomOffset(safeBottom) + TAB_BAR_HEIGHT + TAB_CONTENT_EXTRA_BOTTOM;
}

export function tabScreenTopPadding(safeTop: number) {
  return safeTop + TAB_CONTENT_TOP_GAP;
}
