import assert from 'node:assert/strict';
import test from 'node:test';
import { adaptTsxForAspectRatio } from './aspectAdapter';
import { extractExplicitElements } from './tsxSync';

test('adaptTsxForAspectRatio adjusts Avatar3D, AnimatedTitle, and KineticCaptions for 9:16 vertical', () => {
  const horizontalTsx = `import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import { AnimatedTitle, Avatar3D, BrowserMockup, KineticCaptions } from '@framecode/elements';

export const Demo: React.FC = () => (
  <AbsoluteFill>
    <Sequence from={0} durationInFrames={120}>
      <BrowserMockup scale={1} />
    </Sequence>
    <Sequence from={0} durationInFrames={120}>
      <AnimatedTitle title="Hola" fontSize={74} align="left" yOffset={0} />
    </Sequence>
    <Sequence from={0} durationInFrames={120}>
      <Avatar3D positionPreset="right" scale={1} />
    </Sequence>
    <Sequence from={0} durationInFrames={120}>
      <KineticCaptions transcript="Texto" fontSize={34} yOffset={240} />
    </Sequence>
  </AbsoluteFill>
);`;

  const adapted = adaptTsxForAspectRatio(horizontalTsx, 1080, 1920);
  assert.equal(adapted.targetPreset, '9:16');
  assert.ok(adapted.adjustedCount > 0);

  const els = extractExplicitElements(adapted.tsxCode);
  const title = els.find((e) => e.componentName === 'AnimatedTitle')!;
  const avatar = els.find((e) => e.componentName === 'Avatar3D')!;
  const captions = els.find((e) => e.componentName === 'KineticCaptions')!;

  assert.equal(title.props.fontSize, 58);
  assert.equal(title.props.align, 'center');
  assert.equal(title.props.yOffset, -180);
  assert.equal(avatar.props.positionPreset, 'bottom-right');
  assert.equal(avatar.props.scale, 0.82);
  assert.equal(captions.props.yOffset, 540);
  assert.equal(captions.props.fontSize, 42);
});
