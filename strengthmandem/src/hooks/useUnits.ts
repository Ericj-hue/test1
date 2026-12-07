import { fromKg, round, toKg } from '@/lib/strength';
import { useStore } from '@/store';

export function useUnits() {
  const unit = useStore((s) => s.settings.unit);
  return {
    unit,
    /** Number in the display unit. */
    show: (kg: number | undefined | null, digits = 1) => (kg == null || !Number.isFinite(kg) ? '—' : String(round(fromKg(kg, unit), digits))),
    /** Number with unit suffix. */
    w: (kg: number | undefined | null, digits = 1) => (kg == null || !Number.isFinite(kg) ? '—' : `${round(fromKg(kg, unit), digits)} ${unit}`),
    toKg: (value: number) => toKg(value, unit),
    fromKg: (kg: number) => fromKg(kg, unit),
  };
}
