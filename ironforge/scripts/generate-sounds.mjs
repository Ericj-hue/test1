/**
 * Synthesises the app's sound effects as small WAV files.
 *
 *   node scripts/generate-sounds.mjs
 *
 * The sounds are generated from simple waveforms, so the app ships with no
 * third-party audio and needs no downloads. Tweak the recipes and re-run.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RATE = 44100;

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((value, index) => {
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, value)) * 32767), index * 2);
  });
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

/** Builds a sound by summing `voice(t)` over `seconds`, with a short fade at each end. */
function synth(seconds, voice) {
  const length = Math.round(seconds * RATE);
  const samples = new Array(length);
  for (let i = 0; i < length; i++) {
    const t = i / RATE;
    const fadeIn = Math.min(1, i / (RATE * 0.003));
    const fadeOut = Math.min(1, (length - i) / (RATE * 0.012));
    samples[i] = voice(t) * fadeIn * fadeOut;
  }
  return wav(samples);
}

const TAU = Math.PI * 2;
const sine = (frequency, t) => Math.sin(TAU * frequency * t);
const decay = (t, rate) => Math.exp(-t * rate);

// A repeatable pseudo-random source so the files are identical on every run.
let seed = 12345;
const noise = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2147483648 - 1;
};

const note = (frequency, t, start, rate = 7) =>
  t < start ? 0 : (sine(frequency, t - start) + 0.3 * sine(frequency * 2, t - start)) * decay(t - start, rate);

const sounds = {
  // A set is done: plates meeting, short and dry.
  set: synth(0.22, (t) => 0.4 * noise() * decay(t, 120) + 0.4 * sine(196, t) * decay(t, 24) + 0.22 * sine(1240, t) * decay(t, 40)),
  // Rest is over: two clear notes.
  rest: synth(0.7, (t) => 0.32 * (note(659.25, t, 0, 8) + note(987.77, t, 0.17, 6))),
  // A record: deep impact, then a rising metallic chord.
  record: synth(2.4, (t) => 0.5 * sine(52 - 8 * t, t) * decay(t, 2.4) + 0.2 * noise() * decay(t, 18) + 0.16 * (note(293.66, t, 0.28, 1.6) + note(440, t, 0.42, 1.6) + note(587.33, t, 0.56, 1.5) + note(880, t, 0.72, 1.6))),
  // A new rank or trophy.
  level: synth(1.5, (t) => 0.22 * (note(392, t, 0, 3) + note(523.25, t, 0.12, 3) + note(783.99, t, 0.24, 2.4))),
};

const directory = path.join(root, 'assets', 'sounds');
mkdirSync(directory, { recursive: true });
console.log('Generating sounds...');
for (const [name, buffer] of Object.entries(sounds)) {
  writeFileSync(path.join(directory, `${name}.wav`), buffer);
  console.log(`  assets/sounds/${name}.wav  (${(buffer.length / 1024).toFixed(0)} KB)`);
}
console.log('Done.');
