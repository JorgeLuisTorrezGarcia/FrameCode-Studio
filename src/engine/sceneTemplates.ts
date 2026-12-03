import type { ParsedJsxElement, SceneTemplate } from '../types/studio';

export const SEED_SCENE_TEMPLATES: SceneTemplate[] = [
  {
    id: 'tpl-avatar-captions',
    name: 'Presentador 3D + Subtítulos',
    description:
      'Fondo de retícula, avatar 3D en busto centrado y subtítulos cinéticos inferiores.',
    category: 'Presentación',
    durationInFrames: 150,
    createdAt: '2026-12-01',
    elements: [
      {
        componentName: 'GridBackdrop',
        fromOffset: 0,
        durationInFrames: 150,
        props: {
          baseColor: '#0B0F17',
          gridColor: '#1E293B',
          glowColor: '#10B981',
          cellSize: 64,
          particleCount: 16,
          showGlow: true,
        },
      },
      {
        componentName: 'Avatar3D',
        fromOffset: 0,
        durationInFrames: 150,
        props: {
          src: '',
          speaking: true,
          talkIntensity: 1,
          gestureStrength: 0.85,
          cameraPreset: 'bust',
          positionPreset: 'center',
          scale: 1,
          accentColor: '#10B981',
          showBackdropCard: true,
          showSpeechRing: true,
        },
      },
      {
        componentName: 'KineticCaptions',
        fromOffset: 6,
        durationInFrames: 138,
        props: {
          transcript: 'Presenta tu producto con un avatar 3D y subtítulos exactos',
          highlightColor: '#10B981',
          fontSize: 34,
          yOffset: 260,
        },
      },
    ],
  },
  {
    id: 'tpl-product-demo-pip',
    name: 'Demo Web + Presentador PiP',
    description:
      'Ventana de navegador animada con presentador 3D en esquina inferior derecha y placa inferior.',
    category: 'Software & SaaS',
    durationInFrames: 180,
    createdAt: '2026-12-01',
    elements: [
      {
        componentName: 'BrowserMockup',
        fromOffset: 0,
        durationInFrames: 180,
        props: {
          url: 'https://app.miproyecto.local',
          headline: 'Panel de Control en Tiempo Real',
          metricLabel: 'Usuarios activos',
          metricValue: '1,420',
          accentColor: '#3B82F6',
          scale: 0.92,
        },
      },
      {
        componentName: 'Avatar3D',
        fromOffset: 0,
        durationInFrames: 180,
        props: {
          src: '',
          speaking: true,
          cameraPreset: 'bust',
          positionPreset: 'bottom-right',
          scale: 0.95,
          accentColor: '#3B82F6',
          showBackdropCard: true,
          showSpeechRing: true,
        },
      },
      {
        componentName: 'LowerThird',
        fromOffset: 10,
        durationInFrames: 140,
        props: {
          name: 'Demo Interactiva',
          role: 'Flujo completo en tiempo real',
          accentColor: '#3B82F6',
          align: 'left',
        },
      },
    ],
  },
  {
    id: 'tpl-title-metrics',
    name: 'Titular + Gráfico de Métricas',
    description:
      'Entrada tipográfica seguida de un gráfico de barras animado con métricas clave.',
    category: 'Datos y Pitch',
    durationInFrames: 180,
    createdAt: '2026-12-01',
    elements: [
      {
        componentName: 'AnimatedTitle',
        fromOffset: 0,
        durationInFrames: 75,
        props: {
          title: 'Resultados del Trimestre',
          subtitle: 'Crecimiento medido fotograma a fotograma',
          accentColor: '#2563EB',
          textColor: '#F8FAFC',
          fontSize: 64,
          align: 'center',
        },
      },
      {
        componentName: 'MetricBarChart',
        fromOffset: 70,
        durationInFrames: 110,
        props: {
          heading: 'Rendimiento por Módulo',
          series: 'Velocidad:92,Precisión:88,Adopción:79,Retención:85',
          unit: '%',
          barColor: '#10B981',
        },
      },
    ],
  },
];

export function buildSceneTemplateFromElements(
  name: string,
  description: string,
  category: string,
  elements: ParsedJsxElement[]
): SceneTemplate {
  const nonAudio = elements.filter((el) => el.componentName !== 'Audio');
  const source = nonAudio.length > 0 ? nonAudio : elements;
  const minFrom =
    source.length > 0 ? Math.min(...source.map((el) => el.from)) : 0;
  const maxEnd =
    source.length > 0
      ? Math.max(...source.map((el) => el.from + el.durationInFrames))
      : 120;

  return {
    id: `tpl-${Date.now().toString(36)}`,
    name: name.trim(),
    description: description.trim() || 'Plantilla guardada desde composición.',
    category: category.trim() || 'Personalizada',
    durationInFrames: Math.max(30, maxEnd - minFrom),
    createdAt: new Date().toISOString().slice(0, 10),
    elements: source.map((el) => ({
      componentName: el.componentName,
      fromOffset: Math.max(0, el.from - minFrom),
      durationInFrames: el.durationInFrames,
      props: { ...el.props },
    })),
  };
}

function formatTemplateProp(value: string | number | boolean): string {
  if (typeof value === 'string') {
    return `"${value.replace(/"/g, '\\"')}"`;
  }
  if (typeof value === 'number') return `{${value}}`;
  return `{${value ? 'true' : 'false'}}`;
}

export function insertSceneTemplateIntoTsx(
  tsxCode: string,
  template: SceneTemplate,
  insertAtFrame: number,
  knownLibraryImports?: Set<string>
): { tsxCode: string; endFrame: number } {
  let updated = tsxCode;
  const neededSymbols = Array.from(
    new Set(
      template.elements
        .map((e) => e.componentName)
        .filter((name) =>
          knownLibraryImports ? knownLibraryImports.has(name) : name !== 'Audio'
        )
    )
  );

  if (neededSymbols.length > 0) {
    const existingImportRegex =
      /import\s*\{([^}]+)\}\s*from\s*['"]@framecode\/elements['"];?/;
    const match = existingImportRegex.exec(updated);
    if (match) {
      const syms = match[1]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      for (const sym of neededSymbols) {
        if (!syms.includes(sym)) syms.push(sym);
      }
      updated = updated.replace(
        existingImportRegex,
        `import { ${syms.join(', ')} } from '@framecode/elements';`
      );
    } else {
      const remotionImport = /import[^\n]+from\s*['"]remotion['"];?\n?/;
      const importLine = `import { ${neededSymbols.join(', ')} } from '@framecode/elements';\n`;
      if (remotionImport.test(updated)) {
        updated = updated.replace(remotionImport, (m) => `${m}${importLine}`);
      } else {
        updated = `${importLine}${updated}`;
      }
    }
  }

  let endFrame = insertAtFrame;
  const jsxBlocks = template.elements.map((el) => {
    const absFrom = Math.max(0, Math.round(insertAtFrame + el.fromOffset));
    const dur = Math.max(15, Math.round(el.durationInFrames));
    endFrame = Math.max(endFrame, absFrom + dur);
    const propsInline = Object.entries(el.props)
      .map(([k, v]) => `${k}=${formatTemplateProp(v)}`)
      .join(' ');
    return `      <Sequence from={${absFrom}} durationInFrames={${dur}}>\n        <${el.componentName}${propsInline ? ` ${propsInline}` : ''} />\n      </Sequence>`;
  });

  const blockText = '\n' + jsxBlocks.join('\n');
  const closingIdx = updated.lastIndexOf('</AbsoluteFill>');
  if (closingIdx !== -1) {
    updated =
      updated.slice(0, closingIdx) +
      blockText +
      '\n    ' +
      updated.slice(closingIdx);
  } else {
    const divIdx = updated.lastIndexOf('</div>');
    if (divIdx !== -1) {
      updated =
        updated.slice(0, divIdx) +
        blockText +
        '\n    ' +
        updated.slice(divIdx);
    }
  }

  return { tsxCode: updated, endFrame };
}
