import test from 'node:test';
import assert from 'node:assert/strict';
import {
  interpolate,
  interpolateColors,
  spring,
  seededRandom,
  formatTimecode,
  evaluateKeyframes,
  Easing,
} from './remotionMath';

test('formatTimecode formats frames deterministically at 30fps', () => {
  assert.equal(formatTimecode(0, 30), '00:00:00:00');
  assert.equal(formatTimecode(45, 30), '00:00:01:15');
  assert.equal(formatTimecode(1800, 30), '00:01:00:00');
});

test('interpolate supports clamping and cubic easing', () => {
  assert.equal(
    interpolate(-5, [0, 30], [0, 100], { extrapolateLeft: 'clamp' }),
    0
  );
  assert.equal(
    interpolate(60, [0, 30], [0, 100], { extrapolateRight: 'clamp' }),
    100
  );
  const mid = interpolate(15, [0, 30], [0, 100], {
    easing: Easing.out(Easing.cubic),
  });
  assert.ok(mid > 80 && mid < 95, `Expected eased mid > 80, got ${mid}`);
});

test('interpolateColors blends hex colors cleanly', () => {
  const half = interpolateColors(15, [0, 30], ['#000000', '#ffffff']);
  assert.equal(half, 'rgba(128, 128, 128, 1)');
});

test('spring is strictly deterministic out-of-order (QA-02)', () => {
  const direct = spring({
    frame: 18,
    fps: 30,
    config: { damping: 12, stiffness: 110 },
  });
  // Evaluate other frames first to ensure zero shared mutable state
  spring({ frame: 5, fps: 30 });
  spring({ frame: 100, fps: 30 });
  const outOfOrder = spring({
    frame: 18,
    fps: 30,
    config: { damping: 12, stiffness: 110 },
  });
  assert.equal(direct, outOfOrder);
  assert.equal(spring({ frame: 0, fps: 30 }), 0);
});

test('seededRandom returns identical sequence for same seed', () => {
  assert.equal(seededRandom('simu-particle-1'), seededRandom('simu-particle-1'));
  assert.notEqual(
    seededRandom('simu-particle-1'),
    seededRandom('simu-particle-2')
  );
});

test('evaluateKeyframes interpolates piecewise keyframes', () => {
  const val = evaluateKeyframes(
    [
      { frame: 0, value: 0, easing: 'linear' },
      { frame: 30, value: 100, easing: 'linear' },
      { frame: 60, value: 50, easing: 'linear' },
    ],
    45,
    30
  );
  assert.equal(val, 75);
});
