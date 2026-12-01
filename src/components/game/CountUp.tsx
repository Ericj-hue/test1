import { useEffect, useRef, useState } from 'react';

import { useApp } from '@/store';

/** Counts quickly from the old number to the new one, like a broadcast scoreboard. */
export function useCountUp(target: number): number {
  const animation = useApp((s) => s.settings.animation);
  const [shown, setShown] = useState(target);
  const current = useRef(target);

  useEffect(() => {
    if (current.current === target) return undefined;
    const from = current.current;
    const steps = animation === 'full' ? Math.min(8, Math.abs(target - from)) : 1;
    let step = 0;
    const tick = () => {
      step += 1;
      const value = step >= steps ? target : Math.round(from + ((target - from) * step) / steps);
      current.current = value;
      setShown(value);
      if (step >= steps) clearInterval(id);
    };
    const id = setInterval(tick, 34);
    return () => {
      clearInterval(id);
      current.current = target;
      setShown(target);
    };
  }, [animation, target]);

  return shown;
}
