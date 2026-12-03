import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import { GridBackdrop, AnimatedTitle, KineticCaptions } from '@framecode/elements';

export const SimuVertical: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: '#0B1120' }}>
      <Sequence from={0} durationInFrames={180}>
        <GridBackdrop baseColor="#0B1120" gridColor="#1E293B" glowColor="#10B981" cellSize={56} particleCount={12} showGlow={true} />
      </Sequence>
      <Sequence from={0} durationInFrames={120}>
        <AnimatedTitle title="Rutas SIMU" subtitle="Cobertura metropolitana unificada" accentColor="#10B981" textColor="#F8FAFC" fontSize={58} align="center" xOffset={0} yOffset={-120} scale={1} />
      </Sequence>
      <Sequence from={20} durationInFrames={150}>
        <KineticCaptions transcript="Diseño adaptable automático para formato vertical 9:16" highlightColor="#38BDF8" fontSize={36} yOffset={300} />
      </Sequence>
    </AbsoluteFill>
  );
};
