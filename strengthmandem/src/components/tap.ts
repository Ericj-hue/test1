import type { GestureResponderEvent } from 'react-native';

/**
 * Position of a press relative to the pressed element.
 * Native press events carry locationX/Y. On web, react-native-web passes a
 * mouse/pointer event without them, so measure against the element's box.
 */
export function tapPoint(e: GestureResponderEvent): [number, number] {
  const ne = e.nativeEvent as unknown as { locationX?: number; locationY?: number; clientX?: number; clientY?: number };
  if (Number.isFinite(ne.locationX) && Number.isFinite(ne.locationY)) return [ne.locationX!, ne.locationY!];
  const el = e.currentTarget as unknown as { getBoundingClientRect?: () => { left: number; top: number } };
  if (el?.getBoundingClientRect && Number.isFinite(ne.clientX) && Number.isFinite(ne.clientY)) {
    const r = el.getBoundingClientRect();
    return [ne.clientX! - r.left, ne.clientY! - r.top];
  }
  return [NaN, NaN];
}
