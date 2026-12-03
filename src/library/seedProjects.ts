import type { StudioProject } from '../types/studio';

export const SEED_PROJECTS: StudioProject[] = [
  {
    meta: {
      id: 'simu',
      name: 'SIMU — Sistema Interactivo de Movilidad Urbana',
      description:
        'Presentación y demostración de producto web SIMU utilizando componentes compartidos de @framecode/elements.',
      category: 'Demostración de Software',
      brandId: 'simu-brand',
      createdAt: '2026-11-28T10:00:00Z',
      updatedAt: '2026-11-30T08:45:00Z',
      dependencies: {
        remotion: '^4.0.0',
        '@framecode/elements': '^1.2.0',
      },
    },
    assets: [
      {
        id: 'asset-simu-logo',
        name: 'simu-emblema.svg',
        type: 'svg',
        url: '/workspace/simu/public/simu-emblema.svg',
        note: 'Vector institucional de movilidad urbana',
      },
      {
        id: 'asset-simu-narration',
        name: 'locucion-intro-simu.wav',
        type: 'audio',
        url: '/workspace/simu/public/audio/locucion-intro.wav',
        durationSec: 12,
        note: 'Pista guía de locución 48kHz',
      },
    ],
    compositions: [
      {
        id: 'simu-demo-16x9',
        name: 'SIMU Demo Principal',
        width: 1920,
        height: 1080,
        fps: 30,
        durationInFrames: 300,
        entryFile: 'src/Compositions/SimuDemo.tsx',
        backgroundColor: '#0B1120',
        tsxCode: `import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import {
  GridBackdrop,
  AnimatedTitle,
  BrowserMockup,
  LowerThird,
  KineticCaptions,
  CallToActionBadge
} from '@framecode/elements';

export const SimuDemo: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: '#0B1120' }}>
      <Sequence from={0} durationInFrames={300}>
        <GridBackdrop baseColor="#0B1120" gridColor="#1E293B" glowColor="#2563EB" cellSize={64} particleCount={14} showGlow={true} />
      </Sequence>
      <Sequence from={0} durationInFrames={95}>
        <AnimatedTitle title="SIMU Movilidad" subtitle="Gestión inteligente de transporte urbano en tiempo real" accentColor="#10B981" textColor="#F8FAFC" fontSize={72} align="center" xOffset={0} yOffset={-20} scale={1} />
      </Sequence>
      <Sequence from={85} durationInFrames={140}>
        <BrowserMockup url="https://simu.movilidad.local/despacho" headline="Panel de Control Metropolitano" metricLabel="Unidades en ruta" metricValue="142 activas" accentColor="#10B981" cursorX={64} cursorY={52} scale={1} />
      </Sequence>
      <Sequence from={95} durationInFrames={110}>
        <LowerThird name="SIMU · Telemetría Viva" role="Sincronización GPS por corredor troncal" accentColor="#0EA5E9" align="left" />
      </Sequence>
      <Sequence from={15} durationInFrames={75}>
        <KineticCaptions transcript="Visualiza rutas urbanas con precisión programática en cada fotograma" highlightColor="#10B981" fontSize={32} yOffset={340} />
      </Sequence>
      <Sequence from={215} durationInFrames={85}>
        <CallToActionBadge headline="Movilidad urbana basada en datos" ctaText="Explorar plataforma" domain="simu.movilidad.local" accentColor="#2563EB" />
      </Sequence>
    </AbsoluteFill>
  );
};
`,
      },
      {
        id: 'simu-vertical-9x16',
        name: 'SIMU Cápsula Vertical',
        width: 1080,
        height: 1920,
        fps: 30,
        durationInFrames: 180,
        entryFile: 'src/Compositions/SimuVertical.tsx',
        backgroundColor: '#0B1120',
        tsxCode: `import React from 'react';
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
`,
      },
    ],
  },
  {
    meta: {
      id: 'machine-learning',
      name: 'Machine Learning — Gradiente Descendente',
      description:
        'Cápsula educativa sobre optimización numérica combinando bloques de código, fórmulas y gráficos.',
      category: 'Educación Técnica',
      brandId: 'edu-tech-brand',
      createdAt: '2026-11-29T14:20:00Z',
      updatedAt: '2026-11-30T07:10:00Z',
      dependencies: {
        remotion: '^4.0.0',
        '@framecode/elements': '^1.2.0',
      },
    },
    assets: [],
    compositions: [
      {
        id: 'ml-gradient-16x9',
        name: 'Optimización por Gradiente',
        width: 1920,
        height: 1080,
        fps: 30,
        durationInFrames: 240,
        entryFile: 'src/Compositions/GradientLesson.tsx',
        backgroundColor: '#090D16',
        tsxCode: `import React from 'react';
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
`,
      },
    ],
  },
  {
    meta: {
      id: 'publicidad-lanzamiento',
      name: 'Publicidad — Lanzamiento Producto',
      description:
        'Pieza promocional de alto impacto con métricas comparativas y cierre comercial.',
      category: 'Publicidad',
      brandId: 'editorial-light-brand',
      createdAt: '2026-11-29T18:00:00Z',
      updatedAt: '2026-11-30T08:00:00Z',
      dependencies: {
        remotion: '^4.0.0',
        '@framecode/elements': '^1.2.0',
      },
    },
    assets: [],
    compositions: [
      {
        id: 'pub-promo-1x1',
        name: 'Campaña Cuadrada 1:1',
        width: 1080,
        height: 1080,
        fps: 30,
        durationInFrames: 180,
        entryFile: 'src/Compositions/PromoSquare.tsx',
        backgroundColor: '#0B1120',
        tsxCode: `import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import { GridBackdrop, MetricBarChart, CallToActionBadge } from '@framecode/elements';

export const PromoSquare: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: '#0B1120' }}>
      <Sequence from={0} durationInFrames={180}>
        <GridBackdrop baseColor="#0B1120" gridColor="#1E293B" glowColor="#2563EB" cellSize={60} particleCount={16} showGlow={true} />
      </Sequence>
      <Sequence from={0} durationInFrames={100}>
        <MetricBarChart heading="Eficiencia de Renderizado" series="Plantilla A:74,Nativo:91,Híbrido:96,Batch:88" unit="%" barColor="#2563EB" />
      </Sequence>
      <Sequence from={95} durationInFrames={85}>
        <CallToActionBadge headline="Automatiza tu producción visual" ctaText="Comenzar ahora" domain="framecode.studio" accentColor="#2563EB" />
      </Sequence>
    </AbsoluteFill>
  );
};
`,
      },
    ],
  },
];
