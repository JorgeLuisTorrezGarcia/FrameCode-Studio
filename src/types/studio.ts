export type LibraryFamily =
  | 'Typography'
  | 'Backgrounds'
  | 'Shapes & Paths'
  | 'UI & Mockups'
  | 'Data & Education'
  | 'Animations'
  | 'Effects'
  | 'Transitions'
  | 'Audio & Captions'
  | 'Scenes & Templates';

export type PropGroup =
  | 'Contenido'
  | 'Transformación'
  | 'Apariencia'
  | 'Tipografía'
  | 'Tiempo'
  | 'Animación'
  | 'Efectos';

export type PropControlType = 'string' | 'number' | 'color' | 'boolean' | 'select' | 'easing';

export interface LibraryPropField {
  key: string;
  label: string;
  group: PropGroup;
  type: PropControlType;
  defaultValue: string | number | boolean;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
}

export interface LibraryElement {
  id: string;
  name: string;
  importName: string;
  family: LibraryFamily;
  version: string;
  description: string;
  tags: string[];
  compatibleResolutions: ('16:9' | '9:16' | '1:1')[];
  schemaFields: LibraryPropField[];
  defaults: Record<string, string | number | boolean>;
  code: string;
  readme: string;
  updatedAt: string;
}

export interface BrandIdentity {
  id: string;
  name: string;
  description: string;
  palette: {
    background: string;
    surface: string;
    primary: string;
    secondary: string;
    accent: string;
    text: string;
    muted: string;
  };
  typography: {
    displayFont: string;
    bodyFont: string;
    monoFont: string;
  };
  motion: {
    defaultEasing: 'easeOut' | 'easeInOut' | 'spring' | 'linear';
    springDamping: number;
    springStiffness: number;
  };
  radiusScale: number;
}

export interface CompositionConfig {
  id: string;
  name: string;
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
  entryFile: string;
  backgroundColor: string;
  tsxCode: string;
}

export interface ProjectAsset {
  id: string;
  name: string;
  type: 'image' | 'audio' | 'video' | 'font' | 'svg' | 'subtitle' | 'model3d';
  url: string;
  mimeType?: string;
  sizeBytes?: number;
  durationSec?: number;
  width?: number;
  height?: number;
  fps?: number;
  codec?: string;
  sampleRate?: number;
  waveformPeaks?: number[];
  note?: string;
}

export interface ProjectSourceFile {
  path: string;
  relativeToSrc: string;
  extension: string;
  sizeBytes: number;
}

export interface UnifiedSceneItem {
  order: number;
  name: string;
  estimatedDurationSec: number;
  measuredDurationSec?: number;
  fromFrame: number;
  durationInFrames: number;
  narration: string;
  visualNote: string;
  audioUrl?: string;
  audioAsset?: ProjectAsset;
}

export interface UnifiedGenerationResult {
  scriptTitle: string;
  summary: string;
  initialDurationInFrames: number;
  adjustedDurationInFrames: number;
  fps: number;
  scenes: UnifiedSceneItem[];
  tsxCode: string;
  validation: TsxValidationResult;
  ttsError?: string;
}

export interface ProjectMeta {
  id: string;
  name: string;
  description: string;
  category: string;
  brandId: string;
  createdAt: string;
  updatedAt: string;
  dependencies: Record<string, string>;
}

export interface StudioProject {
  meta: ProjectMeta;
  compositions: CompositionConfig[];
  assets: ProjectAsset[];
}

export interface KeyframeNode {
  frame: number;
  value: number;
  easing: 'linear' | 'easeIn' | 'easeOut' | 'easeInOut' | 'spring';
}

export interface ParsedJsxElement {
  index: number;
  componentName: string;
  from: number;
  durationInFrames: number;
  hasSequenceWrapper: boolean;
  props: Record<string, string | number | boolean>;
  line: number;
}

export interface TsxValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface LabTestResult {
  id: string;
  title: string;
  criteriaId: string;
  status: 'idle' | 'running' | 'passed' | 'failed';
  summary: string;
  durationMs?: number;
  details?: string[];
}

export type LabPhase =
  | 'Fundamentos'
  | 'Motion'
  | 'Especialización'
  | 'Integración';

export type LabStatus = 'pending' | 'passed' | 'failed';

export interface LabExperiment {
  id: string;
  name: string;
  phase: LabPhase;
  tools: string;
  goal: string;
  accept: string;
  status: LabStatus;
  durationMs?: number;
  lastRunAt?: string;
  evidence?: string[];
  notes?: string;
}

export interface SceneTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  durationInFrames: number;
  elements: Array<{
    componentName: string;
    fromOffset: number;
    durationInFrames: number;
    props: Record<string, string | number | boolean>;
  }>;
  createdAt: string;
}

export interface AudioSpeechWindow {
  from: number;
  to: number;
}

export interface Mp4AudioTrackInput {
  src: string;
  from: number;
  durationInFrames: number;
  startFrom?: number;
  volume?: number;
  playbackRate?: number;
  muted?: boolean;
  role?: 'narration' | 'music';
  ducking?: boolean;
  duckVolume?: number;
}
