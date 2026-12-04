import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import { GridBackdrop, AnimatedTitle, MathFormulaCard, CodeHighlighter, MetricBarChart } from '@framecode/elements';

export const GradientLesson: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: '#090D16' }}>
      <Sequence from={0} durationInFrames={240}>
        <GridBackdrop baseColor="#090D16" gridColor="#1E293B" glowColor="#6366F1" cellSize={72} particleCount={10} showGlow={true} />
      </Sequence>
      <Sequence from={0} durationInFrames={70}>
        <AnimatedTitle title="Descenso de Gradiente" subtitle="Fundamentos de entrenamiento en redes neuronales" accentColor="#F59E0B" textColor="#F1F5F9" fontSize={64} align="center" xOffset={0} yOffset={0} scale={1} />
      </Sequence>
      <Sequence from={65} durationInFrames={90}>
        <MathFormulaCard label="Regla de actualización" formula="θ_{t+1} = θ_t − η · ∇J(θ_t)" caption="El parámetro η controla el tamaño del paso en dirección opuesta al gradiente." accentColor="#F59E0B" yOffset={0} />
      </Sequence>
      <Sequence from={145} durationInFrames={95}>
        <CodeHighlighter filename="optimizer.ts" codeSnippet="const nextW = weights - learningRate * gradient;" highlightLine={1} accentColor="#3B82F6" fontSize={24} />
      </Sequence>
    </AbsoluteFill>
  );
};
