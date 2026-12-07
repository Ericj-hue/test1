/**
 * Subscription tiers. Configuration only: no billing provider is connected, so
 * every feature is available. Essential workout data is never gated.
 */
export interface Tier {
  id: 'free' | 'pro' | 'research';
  name: string;
  monthlyPrice: number | null;
  videoAnalysesPerMonth: number | null;
  features: string[];
}

export const TIERS: Tier[] = [
  { id: 'free', name: 'Free', monthlyPrice: 0, videoAnalysesPerMonth: 5, features: ['Training history', 'Exercise library', 'Limited video analysis', 'Strength calculators', 'Performance dashboard'] },
  { id: 'pro', name: 'Pro', monthlyPrice: null, videoAnalysesPerMonth: null, features: ['Extended video analysis', 'Advanced VBT', 'Strength analytics', 'AI Strength Scientist', 'Historical comparison'] },
  { id: 'research', name: 'Research', monthlyPrice: null, videoAnalysesPerMonth: null, features: ['Advanced biomechanics', 'Detailed reports', 'Experiment Lab', 'Coach workspace', 'Advanced analytics'] },
];
