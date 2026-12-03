import type { LibraryElement } from '../types/studio';

export const SEED_LIBRARY_ELEMENTS: LibraryElement[] = [
  {
    id: 'animated-title',
    name: 'Título Cinético',
    importName: 'AnimatedTitle',
    family: 'Typography',
    version: '1.2.0',
    description:
      'Titular principal con subtítulo y entrada elástica determinista adaptable a formatos 16:9, 9:16 y 1:1.',
    tags: ['título', 'intro', 'cinético', 'tipografía'],
    compatibleResolutions: ['16:9', '9:16', '1:1'],
    defaults: {
      title: 'FrameCode Studio',
      subtitle: 'Producción audiovisual programática con TSX',
      accentColor: '#2563EB',
      textColor: '#F8FAFC',
      fontSize: 68,
      align: 'center',
      xOffset: 0,
      yOffset: 0,
      scale: 1,
    },
    schemaFields: [
      { key: 'title', label: 'Título principal', group: 'Contenido', type: 'string', defaultValue: 'FrameCode Studio' },
      { key: 'subtitle', label: 'Subtítulo', group: 'Contenido', type: 'string', defaultValue: 'Producción audiovisual programática con TSX' },
      { key: 'fontSize', label: 'Tamaño de fuente', group: 'Tipografía', type: 'number', defaultValue: 68, min: 28, max: 120, step: 2 },
      { key: 'align', label: 'Alineación', group: 'Tipografía', type: 'select', defaultValue: 'center', options: ['left', 'center', 'right'] },
      { key: 'accentColor', label: 'Color de acento', group: 'Apariencia', type: 'color', defaultValue: '#2563EB' },
      { key: 'textColor', label: 'Color de texto', group: 'Apariencia', type: 'color', defaultValue: '#F8FAFC' },
      { key: 'xOffset', label: 'Desplazamiento X', group: 'Transformación', type: 'number', defaultValue: 0, min: -400, max: 400, step: 10 },
      { key: 'yOffset', label: 'Desplazamiento Y', group: 'Transformación', type: 'number', defaultValue: 0, min: -400, max: 400, step: 10 },
      { key: 'scale', label: 'Escala', group: 'Transformación', type: 'number', defaultValue: 1, min: 0.4, max: 2, step: 0.05 },
    ],
    code: `import React from 'react';
import { useCurrentFrame, useVideoConfig, spring, interpolate } from 'remotion';

export interface AnimatedTitleProps {
  title?: string;
  subtitle?: string;
  accentColor?: string;
  textColor?: string;
  fontSize?: number;
  align?: 'left' | 'center' | 'right';
  xOffset?: number;
  yOffset?: number;
  scale?: number;
}

export const AnimatedTitle: React.FC<AnimatedTitleProps> = ({
  title = 'FrameCode Studio',
  subtitle = 'Producción audiovisual programática',
  accentColor = '#2563EB',
  textColor = '#F8FAFC',
  fontSize = 68,
  align = 'center',
  xOffset = 0,
  yOffset = 0,
  scale = 1,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });
  const opacity = interpolate(frame, [0, 14], [0, 1], { extrapolateRight: 'clamp' });
  return (
    <div style={{ transform: \`translate(\${xOffset}px, \${yOffset + (1 - enter) * 32}px) scale(\${scale})\`, opacity, textAlign: align }}>
      <div style={{ width: 64, height: 4, background: accentColor, marginBottom: 20 }} />
      <h1 style={{ fontSize, color: textColor, fontWeight: 700, margin: 0 }}>{title}</h1>
      <p style={{ fontSize: fontSize * 0.36, color: '#94A3B8', marginTop: 14 }}>{subtitle}</p>
    </div>
  );
};`,
    readme: 'Elemento central tipográfico con entrada por resorte determinista y escalado proporcional.',
    updatedAt: '2026-11-30',
  },
  {
    id: 'grid-backdrop',
    name: 'Fondo Retícula Dinámica',
    importName: 'GridBackdrop',
    family: 'Backgrounds',
    version: '1.1.0',
    description:
      'Fondo arquitectónico con cuadrícula sutil, iluminación radial y partículas deterministas mediante seededRandom.',
    tags: ['fondo', 'retícula', 'partículas'],
    compatibleResolutions: ['16:9', '9:16', '1:1'],
    defaults: {
      baseColor: '#0B1120',
      gridColor: '#1E293B',
      glowColor: '#2563EB',
      cellSize: 64,
      particleCount: 14,
      showGlow: true,
    },
    schemaFields: [
      { key: 'baseColor', label: 'Fondo base', group: 'Apariencia', type: 'color', defaultValue: '#0B1120' },
      { key: 'gridColor', label: 'Color de líneas', group: 'Apariencia', type: 'color', defaultValue: '#1E293B' },
      { key: 'glowColor', label: 'Luz ambiental', group: 'Apariencia', type: 'color', defaultValue: '#2563EB' },
      { key: 'cellSize', label: 'Tamaño de celda', group: 'Transformación', type: 'number', defaultValue: 64, min: 24, max: 140, step: 4 },
      { key: 'particleCount', label: 'Nodos flotantes', group: 'Efectos', type: 'number', defaultValue: 14, min: 0, max: 40, step: 2 },
      { key: 'showGlow', label: 'Activar resplandor', group: 'Efectos', type: 'boolean', defaultValue: true },
    ],
    code: `import React from 'react';
import { AbsoluteFill, useCurrentFrame, random } from 'remotion';

export const GridBackdrop = ({ baseColor = '#0B1120', gridColor = '#1E293B', glowColor = '#2563EB', cellSize = 64 }) => {
  const frame = useCurrentFrame();
  return <AbsoluteFill style={{ backgroundColor: baseColor }} />;
};`,
    readme: 'Provee profundidad visual constante sin dependencias de video externo.',
    updatedAt: '2026-11-30',
  },
  {
    id: 'browser-mockup',
    name: 'Mockup Navegador Web',
    importName: 'BrowserMockup',
    family: 'UI & Mockups',
    version: '1.3.0',
    description:
      'Ventana de aplicación web con barra de URL, cursor animado determinista y tarjetas de interfaz configurables.',
    tags: ['ui', 'mockup', 'demo', 'simu'],
    compatibleResolutions: ['16:9', '9:16', '1:1'],
    defaults: {
      url: 'https://simu.movilidad.local/panel',
      headline: 'Monitoreo de Rutas en Tiempo Real',
      metricLabel: 'Unidades activas',
      metricValue: '142 buses',
      accentColor: '#10B981',
      cursorX: 62,
      cursorY: 54,
      scale: 1,
    },
    schemaFields: [
      { key: 'url', label: 'URL mostrada', group: 'Contenido', type: 'string', defaultValue: 'https://simu.movilidad.local/panel' },
      { key: 'headline', label: 'Encabezado UI', group: 'Contenido', type: 'string', defaultValue: 'Monitoreo de Rutas en Tiempo Real' },
      { key: 'metricLabel', label: 'Etiqueta métrica', group: 'Contenido', type: 'string', defaultValue: 'Unidades activas' },
      { key: 'metricValue', label: 'Valor métrico', group: 'Contenido', type: 'string', defaultValue: '142 buses' },
      { key: 'accentColor', label: 'Color primario', group: 'Apariencia', type: 'color', defaultValue: '#10B981' },
      { key: 'cursorX', label: 'Cursor X (%)', group: 'Animación', type: 'number', defaultValue: 62, min: 10, max: 90, step: 2 },
      { key: 'cursorY', label: 'Cursor Y (%)', group: 'Animación', type: 'number', defaultValue: 54, min: 15, max: 90, step: 2 },
      { key: 'scale', label: 'Escala', group: 'Transformación', type: 'number', defaultValue: 1, min: 0.5, max: 1.4, step: 0.05 },
    ],
    code: `import React from 'react';
import { useCurrentFrame, useVideoConfig, spring } from 'remotion';

export const BrowserMockup = ({ url, headline, metricLabel, metricValue, accentColor }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 15, stiffness: 110 } });
  return <div style={{ transform: \`scale(\${pop})\` }}>{headline}</div>;
};`,
    readme: 'Diseñado originalmente para demostraciones de aplicaciones web como SIMU.',
    updatedAt: '2026-11-30',
  },
  {
    id: 'code-highlighter',
    name: 'Bloque de Código Animado',
    importName: 'CodeHighlighter',
    family: 'Data & Education',
    version: '1.1.0',
    description:
      'Presentador de código fuente con numeración tabular, resaltado sintáctico y foco progresivo por línea.',
    tags: ['código', 'educación', 'typescript'],
    compatibleResolutions: ['16:9', '9:16', '1:1'],
    defaults: {
      filename: 'train_model.py',
      codeSnippet: 'def gradient_step(w, grad, lr=0.01):\n    loss = compute_mse(w)\n    return w - lr * grad, loss',
      highlightLine: 2,
      accentColor: '#3B82F6',
      fontSize: 22,
    },
    schemaFields: [
      { key: 'filename', label: 'Archivo', group: 'Contenido', type: 'string', defaultValue: 'train_model.py' },
      { key: 'codeSnippet', label: 'Código fuente', group: 'Contenido', type: 'string', defaultValue: 'def gradient_step(w, grad, lr=0.01):\n    return w - lr * grad' },
      { key: 'highlightLine', label: 'Línea destacada', group: 'Animación', type: 'number', defaultValue: 2, min: 1, max: 10, step: 1 },
      { key: 'accentColor', label: 'Color de foco', group: 'Apariencia', type: 'color', defaultValue: '#3B82F6' },
      { key: 'fontSize', label: 'Tamaño de fuente', group: 'Tipografía', type: 'number', defaultValue: 22, min: 14, max: 36, step: 1 },
    ],
    code: `import React from 'react';
export const CodeHighlighter = ({ filename, codeSnippet, highlightLine }) => <pre>{codeSnippet}</pre>;`,
    readme: 'Ideal para tutoriales de programación, explicaciones de algoritmos e IA.',
    updatedAt: '2026-11-30',
  },
  {
    id: 'math-formula-card',
    name: 'Tarjeta de Fórmula Matemática',
    importName: 'MathFormulaCard',
    family: 'Data & Education',
    version: '1.0.2',
    description:
      'Renderiza ecuaciones estructuradas con etiqueta conceptual y revelación progresiva sincronizada.',
    tags: ['fórmula', 'ciencia', 'educación'],
    compatibleResolutions: ['16:9', '9:16', '1:1'],
    defaults: {
      label: 'Descenso de Gradiente',
      formula: 'θ_{t+1} = θ_t − η · ∇J(θ_t)',
      caption: 'Actualización iterativa de parámetros minimizando la función de costo.',
      accentColor: '#F59E0B',
      yOffset: 0,
    },
    schemaFields: [
      { key: 'label', label: 'Concepto', group: 'Contenido', type: 'string', defaultValue: 'Descenso de Gradiente' },
      { key: 'formula', label: 'Ecuación', group: 'Contenido', type: 'string', defaultValue: 'θ_{t+1} = θ_t − η · ∇J(θ_t)' },
      { key: 'caption', label: 'Explicación', group: 'Contenido', type: 'string', defaultValue: 'Actualización iterativa de parámetros.' },
      { key: 'accentColor', label: 'Color de acento', group: 'Apariencia', type: 'color', defaultValue: '#F59E0B' },
      { key: 'yOffset', label: 'Desplazamiento Y', group: 'Transformación', type: 'number', defaultValue: 0, min: -300, max: 300, step: 10 },
    ],
    code: `import React from 'react';
export const MathFormulaCard = ({ label, formula, caption }) => <div>{formula}</div>;`,
    readme: 'Componente educativo para fórmulas matemáticas y teoremas.',
    updatedAt: '2026-11-30',
  },
  {
    id: 'metric-bar-chart',
    name: 'Gráfico de Barras Animado',
    importName: 'MetricBarChart',
    family: 'Data & Education',
    version: '1.1.0',
    description:
      'Visualización comparativa de hasta 4 métricas con animación escalonada por resorte y cifras tabulares.',
    tags: ['datos', 'gráfico', 'métricas'],
    compatibleResolutions: ['16:9', '9:16', '1:1'],
    defaults: {
      heading: 'Reducción de Tiempos de Espera',
      series: 'Línea A:84,Línea B:68,Línea C:92,Expreso:76',
      unit: '%',
      barColor: '#2563EB',
    },
    schemaFields: [
      { key: 'heading', label: 'Título del gráfico', group: 'Contenido', type: 'string', defaultValue: 'Reducción de Tiempos de Espera' },
      { key: 'series', label: 'Datos (Etiqueta:Valor)', group: 'Contenido', type: 'string', defaultValue: 'Línea A:84,Línea B:68,Línea C:92,Expreso:76' },
      { key: 'unit', label: 'Unidad', group: 'Contenido', type: 'string', defaultValue: '%' },
      { key: 'barColor', label: 'Color de barras', group: 'Apariencia', type: 'color', defaultValue: '#2563EB' },
    ],
    code: `import React from 'react';
export const MetricBarChart = ({ heading, series, barColor }) => <div>{heading}</div>;`,
    readme: 'Acepta series delimitadas por coma para edición directa en TSX e inspector.',
    updatedAt: '2026-11-30',
  },
  {
    id: 'lower-third',
    name: 'Tercios Inferiores (Lower Third)',
    importName: 'LowerThird',
    family: 'Typography',
    version: '1.0.0',
    description:
      'Placa informativa inferior para identificar presentadores, capítulos o funcionalidades en pantalla.',
    tags: ['lower-third', 'créditos', 'editorial'],
    compatibleResolutions: ['16:9', '9:16', '1:1'],
    defaults: {
      name: 'Módulo de Despacho SIMU',
      role: 'Control Predictivo de Flota',
      accentColor: '#0EA5E9',
      align: 'left',
    },
    schemaFields: [
      { key: 'name', label: 'Nombre / Título', group: 'Contenido', type: 'string', defaultValue: 'Módulo de Despacho SIMU' },
      { key: 'role', label: 'Subtítulo / Rol', group: 'Contenido', type: 'string', defaultValue: 'Control Predictivo de Flota' },
      { key: 'accentColor', label: 'Color de barra', group: 'Apariencia', type: 'color', defaultValue: '#0EA5E9' },
      { key: 'align', label: 'Posición', group: 'Transformación', type: 'select', defaultValue: 'left', options: ['left', 'right'] },
    ],
    code: `import React from 'react';
export const LowerThird = ({ name, role, accentColor }) => <div>{name} - {role}</div>;`,
    readme: 'Placa limpia alineada a márgenes seguros de video.',
    updatedAt: '2026-11-30',
  },
  {
    id: 'kinetic-captions',
    name: 'Subtítulos Cinéticos',
    importName: 'KineticCaptions',
    family: 'Audio & Captions',
    version: '1.0.4',
    description:
      'Subtítulos dinámicos palabra por palabra calculados deterministamente según la duración de la secuencia.',
    tags: ['subtítulos', 'voz', 'redes'],
    compatibleResolutions: ['16:9', '9:16', '1:1'],
    defaults: {
      transcript: 'Visualiza rutas urbanas con precisión programática en cada fotograma',
      highlightColor: '#10B981',
      fontSize: 34,
      yOffset: 240,
    },
    schemaFields: [
      { key: 'transcript', label: 'Texto de subtítulo', group: 'Contenido', type: 'string', defaultValue: 'Visualiza rutas urbanas con precisión programática' },
      { key: 'highlightColor', label: 'Color palabra activa', group: 'Apariencia', type: 'color', defaultValue: '#10B981' },
      { key: 'fontSize', label: 'Tamaño', group: 'Tipografía', type: 'number', defaultValue: 34, min: 18, max: 64, step: 2 },
      { key: 'yOffset', label: 'Posición vertical', group: 'Transformación', type: 'number', defaultValue: 240, min: -350, max: 380, step: 10 },
    ],
    code: `import React from 'react';
export const KineticCaptions = ({ transcript, highlightColor }) => <div>{transcript}</div>;`,
    readme: 'Compatible con transcripciones generadas por Whisper.cpp o Gemini.',
    updatedAt: '2026-11-30',
  },
  {
    id: 'cta-endcard',
    name: 'Llamado a la Acción (CTA)',
    importName: 'CallToActionBadge',
    family: 'Scenes & Templates',
    version: '1.0.0',
    description:
      'Escena de cierre comercial o institucional con insignia de acción y entrada escalonada.',
    tags: ['cta', 'publicidad', 'cierre'],
    compatibleResolutions: ['16:9', '9:16', '1:1'],
    defaults: {
      headline: 'Disponible para tu ciudad',
      ctaText: 'Solicitar demostración',
      domain: 'simu.gob.bo',
      accentColor: '#2563EB',
    },
    schemaFields: [
      { key: 'headline', label: 'Mensaje final', group: 'Contenido', type: 'string', defaultValue: 'Disponible para tu ciudad' },
      { key: 'ctaText', label: 'Texto del botón', group: 'Contenido', type: 'string', defaultValue: 'Solicitar demostración' },
      { key: 'domain', label: 'Dominio / Enlace', group: 'Contenido', type: 'string', defaultValue: 'simu.gob.bo' },
      { key: 'accentColor', label: 'Color primario', group: 'Apariencia', type: 'color', defaultValue: '#2563EB' },
    ],
    code: `import React from 'react';
export const CallToActionBadge = ({ headline, ctaText, domain }) => <div>{headline}</div>;`,
    readme: 'Plantilla reutilizable de cierre para presentaciones y campañas.',
    updatedAt: '2026-11-30',
  },
  {
    id: 'avatar-3d',
    name: 'Presentador Avatar 3D (.glb)',
    importName: 'Avatar3D',
    family: 'Animations',
    version: '1.0.0',
    description:
      'Presentador 3D en formato .glb con iluminación de estudio, encuadre PiP/escenario y simulación de habla por morph targets, hueso de mandíbula o envolvente de audio.',
    tags: ['avatar', '3d', 'glb', 'presentador', 'lipsync'],
    compatibleResolutions: ['16:9', '9:16', '1:1'],
    defaults: {
      src: '',
      audioSrc: '',
      audioOffsetFrames: 0,
      speaking: true,
      talkIntensity: 1,
      gestureStrength: 0.8,
      cameraPreset: 'bust',
      positionPreset: 'center',
      scale: 1,
      rotationY: 0,
      accentColor: '#10B981',
      rimLightColor: '#38BDF8',
      showBackdropCard: false,
      showSpeechRing: true,
      animationName: '',
    },
    schemaFields: [
      { key: 'src', label: 'Modelo 3D (.glb)', group: 'Contenido', type: 'string', defaultValue: '' },
      { key: 'audioSrc', label: 'Audio para lip-sync (opcional)', group: 'Contenido', type: 'string', defaultValue: '' },
      { key: 'audioOffsetFrames', label: 'Desfase audio (frames)', group: 'Tiempo', type: 'number', defaultValue: 0, min: 0, max: 3600, step: 5 },
      { key: 'speaking', label: 'Simular habla activa', group: 'Animación', type: 'boolean', defaultValue: true },
      { key: 'talkIntensity', label: 'Apertura / intensidad vocal', group: 'Animación', type: 'number', defaultValue: 1, min: 0.2, max: 2, step: 0.1 },
      { key: 'gestureStrength', label: 'Gestos de cabeza/cuerpo', group: 'Animación', type: 'number', defaultValue: 0.8, min: 0, max: 2, step: 0.1 },
      { key: 'cameraPreset', label: 'Encuadre de cámara', group: 'Transformación', type: 'select', defaultValue: 'bust', options: ['closeup', 'bust', 'full'] },
      { key: 'positionPreset', label: 'Posición en lienzo', group: 'Transformación', type: 'select', defaultValue: 'center', options: ['center', 'bottom-right', 'bottom-left', 'right', 'left'] },
      { key: 'scale', label: 'Escala', group: 'Transformación', type: 'number', defaultValue: 1, min: 0.4, max: 2, step: 0.05 },
      { key: 'rotationY', label: 'Giro Y (grados)', group: 'Transformación', type: 'number', defaultValue: 0, min: -90, max: 90, step: 5 },
      { key: 'accentColor', label: 'Color de acento', group: 'Apariencia', type: 'color', defaultValue: '#10B981' },
      { key: 'rimLightColor', label: 'Luz de recorte (rim)', group: 'Apariencia', type: 'color', defaultValue: '#38BDF8' },
      { key: 'showBackdropCard', label: 'Tarjeta de estudio PiP', group: 'Efectos', type: 'boolean', defaultValue: false },
      { key: 'showSpeechRing', label: 'Anillo acústico reactivo', group: 'Efectos', type: 'boolean', defaultValue: true },
      { key: 'animationName', label: 'Clip glTF (opcional)', group: 'Animación', type: 'string', defaultValue: '' },
    ],
    code: `import React from 'react';
export const Avatar3D = ({ src, audioSrc, cameraPreset = 'bust', positionPreset = 'center' }) => (
  <div data-avatar3d={src || 'procedural-presenter'}>{cameraPreset} · {positionPreset}</div>
);`,
    readme: 'Carga archivos .glb locales (con soporte Draco, morph targets, huesos jaw/head y envolvente Web Audio) o usa el busto procedural de estudio cuando src está vacío.',
    updatedAt: '2026-12-02',
  },
  {
    id: 'phone-mockup',
    name: 'Celular Interactivo (App Móvil)',
    importName: 'PhoneMockup',
    family: 'UI & Mockups',
    version: '1.0.0',
    description:
      'Simulador móvil con modos offline, búsqueda de líneas, mapa de recorridos por anillos y navegación punto A a B.',
    tags: ['celular', 'móvil', 'simu', 'offline', 'mapa'],
    compatibleResolutions: ['16:9', '9:16', '1:1'],
    defaults: {
      appName: 'Simu',
      city: 'Santa Cruz de la Sierra',
      statusMode: 'offline',
      screenTitle: 'Modo Sin Conexión',
      screenSubtitle: 'Usá Simu incluso sin datos móviles',
      badgeText: 'SIN INTERNET',
      items: 'Línea 18 · Plan 3000 - Centro,Línea 72 · 4to Anillo,Línea 1 · 1er Anillo,Línea 9 · UAGRM',
      pointA: 'Plaza 24 de Septiembre',
      pointB: 'Cristo Redentor · 2do Anillo',
      accentColor: '#10B981',
      highlightColor: '#F59E0B',
      positionPreset: 'right',
      scale: 1,
      yOffset: -18,
    },
    schemaFields: [
      { key: 'appName', label: 'Nombre de la app', group: 'Contenido', type: 'string', defaultValue: 'Simu' },
      { key: 'city', label: 'Ciudad', group: 'Contenido', type: 'string', defaultValue: 'Santa Cruz de la Sierra' },
      { key: 'statusMode', label: 'Pantalla del celular', group: 'Contenido', type: 'select', defaultValue: 'offline', options: ['offline', 'search', 'route-map', 'point-to-point'] },
      { key: 'screenTitle', label: 'Título en pantalla', group: 'Contenido', type: 'string', defaultValue: 'Modo Sin Conexión' },
      { key: 'screenSubtitle', label: 'Subtítulo', group: 'Contenido', type: 'string', defaultValue: 'Usá Simu incluso sin datos móviles' },
      { key: 'badgeText', label: 'Insignia superior', group: 'Contenido', type: 'string', defaultValue: 'SIN INTERNET' },
      { key: 'items', label: 'Líneas (separadas por coma)', group: 'Contenido', type: 'string', defaultValue: 'Línea 18 · Plan 3000 - Centro,Línea 72 · 4to Anillo' },
      { key: 'pointA', label: 'Punto A', group: 'Contenido', type: 'string', defaultValue: 'Plaza 24 de Septiembre' },
      { key: 'pointB', label: 'Punto B', group: 'Contenido', type: 'string', defaultValue: 'Cristo Redentor · 2do Anillo' },
      { key: 'accentColor', label: 'Color primario', group: 'Apariencia', type: 'color', defaultValue: '#10B981' },
      { key: 'highlightColor', label: 'Color cálido / destaque', group: 'Apariencia', type: 'color', defaultValue: '#F59E0B' },
      { key: 'positionPreset', label: 'Posición en lienzo', group: 'Transformación', type: 'select', defaultValue: 'right', options: ['center', 'right', 'left'] },
      { key: 'scale', label: 'Escala', group: 'Transformación', type: 'number', defaultValue: 1, min: 0.5, max: 1.4, step: 0.05 },
      { key: 'yOffset', label: 'Desplazamiento Y', group: 'Transformación', type: 'number', defaultValue: -18, min: -250, max: 250, step: 10 },
    ],
    code: `import React from 'react';
export const PhoneMockup = ({ appName = 'Simu', statusMode = 'offline', screenTitle = 'Modo Sin Conexión' }) => (
  <div>{appName} · {statusMode} · {screenTitle}</div>
);`,
    readme: 'Mockup móvil con transiciones de zoom para demostraciones de apps offline y rutas urbanas.',
    updatedAt: '2026-12-02',
  },
];
