/**
 * Records docs/demo.gif and docs/saturn.png from the running app.
 *
 *   npm start                        (in another terminal)
 *   node scripts/record_demo.mjs     (needs the playwright package and ffmpeg)
 *
 * Nobody speaks during the recording: a stand-in for the browser's speech
 * recognition delivers the sentences. Everything after that is the real app.
 */

import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright';

const URL_APP = process.env.APP_URL ?? 'http://localhost:3000/';
const DOCS = fileURLToPath(new URL('../docs/', import.meta.url));
const FPS = 12;
const frames = mkdtempSync(join(tmpdir(), 'solar-'));

const browser = await chromium.launch({
  channel: 'chromium',
  args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1120, height: 630 }, locale: 'es-ES' });
page.on('pageerror', (err) => {
  throw err;
});

// Virtual time: every frame lasts exactly 1/FPS s, however long it takes to draw
await page.clock.install();
await page.addInitScript(() => {
  let seed = 7;
  Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  navigator.mediaDevices.getUserMedia = async () =>
    new AudioContext().createMediaStreamDestination().stream;

  window.SpeechRecognition = class {
    constructor() {
      window.recognizer = this;
    }
    start() {
      this.onstart?.();
    }
    stop() {}
  };
  window.hear = (transcript, isFinal) => {
    const result = Object.assign([{ transcript }], { isFinal });
    window.recognizer.onresult({ resultIndex: 0, results: [result] });
  };
  Object.defineProperty(window, 'speechSynthesis', { value: undefined });

  addEventListener('DOMContentLoaded', () => {
    const pointer = document.createElement('div');
    pointer.innerHTML =
      '<svg width="22" height="28" viewBox="0 0 22 28"><path d="M2 2v20l5-5 4 9 4-2-4-8h7z" fill="#fff" stroke="#000" stroke-width="1.5"/></svg>';
    pointer.style.cssText = 'position:fixed;left:-50px;top:0;z-index:999;pointer-events:none';
    document.body.append(pointer);
    addEventListener('mousemove', (event) => {
      pointer.style.left = `${event.clientX}px`;
      pointer.style.top = `${event.clientY}px`;
    });
  });
});

await page.goto(URL_APP, { waitUntil: 'networkidle' });
await page.click('#btn-start');
await page.clock.runFor(500);

let count = 0;
async function record(seconds, onFrame = () => {}) {
  const total = Math.round(seconds * FPS);
  for (let i = 1; i <= total; i++) {
    await onFrame(i / total);
    await page.clock.runFor(1000 / FPS);
    const name = `${String(count++).padStart(4, '0')}.png`;
    await page.screenshot({ path: join(frames, name) });
  }
}

async function say(sentence, seconds) {
  const words = sentence.split(' ');
  await record(seconds, (t) => {
    const heard = words.slice(0, Math.ceil(t * words.length)).join(' ');
    return page.evaluate((text) => window.hear(text, false), heard);
  });
  await page.evaluate((text) => window.hear(text, true), sentence);
}

async function movePointer(from, to, seconds) {
  await record(seconds, (t) => {
    const eased = t * t * (3 - 2 * t);
    return page.mouse.move(
      from[0] + (to[0] - from[0]) * eased,
      from[1] + (to[1] - from[1]) * eased
    );
  });
}

// Where Saturn is when the pointer arrives (time is virtual, so always the same)
const SATURN = [926, 265];

await record(0.8);
await movePointer([700, 520], SATURN, 1.2);
await say('Explorador, información de este planeta', 1.2);
await record(3.4);
await page.screenshot({ path: join(DOCS, 'saturn.png') });
await say('anillos', 0.6);
await record(2.2);
await say('Explorador, resetear zoom', 0.8);
await record(2);
await browser.close();

const input = ['-framerate', String(FPS), '-i', join(frames, '%04d.png')];
const filter =
  'scale=800:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=160:stats_mode=diff[p];' +
  '[b][p]paletteuse=dither=none:diff_mode=rectangle';
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...input, '-vf', filter, join(DOCS, 'demo.gif')]);
if (process.env.KEEP_FRAMES) console.log(frames);
else rmSync(frames, { recursive: true });
