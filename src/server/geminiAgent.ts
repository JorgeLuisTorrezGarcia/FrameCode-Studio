import { GoogleGenAI, Type } from '@google/genai';
import type { LibraryElement } from '../types/studio';

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY no está configurada en el entorno del servidor (Settings > Secrets).'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function generateTsxCompositionWithAI(params: {
  prompt: string;
  compositionName: string;
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
  libraryElements: LibraryElement[];
}) {
  const ai = getClient();
  const catalogSummary = params.libraryElements
    .map(
      (el) =>
        `- ${el.importName} (${el.family}): props ${Object.keys(el.defaults).join(', ')}. Defaults: ${JSON.stringify(el.defaults)}`
    )
    .join('\n');

  const systemInstruction = `Eres un ingeniero experto en Remotion y TypeScript/TSX para FrameCode Studio.
Tu tarea es generar UNA composición TSX determinista lista para previsualizar, usando exclusivamente:
- 'react'
- 'remotion' (AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig, interpolate, spring)
- '@framecode/elements' (solo los componentes listados abajo)

REGLAS ESTRICTAS:
1. PROHIBIDO usar Math.random(), Date.now(), new Date(), performance.now(), setTimeout, setInterval, fetch o APIs no deterministas.
2. Usa nodos JSX explícitos dentro de <Sequence from={...} durationInFrames={...}> para que el Inspector Visual pueda editar cada prop individualmente.
3. Mantén todo dentro de ${params.durationInFrames} fotogramas a ${params.fps} FPS (${params.width}x${params.height}).
4. Exporta el componente como: export const ${params.compositionName.replace(/[^A-Za-z0-9]/g, '') || 'MainComposition'}: React.FC = () => { ... };
5. Devuelve ÚNICAMENTE JSON válido con tsxCode y summary.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Catálogo disponible en @framecode/elements:\n${catalogSummary}\n\nSolicitud del usuario:\n${params.prompt}`,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          tsxCode: {
            type: Type.STRING,
            description: 'Código TSX completo, limpio y determinista.',
          },
          summary: {
            type: Type.STRING,
            description: 'Resumen breve en español de las escenas generadas.',
          },
        },
        required: ['tsxCode', 'summary'],
      },
    },
  });

  const raw = (response.text ?? '{}').trim();
  return JSON.parse(raw) as { tsxCode: string; summary: string };
}

export async function generateStoryboardWithAI(params: {
  topic: string;
  durationSec: number;
  useCase: string;
}) {
  const ai = getClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Tema del video: ${params.topic}\nDuración objetivo: ${params.durationSec} segundos\nCaso de uso: ${params.useCase}`,
    config: {
      systemInstruction:
        'Eres un director creativo de motion graphics programáticos. Genera un guion estructurado en escenas concretas en español con recomendación de componentes (@framecode/elements: AnimatedTitle, GridBackdrop, BrowserMockup, CodeHighlighter, MathFormulaCard, MetricBarChart, LowerThird, KineticCaptions, CallToActionBadge).',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          scenes: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                order: { type: Type.INTEGER },
                name: { type: Type.STRING },
                durationSec: { type: Type.NUMBER },
                recommendedElement: { type: Type.STRING },
                narration: { type: Type.STRING },
                visualNote: { type: Type.STRING },
              },
              required: [
                'order',
                'name',
                'durationSec',
                'recommendedElement',
                'narration',
                'visualNote',
              ],
            },
          },
        },
        required: ['title', 'scenes'],
      },
    },
  });

  const raw = (response.text ?? '{}').trim();
  return JSON.parse(raw) as {
    title: string;
    scenes: Array<{
      order: number;
      name: string;
      durationSec: number;
      recommendedElement: string;
      narration: string;
      visualNote: string;
    }>;
  };
}

export async function generateUnifiedTsxAndScriptWithAI(params: {
  prompt: string;
  compositionName: string;
  width: number;
  height: number;
  fps: number;
  targetDurationSec: number;
  libraryElements: LibraryElement[];
}) {
  const ai = getClient();
  const safeCompName =
    params.compositionName.replace(/[^A-Za-z0-9]/g, '') || 'MainComposition';
  const totalEstimatedFrames = Math.max(
    60,
    Math.round(params.targetDurationSec * params.fps)
  );
  const catalogSummary = params.libraryElements
    .map(
      (el) =>
        `- ${el.importName}: props ${Object.keys(el.defaults).join(', ')}. Defaults: ${JSON.stringify(el.defaults)}`
    )
    .join('\n');

  const systemInstruction = `Eres un director creativo e ingeniero experto en Remotion y TypeScript/TSX para FrameCode Studio.
Tu tarea es generar EN UNA SOLA RESPUESTA:
1) Un guion estructurado por escenas con locución natural en español ("narration").
2) El código TSX completo y 100% determinista sincronizado con esas escenas.

REGLAS OBLIGATORIAS PARA EL TSX:
- Importa exclusivamente de 'react', 'remotion' (AbsoluteFill, Sequence, Audio, useCurrentFrame, useVideoConfig, interpolate, interpolateColors, spring, Easing, seededRandom) y '@framecode/elements'.
- PROHIBIDO Math.random(), Date.now(), new Date(), performance.now(), setTimeout, setInterval, fetch.
- Envuelve todo en <AbsoluteFill style={{ backgroundColor: '#0B0F17' }}>...</AbsoluteFill>.
- Cada capa de primer nivel DEBE ser <Sequence from={...} durationInFrames={...}><Componente ... /></Sequence> usando únicamente props literales primitivas (string | number | boolean). NO uses .map() ni <div> sueltos en el retorno principal.
- Incluye un <GridBackdrop ... /> desde from={0} hasta durationInFrames={${totalEstimatedFrames}}.
- Divide el video en escenas secuenciales continuas cuya suma de durationSec sea cercana a ${params.targetDurationSec}s (${totalEstimatedFrames} frames a ${params.fps} FPS).
- Para cada escena, coloca sus capas visuales en el rango [from, from + durationInFrames) e incluye un <KineticCaptions transcript="..." highlightColor="#10B981" fontSize={32} yOffset={340} /> cuyo "transcript" sea exactamente el texto de "narration" de esa escena.
- Si el usuario pide un presentador o avatar 3D hablando, incluye <Avatar3D src="" speaking={true} positionPreset="bottom-right" cameraPreset="bust" showBackdropCard={true} /> (o la ruta .glb que indique).
- NO agregues <Audio /> todavía porque el servidor sintetizará cada escena en TTS, medirá su duración real con ffprobe, ajustará todos los <Sequence> y añadirá los <Audio /> automáticamente.
- Exporta exactamente: export const ${safeCompName}: React.FC = () => { ... };
- Devuelve ÚNICAMENTE JSON válido conforme al esquema.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Resolución: ${params.width}x${params.height} @ ${params.fps} FPS (~${params.targetDurationSec}s / ${totalEstimatedFrames} frames).\n\nCatálogo @framecode/elements:\n${catalogSummary}\n\nIdea del video:\n${params.prompt}`,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          scriptTitle: { type: Type.STRING },
          summary: { type: Type.STRING },
          scenes: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                order: { type: Type.INTEGER },
                name: { type: Type.STRING },
                estimatedDurationSec: { type: Type.NUMBER },
                narration: {
                  type: Type.STRING,
                  description:
                    'Texto exacto hablado en esta escena, claro y listo para locución TTS.',
                },
                visualNote: { type: Type.STRING },
              },
              required: [
                'order',
                'name',
                'estimatedDurationSec',
                'narration',
                'visualNote',
              ],
            },
          },
          tsxCode: {
            type: Type.STRING,
            description:
              'Código TSX completo, compilable y determinista con las escenas secuenciadas.',
          },
        },
        required: ['scriptTitle', 'summary', 'scenes', 'tsxCode'],
      },
    },
  });

  const raw = (response.text ?? '{}').trim();
  return JSON.parse(raw) as {
    scriptTitle: string;
    summary: string;
    scenes: Array<{
      order: number;
      name: string;
      estimatedDurationSec: number;
      narration: string;
      visualNote: string;
    }>;
    tsxCode: string;
  };
}

export type GeminiTtsVoice = 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';

export async function synthesizeSpeechWithGemini(params: {
  text: string;
  voiceName?: GeminiTtsVoice;
  voiceStyle?: string;
}): Promise<{ wavBuffer: Buffer; mimeType: string }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY no está configurada en el entorno del servidor (Settings > Secrets).'
    );
  }
  const ai = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  const voiceName: GeminiTtsVoice = params.voiceName ?? 'Kore';
  const style =
    params.voiceStyle?.trim() ||
    'Clear, natural, engaging Spanish presenter voiceover';

  const response = await ai.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: params.text.trim(),
            speechMetadata: {
              style,
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName },
        },
      },
    },
  });

  const inline = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
  const base64Audio = inline?.data;
  if (!base64Audio) {
    throw new Error(
      'El modelo TTS no devolvió datos de audio en la respuesta.'
    );
  }

  return {
    wavBuffer: Buffer.from(base64Audio, 'base64'),
    mimeType: inline?.mimeType || 'audio/wav',
  };
}

