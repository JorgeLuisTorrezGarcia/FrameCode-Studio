import React, { useMemo } from 'react';
import {
  AbsoluteFill,
  Audio,
  Loop,
  RemotionProvider,
  Sequence,
  useCurrentFrame,
  useVideoConfig,
} from './remotionContext';
import {
  Easing,
  interpolate,
  interpolateColors,
  seededRandom,
  spring,
} from './remotionMath';
import { extractExplicitElements, validateTsxDeterminism } from './tsxSync';
import { SHARED_ELEMENT_COMPONENTS } from '../library/renderElements';
import type { CompositionConfig } from '../types/studio';

/**
 * Compiles and evaluates TSX deterministically within a strict allowlisted scope.
 * Accepts optional pre-transpiled JS (from server esbuild) or falls back to
 * explicit JSX node rendering parsed directly from the TSX source of truth.
 */
export function buildExecutableComponentFromJs(
  compiledJs: string,
  preferredExportName?: string
): React.FC | null {
  try {
    const scopeExports: Record<string, unknown> = {};
    const scopeModule = { exports: scopeExports };

    const remotionScope = {
      AbsoluteFill,
      Audio,
      Sequence,
      Loop,
      useCurrentFrame,
      useVideoConfig,
      interpolate,
      interpolateColors,
      spring,
      Easing,
      random: seededRandom,
      seededRandom,
    };

    const customRequire = (pkg: string) => {
      if (pkg === 'react') return React;
      if (pkg === 'remotion') return remotionScope;
      if (pkg === '@framecode/elements') return SHARED_ELEMENT_COMPONENTS;
      throw new Error(`Paquete externo no permitido en sandbox: ${pkg}`);
    };

    const fn = new Function(
      'React',
      'require',
      'module',
      'exports',
      compiledJs
    );
    fn(React, customRequire, scopeModule, scopeExports);

    const exportsObj = scopeModule.exports as Record<string, unknown>;
    if (typeof exportsObj.default === 'function') {
      return exportsObj.default as React.FC;
    }
    if (
      preferredExportName &&
      typeof exportsObj[preferredExportName] === 'function'
    ) {
      return exportsObj[preferredExportName] as React.FC;
    }
    const entries = Object.entries(exportsObj).filter(
      ([, v]) => typeof v === 'function'
    );
    const componentMatch =
      entries.find(([k]) => /^[A-Z]/.test(k)) ?? entries[0];

    return (componentMatch?.[1] as React.FC | undefined) ?? null;
  } catch {
    return null;
  }
}

export class CompositionErrorBoundary extends React.Component<
  { children: React.ReactNode; resetKey: string },
  { error: string | null }
> {
  constructor(props: { children: React.ReactNode; resetKey: string }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(err: Error) {
    return { error: err.message };
  }

  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return (
        <AbsoluteFill
          style={{
            backgroundColor: '#130D14',
            padding: 48,
            color: '#FCA5A5',
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: 28, fontWeight: 700, marginBottom: 12 }}>
            Error en renderizado de composición TSX
          </div>
          <div
            style={{
              fontSize: 18,
              fontFamily: 'JetBrains Mono, monospace',
              color: '#FECACA',
              maxWidth: 820,
            }}
          >
            {this.state.error}
          </div>
        </AbsoluteFill>
      );
    }
    return this.props.children;
  }
}

export const CompositionStage: React.FC<{
  composition: CompositionConfig;
  frame: number;
  isPlaying?: boolean;
  compiledComponent: React.FC | null;
  selectedElementIndex: number | null;
}> = ({
  composition,
  frame,
  isPlaying = false,
  compiledComponent,
  selectedElementIndex,
}) => {
  const validation = useMemo(
    () => validateTsxDeterminism(composition.tsxCode),
    [composition.tsxCode]
  );
  const explicitElements = useMemo(
    () => extractExplicitElements(composition.tsxCode),
    [composition.tsxCode]
  );
  const speechWindows = useMemo(
    () =>
      explicitElements
        .filter(
          (el) =>
            el.componentName === 'Audio' &&
            el.props.role !== 'music' &&
            !Boolean(el.props.muted)
        )
        .map((el) => ({
          from: el.from,
          to: el.from + el.durationInFrames,
        })),
    [explicitElements]
  );

  if (!validation.valid) {
    return (
      <div
        style={{
          width: composition.width,
          height: composition.height,
          backgroundColor: '#140E12',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 80,
          textAlign: 'center',
          color: '#FCA5A5',
        }}
      >
        <div style={{ fontSize: 36, fontWeight: 700, marginBottom: 20 }}>
          Validación determinista fallida (QA-08)
        </div>
        {validation.errors.map((err, i) => (
          <div
            key={i}
            style={{
              fontSize: 22,
              fontFamily: 'JetBrains Mono, monospace',
              color: '#FECACA',
              marginBottom: 10,
            }}
          >
            {err}
          </div>
        ))}
      </div>
    );
  }

  const RenderedComponent = compiledComponent;

  return (
    <RemotionProvider
      frame={frame}
      isPlaying={isPlaying}
      speechWindows={speechWindows}
      config={{
        width: composition.width,
        height: composition.height,
        fps: composition.fps,
        durationInFrames: composition.durationInFrames,
        id: composition.id,
      }}
    >
      <CompositionErrorBoundary resetKey={composition.tsxCode}>
        <AbsoluteFill style={{ backgroundColor: composition.backgroundColor }}>
          {RenderedComponent ? (
            <RenderedComponent />
          ) : explicitElements.length > 0 ? (
            explicitElements.map((el) => {
              const Comp =
                el.componentName === 'Audio'
                  ? (Audio as unknown as React.FC<Record<string, unknown>>)
                  : SHARED_ELEMENT_COMPONENTS[el.componentName];
              if (!Comp) return null;
              return (
                <Sequence
                  key={`${el.componentName}-${el.index}`}
                  from={el.from}
                  durationInFrames={el.durationInFrames}
                >
                  <Comp {...el.props} />
                </Sequence>
              );
            })
          ) : (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 16,
                color: '#64748B',
                textAlign: 'center',
                padding: 48,
              }}
            >
              <div style={{ fontSize: 34, fontWeight: 600, color: '#94A3B8' }}>
                Composición vacía
              </div>
              <div style={{ fontSize: 20, maxWidth: 640 }}>
                Inserta un elemento de la biblioteca compartida o escribe código TSX para comenzar.
              </div>
            </div>
          )}

          {selectedElementIndex !== null &&
            explicitElements[selectedElementIndex] &&
            frame >= explicitElements[selectedElementIndex].from &&
            frame <
              explicitElements[selectedElementIndex].from +
                explicitElements[selectedElementIndex].durationInFrames && (
              <div
                style={{
                  position: 'absolute',
                  inset: 14,
                  border: '2px dashed rgba(59, 130, 246, 0.55)',
                  borderRadius: 12,
                  pointerEvents: 'none',
                }}
              />
            )}
        </AbsoluteFill>
      </CompositionErrorBoundary>
    </RemotionProvider>
  );
};
