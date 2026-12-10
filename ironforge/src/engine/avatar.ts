/** Avatar wardrobe. Cosmetic only: it never claims to show real muscle growth. */
import { ACHIEVEMENTS } from './progress';
import type { AvatarConfig } from './types';

export interface Option { id: string; label: string; color?: string }
const o = (id: string, label: string, color?: string): Option => ({ id, label, color });
export const WARDROBE: { slot: keyof AvatarConfig; label: string; options: Option[] }[] = [
  { slot: 'body', label: 'Build', options: [o('athlete', 'Athletic'), o('titan', 'Powerful'), o('heavy', 'Super heavy'), o('valkyrie', 'Lean strength'), o('forge', 'Solid power')] },
  { slot: 'skin', label: 'Skin', options: [o('light', 'Light', '#E0AC8A'), o('tan', 'Tan', '#B9794F'), o('brown', 'Brown', '#83502F'), o('deep', 'Deep', '#4E2E1D')] },
  { slot: 'hair', label: 'Hair', options: [o('bald', 'Shaved'), o('buzz', 'Buzz cut'), o('short', 'Short')] },
  { slot: 'hairColor', label: 'Hair colour', options: [o('dark', 'Black', '#17120F'), o('brown', 'Brown', '#4A2C1A'), o('blond', 'Blond', '#B98B4E'), o('red', 'Red', '#8A3A18'), o('grey', 'Grey', '#8D8F94')] },
  { slot: 'outfit', label: 'Outfit', options: [o('shorts', 'Training shorts'), o('compression', 'Compression'), o('tank', 'Tank top'), o('tee', 'T-shirt'), o('singlet', 'Meet singlet')] },
  { slot: 'outfitColor', label: 'Outfit colour', options: [o('black', 'Black', '#16171B'), o('graphite', 'Graphite', '#454951'), o('orange', 'Orange', '#E2610F'), o('red', 'Red', '#A81E28'), o('blue', 'Blue', '#1E56B8'), o('white', 'White', '#D9DCE1')] },
  { slot: 'shoes', label: 'Shoes', options: [o('flat', 'Flat soles'), o('heel', 'Lifting shoes'), o('slipper', 'Deadlift slippers'), o('none', 'Barefoot')] },
  { slot: 'belt', label: 'Belt', options: [o('none', 'None'), o('black', 'Black lever', '#17181B'), o('brown', 'Brown leather', '#5A3118'), o('gold', 'Champion gold', '#C8922E')] },
  { slot: 'wraps', label: 'Wrist wraps', options: [o('none', 'None'), o('black', 'Black', '#1A1B1F'), o('orange', 'Orange', '#E2610F'), o('blue', 'Blue', '#2566CC')] },
  { slot: 'knees', label: 'Knees', options: [o('none', 'None'), o('sleeves', 'Black sleeves', '#1A1B1F'), o('red', 'Red sleeves', '#A81E28'), o('wraps', 'Knee wraps', '#D9DCE1')] },
  { slot: 'accessory', label: 'Accessory', options: [o('none', 'None'), o('cap', 'Cap'), o('headphones', 'Headphones'), o('chain', 'Chain'), o('medal', 'Medal')] },
  { slot: 'pose', label: 'Pose', options: [o('stand', 'Ready'), o('lockout', 'Deadlift lockout'), o('pull', 'Deadlift start'), o('squat', 'Squat'), o('guard', 'Spotter'), o('flex', 'Double biceps'), o('victory', 'Victory')] },
  { slot: 'scene', label: 'Scene', options: [o('forge', 'The forge'), o('squat', 'Squat zone'), o('bench', 'Bench arena'), o('deadlift', 'Deadlift pit'), o('recovery', 'Recovery lab'), o('arena', 'Competition hall'), o('hall', 'Hall of fame')] },
];
/** Which achievement unlocks an item, if any. */
export const UNLOCKED_BY: Record<string, (typeof ACHIEVEMENTS)[number][]> = {};
for (const a of ACHIEVEMENTS) if (a.unlocks) (UNLOCKED_BY[a.unlocks] ??= []).push(a);
export const isUnlocked = (slot: string, id: string, unlocked: Record<string, unknown>) => {
  const by = UNLOCKED_BY[`${slot}:${id}`];
  return !by || by.some((a) => unlocked[a.id]);
};
export const colorOf = (slot: keyof AvatarConfig, id: string) => WARDROBE.find((w) => w.slot === slot)?.options.find((x) => x.id === id)?.color ?? '#16171B';
