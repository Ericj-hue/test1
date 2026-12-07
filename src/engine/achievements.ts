/** Achievements. Nothing is stored: they are worked out from finished matches. */
import { completedFrameTimes } from './match';
import { matchTotals } from './stats';
import type { Match } from './types';

export type AchievementGroup = 'Breaks' | 'Matches' | 'Skill' | 'Dedication';

export interface Achievement {
  id: string;
  group: AchievementGroup;
  title: string;
  description: string;
  target: number;
}

export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: 'break20', group: 'Breaks', title: 'Off the mark', description: 'Make a break of 20', target: 20 },
  { id: 'break50', group: 'Breaks', title: 'Half century', description: 'Make a break of 50', target: 50 },
  { id: 'break100', group: 'Breaks', title: 'Century', description: 'Make a break of 100', target: 100 },
  { id: 'break147', group: 'Breaks', title: 'Maximum', description: 'Clear the whole table in one visit (147 with 15 reds)', target: 1 },
  { id: 'centuries10', group: 'Breaks', title: 'Century club', description: 'Make 10 century breaks', target: 10 },
  { id: 'win1', group: 'Matches', title: 'First win', description: 'Win a match', target: 1 },
  { id: 'win10', group: 'Matches', title: 'Regular winner', description: 'Win 10 matches', target: 10 },
  { id: 'win50', group: 'Matches', title: 'Champion', description: 'Win 50 matches', target: 50 },
  { id: 'streak3', group: 'Matches', title: 'On a roll', description: 'Win 3 matches in a row', target: 3 },
  { id: 'streak7', group: 'Matches', title: 'Unbeatable', description: 'Win 7 matches in a row', target: 7 },
  { id: 'whitewash', group: 'Skill', title: 'Whitewash', description: 'Win a match of 3 or more frames without losing one', target: 1 },
  { id: 'decider', group: 'Skill', title: 'Nerves of steel', description: 'Win a match in the deciding frame', target: 1 },
  { id: 'cleanFrame', group: 'Skill', title: 'Clean sheet', description: 'Win a frame without a foul', target: 1 },
  { id: 'blackWin', group: 'Skill', title: 'On the black', description: 'Win a frame on a re-spotted black', target: 1 },
  { id: 'quick', group: 'Skill', title: 'Rocket', description: 'Win a cleared frame in under 12 minutes', target: 1 },
  { id: 'frames25', group: 'Dedication', title: 'Table regular', description: 'Play 25 frames', target: 25 },
  { id: 'frames100', group: 'Dedication', title: 'Centurion', description: 'Play 100 frames', target: 100 },
  { id: 'pots500', group: 'Dedication', title: 'Potting machine', description: 'Pot 500 balls', target: 500 },
  { id: 'points5000', group: 'Dedication', title: 'Point collector', description: 'Score 5,000 points', target: 5000 },
  { id: 'crowd', group: 'Dedication', title: 'Full house', description: 'Win a match of 5 or more players', target: 1 },
];

export interface AchievementProgress {
  achievement: Achievement;
  value: number;
  /** When it was earned, or `null`. */
  unlockedAt: number | null;
}

/** Progress of one saved player across finished matches. */
export function achievementProgress(matches: readonly Match[], profileId: string): AchievementProgress[] {
  const played = matches
    .filter((m) => m.status === 'finished' && m.frames.length > 0 && m.config.players.some((p) => p.profileId === profileId))
    .sort((a, b) => (a.finishedAt ?? a.updatedAt) - (b.finishedAt ?? b.updatedAt));

  const value: Record<string, number> = {};
  const unlocked: Record<string, number> = {};
  for (const a of ACHIEVEMENTS) value[a.id] = 0;
  let streak = 0;

  for (const match of played) {
    const at = match.finishedAt ?? match.updatedAt;
    const me = match.config.players.find((p) => p.profileId === profileId);
    if (!me) continue;
    const mine = matchTotals(match)[me.id];
    const add = (id: string, amount: number) => (value[id] += amount);
    const best = (id: string, amount: number) => (value[id] = Math.max(value[id], amount));

    for (const id of ['break20', 'break50', 'break100']) best(id, mine.highestBreak);
    add('break147', mine.maximums);
    add('centuries10', mine.centuries);
    add('frames25', mine.framesPlayed);
    add('frames100', mine.framesPlayed);
    add('pots500', mine.redsPotted + mine.coloursPotted + mine.freeBallsPotted);
    add('points5000', mine.points);

    const won = match.winnerIds.length === 1 && match.winnerIds[0] === me.id;
    streak = won ? streak + 1 : 0;
    best('streak3', streak);
    best('streak7', streak);
    if (won) {
      add('win1', 1);
      add('win10', 1);
      add('win50', 1);
      if (match.config.players.length >= 5) add('crowd', 1);
      if (mine.framesWon >= 2 && mine.framesWon === mine.framesPlayed && match.config.bestOf >= 3) add('whitewash', 1);
      if (match.config.players.length === 2 && match.config.bestOf >= 3 && match.frames.length === match.config.bestOf) add('decider', 1);
    }

    const times = new Map(completedFrameTimes(match).map((time) => [time.number, time.ms]));
    for (const frame of match.frames) {
      const result = frame.result;
      if (!result || result.winnerId !== me.id) continue;
      if (result.endReason !== 'conceded' && result.stats[me.id]?.foulsCommitted === 0) add('cleanFrame', 1);
      if (result.endReason === 'respottedBlack') add('blackWin', 1);
      const ms = times.get(frame.number);
      if (result.endReason === 'cleared' && match.config.totalReds === 15 && ms !== undefined && ms > 0 && ms < 12 * 60_000) add('quick', 1);
    }

    for (const a of ACHIEVEMENTS) if (unlocked[a.id] === undefined && value[a.id] >= a.target) unlocked[a.id] = at;
  }

  return ACHIEVEMENTS.map((achievement) => ({
    achievement,
    value: Math.min(value[achievement.id], achievement.target),
    unlockedAt: unlocked[achievement.id] ?? null,
  }));
}

/** Achievements a player earned in one particular match. */
export function earnedInMatch(matches: readonly Match[], match: Match, profileId: string): Achievement[] {
  const at = match.finishedAt ?? match.updatedAt;
  return achievementProgress(matches, profileId)
    .filter((p) => p.unlockedAt === at)
    .map((p) => p.achievement);
}
