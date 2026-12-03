import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import { GridBackdrop } from '@framecode/elements';
import { Escena2 } from './Escena2';

export const SimuDemo: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: '#0B0F17' }}>
      <Sequence from={0} durationInFrames={300}>
        <GridBackdrop baseColor='#0B0F17' accentColor='#10B981' />
      </Sequence>
      <Escena2 from={0} durationInFrames={120} />
    </AbsoluteFill>
  );
};
