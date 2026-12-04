import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateTsxDeterminism,
  extractExplicitElements,
  updateElementPropInTsx,
  updateSequenceTimingInTsx,
  insertLibraryElementIntoTsx,
  extractImportedLibrarySymbols,
  createEmptyCompositionTsx,
  computeMaxSequenceEndFrame,
} from './tsxSync';

const SAMPLE_TSX = `import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import { AnimatedTitle } from '@framecode/elements';

export const MainComposition: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: '#0B0F17' }}>
      <Sequence from={0} durationInFrames={120}>
        <AnimatedTitle title="SIMU Movilidad" accentColor="#2563EB" fontSize={64} />
      </Sequence>
    </AbsoluteFill>
  );
};
`;

test('validateTsxDeterminism rejects non-deterministic APIs and unbalanced braces', () => {
  const badRandom = SAMPLE_TSX.replace('SIMU Movilidad', '${Math.random()}');
  const resRandom = validateTsxDeterminism(badRandom);
  assert.equal(resRandom.valid, false);
  assert.ok(resRandom.errors.some((e) => e.includes('Math.random')));

  const badDate = `${SAMPLE_TSX}\nconst now = Date.now();`;
  const resDate = validateTsxDeterminism(badDate);
  assert.equal(resDate.valid, false);

  const good = validateTsxDeterminism(SAMPLE_TSX);
  assert.equal(good.valid, true);
});

test('extractExplicitElements parses Sequence and props from TSX source of truth', () => {
  const elements = extractExplicitElements(SAMPLE_TSX);
  assert.equal(elements.length, 1);
  assert.equal(elements[0].componentName, 'AnimatedTitle');
  assert.equal(elements[0].from, 0);
  assert.equal(elements[0].durationInFrames, 120);
  assert.equal(elements[0].props.title, 'SIMU Movilidad');
  assert.equal(elements[0].props.fontSize, 64);
});

test('updateElementPropInTsx preserves TSX structure and updates target prop (QA-03)', () => {
  const updated = updateElementPropInTsx(SAMPLE_TSX, 0, 'title', 'SIMU v2');
  const parsed = extractExplicitElements(updated);
  assert.equal(parsed[0].props.title, 'SIMU v2');
  assert.equal(parsed[0].props.fontSize, 64);
});

test('updateSequenceTimingInTsx updates Sequence from and durationInFrames', () => {
  const updated = updateSequenceTimingInTsx(SAMPLE_TSX, 0, 30, 90);
  const parsed = extractExplicitElements(updated);
  assert.equal(parsed[0].from, 30);
  assert.equal(parsed[0].durationInFrames, 90);
});

test('insertLibraryElementIntoTsx adds shared import without duplication (QA-04, QA-11)', () => {
  const empty = createEmptyCompositionTsx('Demo');
  const withFirst = insertLibraryElementIntoTsx(
    empty,
    'AnimatedTitle',
    { title: 'Hola', fontSize: 56 },
    0,
    120
  );
  const withSecond = insertLibraryElementIntoTsx(
    withFirst,
    'CodeHighlighter',
    { language: 'typescript', theme: 'dark' },
    90,
    150
  );
  const symbols = extractImportedLibrarySymbols(withSecond);
  assert.deepEqual(symbols, ['AnimatedTitle', 'CodeHighlighter']);
  const elements = extractExplicitElements(withSecond);
  assert.equal(elements.length, 2);
});

test('removeElementFromTsx removes target JSX sequence without corrupting siblings', async () => {
  const { removeElementFromTsx } = await import('./tsxSync');
  const empty = createEmptyCompositionTsx('RemoveDemo');
  const withTwo = insertLibraryElementIntoTsx(
    insertLibraryElementIntoTsx(empty, 'AnimatedTitle', { title: 'A' }, 0, 90),
    'LowerThird',
    { name: 'B' },
    90,
    90
  );
  const afterRemove = removeElementFromTsx(withTwo, 0);
  const remaining = extractExplicitElements(afterRemove);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].componentName, 'LowerThird');
});

test('extractExplicitElements resolves top-level and local constants for src, audioSrc, and Sequence timing', () => {
  const tsxWithConstants = `import React from 'react';
import { AbsoluteFill, Audio, Sequence } from 'remotion';
import { Avatar3D } from '@framecode/elements';

const GHOST_MODEL = '/workspace/simu/public/fantasmita-simu.glb';
const MUSIC_AUDIO = '/workspace/simu/public/musica.wav';
const INTRO_DUR = 99;
const TALKING = true;

export const MainComposition: React.FC = () => {
  const VOICE_AUDIO = \`/workspace/simu/public/voz.wav\`;
  return (
    <AbsoluteFill>
      <Sequence from={0} durationInFrames={630}>
        <Audio src={MUSIC_AUDIO} role="music" volume={0.32} />
      </Sequence>
      <Sequence from={0} durationInFrames={INTRO_DUR}>
        <Avatar3D src={GHOST_MODEL} audioSrc={VOICE_AUDIO} speaking={TALKING} />
      </Sequence>
    </AbsoluteFill>
  );
};
`;
  const elements = extractExplicitElements(tsxWithConstants);
  assert.equal(elements.length, 2);
  assert.equal(elements[0].componentName, 'Audio');
  assert.equal(elements[0].props.src, '/workspace/simu/public/musica.wav');
  assert.equal(elements[1].componentName, 'Avatar3D');
  assert.equal(elements[1].durationInFrames, 99);
  assert.equal(
    elements[1].props.src,
    '/workspace/simu/public/fantasmita-simu.glb'
  );
  assert.equal(elements[1].props.audioSrc, '/workspace/simu/public/voz.wav');
  assert.equal(elements[1].props.speaking, true);
});

test('computeMaxSequenceEndFrame calculates furthest sequence end including constants', () => {
  const tsx = `import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import { AnimatedTitle } from '@framecode/elements';

const OUTRO_START = 420;
const OUTRO_LEN = 180;

export const MainComposition: React.FC = () => (
  <AbsoluteFill>
    <Sequence from={0} durationInFrames={150}>
      <AnimatedTitle title="Intro" />
    </Sequence>
    <Sequence from={OUTRO_START} durationInFrames={OUTRO_LEN}>
      <AnimatedTitle title="Outro" />
    </Sequence>
  </AbsoluteFill>
);
`;
  assert.equal(computeMaxSequenceEndFrame(tsx), 600);
  assert.equal(computeMaxSequenceEndFrame(SAMPLE_TSX), 120);
  assert.equal(computeMaxSequenceEndFrame('export const Empty = () => null;'), 0);
});
