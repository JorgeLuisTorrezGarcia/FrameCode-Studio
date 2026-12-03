import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractCuesFromTsx,
  formatAsSrt,
  formatAsVtt,
  insertSubtitleCuesIntoTsx,
  parseSubtitleFile,
} from './subtitles';

test('parseSubtitleFile parses both SRT and WebVTT cues accurately', () => {
  const srt = `1
00:00:01,500 --> 00:00:04,000
Hola desde Santa Cruz

2
00:00:04,500 --> 00:00:07,250
<b>Preguntale a Simu</b>
qué micro tomar`;

  const cues = parseSubtitleFile(srt);
  assert.equal(cues.length, 2);
  assert.equal(cues[0].startSec, 1.5);
  assert.equal(cues[0].endSec, 4);
  assert.equal(cues[0].text, 'Hola desde Santa Cruz');
  assert.equal(cues[1].text, 'Preguntale a Simu qué micro tomar');

  const vtt = `WEBVTT

00:02.000 --> 00:05.500 align:middle
Mostrame la línea 72`;
  const vttCues = parseSubtitleFile(vtt);
  assert.equal(vttCues.length, 1);
  assert.equal(vttCues[0].startSec, 2);
  assert.equal(vttCues[0].endSec, 5.5);
  assert.equal(vttCues[0].text, 'Mostrame la línea 72');
});

test('insertSubtitleCuesIntoTsx and extractCuesFromTsx round-trip cleanly with SRT/VTT export', () => {
  const baseTsx = `import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';

export const Main: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: '#0B0F17' }}>
  </AbsoluteFill>
);`;

  const cues = [
    { index: 1, startSec: 1, endSec: 3, text: 'Primera frase' },
    { index: 2, startSec: 3.5, endSec: 6, text: 'Segunda frase' },
  ];

  const inserted = insertSubtitleCuesIntoTsx(baseTsx, cues, 30);
  assert.equal(inserted.insertedCount, 2);
  assert.equal(inserted.maxEndFrame, 180);
  assert.ok(inserted.tsxCode.includes("import { KineticCaptions } from '@framecode/elements';"));

  const extracted = extractCuesFromTsx(inserted.tsxCode, 30);
  assert.equal(extracted.length, 2);
  assert.equal(extracted[0].startSec, 1);
  assert.equal(extracted[0].endSec, 3);
  assert.equal(extracted[1].text, 'Segunda frase');

  const srtOut = formatAsSrt(extracted);
  assert.ok(srtOut.includes('00:00:01,000 --> 00:00:03,000'));
  const vttOut = formatAsVtt(extracted);
  assert.ok(vttOut.startsWith('WEBVTT'));
  assert.ok(vttOut.includes('00:00:03.500 --> 00:00:06.000'));
});
