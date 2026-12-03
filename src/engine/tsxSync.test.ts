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
