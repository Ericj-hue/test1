/** Saving everything to a file, and reading it back. Works with no connection. */
import * as DocumentPicker from 'expo-document-picker';
import { File as DeviceFile, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { completedResults, formatDate, formatDuration, totalFrameTime, type Match } from '@/engine';
import { sanitiseMatch, sanitiseProfiles, sanitiseSettings, sanitiseTournament } from '@/store/persistence';
import type { AppData } from '@/store';

export type FileOutcome = 'saved' | 'shared' | 'failed';

const APP_TAG = 'snooker-scoreboard';

export function backupText(data: AppData): string {
  return JSON.stringify({ app: APP_TAG, version: 1, createdAt: Date.now(), ...data });
}

/** Reads a backup, leaving out anything damaged. `null` when it is not one of ours. */
export function parseBackup(text: string): AppData | null {
  try {
    const raw = JSON.parse(text) as Record<string, unknown>;
    if (raw.app !== APP_TAG || !Array.isArray(raw.matches)) return null;
    const tournaments: unknown[] = Array.isArray(raw.tournaments) ? raw.tournaments : [];
    return {
      settings: sanitiseSettings(raw.settings),
      profiles: sanitiseProfiles(raw.profiles),
      matches: raw.matches.map(sanitiseMatch).filter((m) => m !== null),
      tournaments: tournaments.map(sanitiseTournament).filter((t) => t !== null),
    };
  } catch {
    return null;
  }
}

function cell(value: string | number): string {
  let text = String(value);
  // A leading =, +, - or @ would run as a formula in a spreadsheet.
  if (/^[=+\-@]/.test(text) && typeof value === 'string') text = `'${text}`;
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** One row per player per frame, for a spreadsheet. */
export function matchesCsv(matches: readonly Match[]): string {
  const rows: (string | number)[][] = [
    ['Date', 'Match', 'Best of', 'Frame', 'Player', 'Points', 'Highest break', 'Fouls', 'Frame won', 'Match won', 'Playing time'],
  ];
  for (const match of matches) {
    if (match.status !== 'finished') continue;
    const total = totalFrameTime(match);
    completedResults(match).forEach((result, index) => {
      for (const p of match.config.players) {
        const s = result.stats[p.id];
        if (!s) continue;
        rows.push([
          formatDate(match.finishedAt ?? match.updatedAt),
          match.config.players.map((x) => x.name).join(' v '),
          match.config.bestOf,
          index + 1,
          p.name,
          s.points,
          s.highestBreak,
          s.foulsCommitted,
          result.winnerId === p.id ? 'Yes' : 'No',
          match.winnerIds.includes(p.id) ? 'Yes' : 'No',
          total === null ? '' : formatDuration(total),
        ]);
      }
    });
  }
  return rows.map((row) => row.map(cell).join(',')).join('\r\n');
}

/** Hands a text file to the share sheet (phones) or the downloads folder (browsers). */
export async function saveTextFile(name: string, text: string, mimeType: string): Promise<FileOutcome> {
  try {
    if (Platform.OS === 'web') {
      const blob = new Blob([text], { type: mimeType });
      const file = new File([blob], name, { type: mimeType });
      if (typeof navigator.canShare === 'function' && /iPhone|iPad|Android/.test(navigator.userAgent) && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
          return 'shared';
        } catch (error) {
          if (error instanceof Error && error.name === 'AbortError') return 'shared';
        }
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      return 'saved';
    }
    const file = new DeviceFile(Paths.cache, name);
    if (file.exists) file.delete();
    file.create();
    await file.write(text);
    if (!(await Sharing.isAvailableAsync())) return 'failed';
    await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: name });
    return 'shared';
  } catch {
    return 'failed';
  }
}

/** Lets the player choose a backup file. `null` when they cancel. */
export async function pickTextFile(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (Platform.OS === 'web') return asset.file ? asset.file.text() : (await fetch(asset.uri)).text();
  return new DeviceFile(asset.uri).text();
}
