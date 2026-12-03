import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_LAB_EXPERIMENTS } from './seedLabExperiments.ts';
import { SEED_LIBRARY_ELEMENTS } from '../src/library/seedLibrary.ts';
import { SEED_PROJECTS } from '../src/library/seedProjects.ts';
import { runLabExperiment } from './labValidators.ts';

test('SEED_LAB_EXPERIMENTS defines LAB-01 through LAB-14 starting pending', () => {
  assert.equal(SEED_LAB_EXPERIMENTS.length, 14);
  for (let i = 1; i <= 14; i++) {
    const expectedId = `LAB-${String(i).padStart(2, '0')}`;
    assert.equal(SEED_LAB_EXPERIMENTS[i - 1].id, expectedId);
    assert.equal(SEED_LAB_EXPERIMENTS[i - 1].status, 'pending');
  }
});

test('all 14 laboratory hypothesis validators pass deterministically in isolation', async () => {
  const usageMap: Record<string, string[]> = {
    AnimatedTitle: ['SIMU', 'Machine Learning'],
    GridBackdrop: ['SIMU', 'Publicidad'],
  };

  for (const exp of SEED_LAB_EXPERIMENTS) {
    const outcome = await runLabExperiment(exp, {
      activeProject: SEED_PROJECTS[0],
      usageMap,
      libraryElements: SEED_LIBRARY_ELEMENTS,
    });
    assert.equal(
      outcome.passed,
      true,
      `${exp.id} failed unexpectedly: ${outcome.evidence.join(' | ')}`
    );
    assert.ok(outcome.evidence.length >= 2, `${exp.id} must produce evidence`);
  }
});
