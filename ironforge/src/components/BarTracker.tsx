import { T } from './ui';

/** Reading video frames needs a browser. On phones this explains that instead of pretending. */
export function BarTracker(_: { url: string; start: number; onDone: (points: [number, number, number][], plateFrac: number, lost: boolean) => void }) {
  return <T k="small">Automatic bar tracking runs in the web version of IRONFORGE, where the app can read video frames. On the phone, use timestamps, slow motion and comparison.</T>;
}
