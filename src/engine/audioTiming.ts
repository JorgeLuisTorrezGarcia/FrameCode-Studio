import {
  extractExplicitElements,
  insertLibraryElementIntoTsx,
  removeElementFromTsx,
  updateElementPropInTsx,
  updateSequenceTimingInTsx,
} from './tsxSync';
import type { ProjectAsset } from '../types/studio';

export interface ProbedMediaInfo {
  durationSec?: number;
  width?: number;
  height?: number;
  fps?: number;
  codec?: string;
  sampleRate?: number;
  hasAudio: boolean;
  hasVideo: boolean;
}

export interface GlbHeaderMetadata {
  valid: boolean;
  version?: number;
  meshCount: number;
  animationCount: number;
  hasMorphTargets: boolean;
  hasMouthMorphs: boolean;
  hasSkeleton: boolean;
  error?: string;
}

export function inferAssetTypeFromFilename(
  filename: string,
  mimeType = ''
): ProjectAsset['type'] {
  const lower = filename.toLowerCase();
  const mime = mimeType.toLowerCase();

  if (
    /\.(glb|gltf)$/i.test(lower) ||
    mime === 'model/gltf-binary' ||
    mime === 'model/gltf+json'
  ) {
    return 'model3d';
  }
  if (lower.endsWith('.svg') || mime === 'image/svg+xml') return 'svg';
  if (
    /\.(png|jpe?g|webp|gif|avif)$/i.test(lower) ||
    mime.startsWith('image/')
  ) {
    return 'image';
  }
  if (
    /\.(mp3|wav|aac|m4a|ogg|flac|opus)$/i.test(lower) ||
    mime.startsWith('audio/')
  ) {
    return 'audio';
  }
  if (
    /\.(mp4|webm|mov|mkv|m4v)$/i.test(lower) ||
    mime.startsWith('video/')
  ) {
    return 'video';
  }
  if (/\.(ttf|otf|woff2?|eot)$/i.test(lower) || mime.startsWith('font/')) {
    return 'font';
  }
  if (/\.(srt|vtt)$/i.test(lower)) {
    return 'subtitle';
  }
  return 'image';
}

/**
 * Inspects binary GLB (glTF 2.0) header and JSON chunk without external tools.
 */
export function parseGlbHeaderMetadata(buffer: Buffer): GlbHeaderMetadata {
  if (!Buffer.isBuffer(buffer) || buffer.length < 20) {
    return {
      valid: false,
      meshCount: 0,
      animationCount: 0,
      hasMorphTargets: false,
      hasMouthMorphs: false,
      hasSkeleton: false,
      error: 'El archivo .glb está vacío o truncado.',
    };
  }

  const magic = buffer.toString('ascii', 0, 4);
  if (magic !== 'glTF') {
    return {
      valid: false,
      meshCount: 0,
      animationCount: 0,
      hasMorphTargets: false,
      hasMouthMorphs: false,
      hasSkeleton: false,
      error: 'Cabecera GLB inválida (se esperaba formato binario glTF).',
    };
  }

  const version = buffer.readUInt32LE(4);
  const chunkLength = buffer.readUInt32LE(12);
  const chunkType = buffer.readUInt32LE(16);
  // 0x4E4F534A === 'JSON'
  if (chunkType !== 0x4e4f534a || 20 + chunkLength > buffer.length) {
    return {
      valid: false,
      version,
      meshCount: 0,
      animationCount: 0,
      hasMorphTargets: false,
      hasMouthMorphs: false,
      hasSkeleton: false,
      error: 'Chunk JSON del archivo .glb inválido o incompleto.',
    };
  }

  try {
    const jsonText = buffer.toString('utf-8', 20, 20 + chunkLength);
    const gltf = JSON.parse(jsonText) as {
      meshes?: Array<{
        extras?: { targetNames?: string[] };
        primitives?: Array<{ targets?: unknown[] }>;
      }>;
      animations?: unknown[];
      skins?: unknown[];
    };

    const meshes = Array.isArray(gltf.meshes) ? gltf.meshes : [];
    const animations = Array.isArray(gltf.animations) ? gltf.animations : [];
    const skins = Array.isArray(gltf.skins) ? gltf.skins : [];

    let hasMorphTargets = false;
    let hasMouthMorphs = false;
    const mouthPattern =
      /jaw|mouth|viseme|lip|speak|talk|vrc\.v_(aa|oh|ou|e|i|u)/i;

    for (const m of meshes) {
      const targetNames = Array.isArray(m.extras?.targetNames)
        ? m.extras!.targetNames!
        : [];
      if (targetNames.some((n) => mouthPattern.test(String(n)))) {
        hasMorphTargets = true;
        hasMouthMorphs = true;
      }
      if (
        Array.isArray(m.primitives) &&
        m.primitives.some((p) => Array.isArray(p.targets) && p.targets.length > 0)
      ) {
        hasMorphTargets = true;
      }
    }

    return {
      valid: true,
      version,
      meshCount: meshes.length,
      animationCount: animations.length,
      hasMorphTargets,
      hasMouthMorphs,
      hasSkeleton: skins.length > 0,
    };
  } catch {
    return {
      valid: false,
      version,
      meshCount: 0,
      animationCount: 0,
      hasMorphTargets: false,
      hasMouthMorphs: false,
      hasSkeleton: false,
      error: 'No se pudo parsear el bloque JSON interno del .glb.',
    };
  }
}

function parseFrameRate(raw?: string): number | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const parts = raw.split('/');
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0) {
      return Number((num / den).toFixed(2));
    }
  }
  const direct = Number(raw);
  return Number.isFinite(direct) && direct > 0
    ? Number(direct.toFixed(2))
    : undefined;
}

export function parseFfprobeJson(rawJson: string): ProbedMediaInfo {
  try {
    const parsed = JSON.parse(rawJson) as {
      format?: { duration?: string | number };
      streams?: Array<{
        codec_type?: string;
        codec_name?: string;
        width?: number;
        height?: number;
        r_frame_rate?: string;
        avg_frame_rate?: string;
        sample_rate?: string | number;
        duration?: string | number;
      }>;
    };

    const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
    const videoStream = streams.find((s) => s.codec_type === 'video');
    const audioStream = streams.find((s) => s.codec_type === 'audio');

    const rawDuration =
      parsed.format?.duration ??
      audioStream?.duration ??
      videoStream?.duration;
    const durationNum = Number(rawDuration);
    const durationSec =
      Number.isFinite(durationNum) && durationNum > 0
        ? Number(durationNum.toFixed(3))
        : undefined;

    const sampleRateNum = Number(audioStream?.sample_rate);
    const sampleRate =
      Number.isFinite(sampleRateNum) && sampleRateNum > 0
        ? sampleRateNum
        : undefined;

    return {
      durationSec,
      width: videoStream?.width,
      height: videoStream?.height,
      fps: parseFrameRate(
        videoStream?.avg_frame_rate || videoStream?.r_frame_rate
      ),
      codec: videoStream?.codec_name || audioStream?.codec_name,
      sampleRate,
      hasAudio: Boolean(audioStream),
      hasVideo: Boolean(videoStream),
    };
  } catch {
    return { hasAudio: false, hasVideo: false };
  }
}

export function computeWaveformPeaksFromPcm(
  pcmBuffer: Buffer,
  bins = 48
): number[] {
  const safeBins = Math.max(8, Math.min(128, bins));
  const totalSamples = Math.floor(pcmBuffer.length / 2);
  if (totalSamples <= 0) return [];

  const samplesPerBin = Math.max(1, Math.floor(totalSamples / safeBins));
  const peaks: number[] = [];

  for (let b = 0; b < safeBins; b++) {
    const startSample = b * samplesPerBin;
    const endSample =
      b === safeBins - 1
        ? totalSamples
        : Math.min(totalSamples, startSample + samplesPerBin);
    let maxAmp = 0;
    for (let s = startSample; s < endSample; s++) {
      const sample = pcmBuffer.readInt16LE(s * 2);
      const norm = Math.abs(sample) / 32768;
      if (norm > maxAmp) maxAmp = norm;
    }
    peaks.push(Number(maxAmp.toFixed(3)));
  }

  return peaks;
}

export function secondsToFrames(
  durationSec: number,
  fps: number,
  paddingSec = 0.25,
  minFrames = 30
): number {
  const safeFps = Math.max(1, Math.round(fps));
  const safeSec = Math.max(0, durationSec);
  return Math.max(minFrames, Math.ceil((safeSec + paddingSec) * safeFps));
}

export function ensureRemotionImports(
  code: string,
  requiredSymbols: string[]
): string {
  const importRegex =
    /import\s*\{([^}]+)\}\s*from\s*['"]remotion['"];?/;
  const match = importRegex.exec(code);
  if (match) {
    const existing = match[1]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const merged = [...existing];
    for (const sym of requiredSymbols) {
      if (!merged.includes(sym)) merged.push(sym);
    }
    return code.replace(
      importRegex,
      `import { ${merged.join(', ')} } from 'remotion';`
    );
  }
  return `import { ${requiredSymbols.join(', ')} } from 'remotion';\n${code}`;
}

export interface SceneTimingInput {
  order: number;
  name: string;
  estimatedDurationSec: number;
  measuredDurationSec?: number;
  narration: string;
  audioUrl?: string;
}

export interface RetimedSceneOutput {
  order: number;
  fromFrame: number;
  durationInFrames: number;
}

/**
 * Deterministically maps initial scene windows onto exact audio-measured scene windows,
 * adjusts all matching <Sequence> blocks, updates <KineticCaptions> transcript if needed,
 * and injects <Audio> sequences synchronized with each scene.
 */
export function retimeTsxWithMeasuredAudio(params: {
  tsxCode: string;
  scenes: SceneTimingInput[];
  fps: number;
  initialTotalFrames: number;
}): {
  tsxCode: string;
  totalDurationInFrames: number;
  retimedScenes: RetimedSceneOutput[];
} {
  const { scenes, fps, initialTotalFrames } = params;
  if (scenes.length === 0) {
    return {
      tsxCode: params.tsxCode,
      totalDurationInFrames: initialTotalFrames,
      retimedScenes: [],
    };
  }

  const safeFps = Math.max(1, Math.round(fps));
  const oldWindows: Array<{ from: number; duration: number; end: number }> = [];
  let oldCursor = 0;
  for (const s of scenes) {
    const dur = Math.max(30, Math.round(s.estimatedDurationSec * safeFps));
    oldWindows.push({ from: oldCursor, duration: dur, end: oldCursor + dur });
    oldCursor += dur;
  }
  const effectiveOldTotal = Math.max(1, oldCursor || initialTotalFrames);

  const newWindows: Array<{ from: number; duration: number; end: number }> = [];
  let newCursor = 0;
  for (const s of scenes) {
    const dur =
      typeof s.measuredDurationSec === 'number' && s.measuredDurationSec > 0
        ? secondsToFrames(s.measuredDurationSec, safeFps, 0.35, 30)
        : Math.max(30, Math.round(s.estimatedDurationSec * safeFps));
    newWindows.push({ from: newCursor, duration: dur, end: newCursor + dur });
    newCursor += dur;
  }
  const newTotalFrames = Math.max(30, newCursor);

  let updatedCode = params.tsxCode;
  const elements = extractExplicitElements(updatedCode);

  for (const el of elements) {
    // Full-duration background layers expand to cover the entire new duration
    const isFullBackdrop =
      el.componentName === 'GridBackdrop' ||
      (el.from <= 5 && el.durationInFrames >= effectiveOldTotal * 0.85);

    if (isFullBackdrop) {
      updatedCode = updateSequenceTimingInTsx(
        updatedCode,
        el.index,
        0,
        newTotalFrames
      );
      continue;
    }

    // Match element to the scene window containing its start frame
    let sceneIdx = oldWindows.findIndex(
      (w) => el.from >= w.from && el.from < w.end
    );
    if (sceneIdx === -1) {
      sceneIdx = el.from >= effectiveOldTotal ? oldWindows.length - 1 : 0;
    }

    const oldW = oldWindows[sceneIdx];
    const newW = newWindows[sceneIdx];
    const relativeStart = Math.max(0, el.from - oldW.from);
    const ratioStart = relativeStart / Math.max(1, oldW.duration);
    const nextFrom = Math.min(
      newW.end - 15,
      newW.from + Math.round(ratioStart * newW.duration)
    );

    const remainingInScene = Math.max(15, newW.end - nextFrom);
    let nextDuration: number;
    if (el.componentName === 'KineticCaptions') {
      // Captions should stay aligned with the full spoken segment inside the scene
      nextDuration = Math.max(
        15,
        newW.duration - (nextFrom - newW.from)
      );
      if (
        typeof el.props.transcript === 'string' &&
        !el.props.transcript.trim() &&
        scenes[sceneIdx].narration
      ) {
        updatedCode = updateElementPropInTsx(
          updatedCode,
          el.index,
          'transcript',
          scenes[sceneIdx].narration
        );
      }
    } else {
      const ratioDur = el.durationInFrames / Math.max(1, oldW.duration);
      nextDuration = Math.max(
        15,
        Math.min(remainingInScene, Math.round(ratioDur * newW.duration))
      );
    }

    updatedCode = updateSequenceTimingInTsx(
      updatedCode,
      el.index,
      nextFrom,
      nextDuration
    );
  }

  // Insert explicit <Audio> sequences for each scene with generated/assigned audio
  const audioScenes = scenes
    .map((s, idx) => ({ scene: s, win: newWindows[idx] }))
    .filter((entry) => Boolean(entry.scene.audioUrl));

  if (audioScenes.length > 0) {
    updatedCode = ensureRemotionImports(updatedCode, ['Audio']);
    const audioBlocks = audioScenes
      .map(
        ({ scene, win }) =>
          `\n      <Sequence from={${win.from}} durationInFrames={${win.duration}}>\n        <Audio src="${scene.audioUrl}" volume={1} startFrom={0} />\n      </Sequence>`
      )
      .join('');

    const closingIdx = updatedCode.lastIndexOf('</AbsoluteFill>');
    if (closingIdx !== -1) {
      updatedCode =
        updatedCode.slice(0, closingIdx) +
        audioBlocks +
        '\n    ' +
        updatedCode.slice(closingIdx);
    }
  }

  return {
    tsxCode: updatedCode,
    totalDurationInFrames: newTotalFrames,
    retimedScenes: scenes.map((s, idx) => ({
      order: s.order,
      fromFrame: newWindows[idx].from,
      durationInFrames: newWindows[idx].duration,
    })),
  };
}

export function insertAudioSequenceIntoTsx(
  code: string,
  audioUrl: string,
  from: number,
  durationInFrames: number,
  options?: {
    role?: 'narration' | 'music';
    volume?: number;
    ducking?: boolean;
    duckVolume?: number;
  }
): string {
  let updated = ensureRemotionImports(code, ['Sequence', 'Audio']);
  // Note: insertLibraryElementIntoTsx handles @framecode/elements import, so for Audio we append directly
  const safeUrl = audioUrl.replace(/"/g, '\\"');
  const isMusic = options?.role === 'music';
  const vol = options?.volume ?? (isMusic ? 0.55 : 1);
  const extraProps = isMusic
    ? ` role="music" ducking={${options?.ducking !== false}} duckVolume={${options?.duckVolume ?? 0.22}}`
    : options?.role === 'narration'
      ? ' role="narration"'
      : '';
  const jsxBlock = `\n      <Sequence from={${Math.max(0, Math.round(from))}} durationInFrames={${Math.max(15, Math.round(durationInFrames))}}>\n        <Audio src="${safeUrl}" volume={${vol}} startFrom={0}${extraProps} />\n      </Sequence>`;

  const closingIdx = updated.lastIndexOf('</AbsoluteFill>');
  if (closingIdx !== -1) {
    updated =
      updated.slice(0, closingIdx) +
      jsxBlock +
      '\n    ' +
      updated.slice(closingIdx);
    return updated;
  }

  // Fallback using library helper pattern
  void insertLibraryElementIntoTsx;
  return updated;
}

export interface CaptionAudioSyncItem {
  elementIndex: number;
  audioUrl: string;
  measuredDurationSec?: number;
}

export interface CaptionAudioSyncSegment {
  elementIndex: number;
  fromFrame: number;
  durationInFrames: number;
  audioDurationFrames: number;
  audioUrl: string;
}

/**
 * Maps one or all <KineticCaptions> blocks onto synthesized TTS audio tracks:
 * - Cleans up stale auto-generated caption narration tracks (preserving role="music")
 * - Expands scenes & shifts subsequent blocks whenever measured voice > initial slot
 * - Inserts <Sequence><Audio role="narration" /></Sequence> blocks aligned with captions
 * - Automatically binds overlapping <Avatar3D audioSrc audioOffsetFrames /> for lip-sync
 */
export function syncCaptionsWithTtsAudio(params: {
  tsxCode: string;
  fps: number;
  initialTotalFrames: number;
  captions: CaptionAudioSyncItem[];
  mode: 'all' | 'single';
  autoBindAvatar?: boolean;
}): {
  tsxCode: string;
  totalDurationInFrames: number;
  insertedAudioCount: number;
  boundAvatarCount: number;
  retimedSegments: CaptionAudioSyncSegment[];
} {
  const safeFps = Math.max(1, Math.round(params.fps || 30));
  const elements = extractExplicitElements(params.tsxCode);
  const effectiveOldTotal = Math.max(
    30,
    params.initialTotalFrames,
    elements.reduce(
      (maxEnd, el) => Math.max(maxEnd, el.from + el.durationInFrames),
      0
    )
  );

  const matched = params.captions
    .map((item) => {
      const el = elements.find(
        (cand) =>
          cand.index === item.elementIndex &&
          cand.componentName === 'KineticCaptions'
      );
      if (!el || !item.audioUrl) return null;
      const origDur = Math.max(15, el.durationInFrames);
      const audioFrames =
        typeof item.measuredDurationSec === 'number' &&
        item.measuredDurationSec > 0
          ? secondsToFrames(item.measuredDurationSec, safeFps, 0.2, 24)
          : origDur;
      return {
        item,
        el,
        origFrom: Math.max(0, el.from),
        origDur,
        origEnd: Math.max(0, el.from) + origDur,
        audioFrames,
        neededSceneDur: Math.max(origDur, audioFrames),
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .sort((a, b) => a.origFrom - b.origFrom || a.el.index - b.el.index);

  if (matched.length === 0) {
    return {
      tsxCode: params.tsxCode,
      totalDurationInFrames: params.initialTotalFrames,
      insertedAudioCount: 0,
      boundAvatarCount: 0,
      retimedSegments: [],
    };
  }

  interface SyncWindow {
    elementIndex: number;
    audioUrl: string;
    origFrom: number;
    origEnd: number;
    origDur: number;
    cumShiftBefore: number;
    cumShiftAfter: number;
    newFrom: number;
    newDur: number;
    newEnd: number;
    audioDur: number;
  }

  const windows: SyncWindow[] = [];
  for (let i = 0; i < matched.length; i++) {
    const cur = matched[i];
    const wOrigFrom =
      i === 0 ? cur.origFrom : Math.max(windows[i - 1].origEnd, cur.origFrom);
    const wOrigEnd = Math.max(wOrigFrom + 15, cur.origEnd);
    const wOrigDur = wOrigEnd - wOrigFrom;
    const delta = Math.max(0, cur.neededSceneDur - wOrigDur);
    const cumShiftBefore = i === 0 ? 0 : windows[i - 1].cumShiftAfter;
    const cumShiftAfter = cumShiftBefore + delta;
    const newFrom = wOrigFrom + cumShiftBefore;
    const newDur = wOrigDur + delta;
    const newEnd = newFrom + newDur;
    const audioDur = Math.min(cur.audioFrames, newDur);

    windows.push({
      elementIndex: cur.el.index,
      audioUrl: cur.item.audioUrl,
      origFrom: wOrigFrom,
      origEnd: wOrigEnd,
      origDur: wOrigDur,
      cumShiftBefore,
      cumShiftAfter,
      newFrom,
      newDur,
      newEnd,
      audioDur,
    });
  }

  const totalDelta = windows[windows.length - 1].cumShiftAfter;
  const newTotalFrames = Math.max(30, effectiveOldTotal + totalDelta);

  const mapFrame = (t: number): number => {
    let prevShift = 0;
    for (const w of windows) {
      if (t < w.origFrom) {
        return t + prevShift;
      }
      if (t === w.origFrom) {
        return w.newFrom;
      }
      if (t === w.origEnd) {
        return w.newEnd;
      }
      if (t > w.origFrom && t < w.origEnd) {
        const ratio = (t - w.origFrom) / Math.max(1, w.origDur);
        return w.newFrom + Math.round(ratio * w.newDur);
      }
      prevShift = w.cumShiftAfter;
    }
    return t + totalDelta;
  };

  // Identify stale auto-generated caption narration tracks to replace cleanly
  const staleAudioIndices = new Set<number>();
  for (const el of elements) {
    if (el.componentName !== 'Audio') continue;
    if (el.props.role === 'music') continue;
    const src = String(el.props.src ?? '');
    if (!src.includes('/voz-caption-')) continue;

    if (params.mode === 'all') {
      staleAudioIndices.add(el.index);
    } else {
      const targetWin = windows[0];
      const elEnd = el.from + el.durationInFrames;
      const overlaps =
        el.from < targetWin.origEnd && elEnd > targetWin.origFrom;
      if (overlaps || src === targetWin.audioUrl) {
        staleAudioIndices.add(el.index);
      }
    }
  }

  // Match each Avatar3D with its overlapping caption window for automatic lip-sync
  const avatarBindings: Array<{ elementIndex: number; win: SyncWindow }> = [];
  if (params.autoBindAvatar !== false) {
    for (const el of elements) {
      if (el.componentName !== 'Avatar3D') continue;
      const elEnd = el.from + el.durationInFrames;
      let bestWin: SyncWindow | null = null;
      let bestOverlap = 0;
      for (const w of windows) {
        const overlap = Math.min(elEnd, w.origEnd) - Math.max(el.from, w.origFrom);
        if (overlap > bestOverlap) {
          bestOverlap = overlap;
          bestWin = w;
        }
      }
      if (bestWin && bestOverlap > 0) {
        avatarBindings.push({ elementIndex: el.index, win: bestWin });
      }
    }
  }

  let updatedCode = params.tsxCode;

  // Pass 1: Update timings & Avatar3D props BEFORE deleting elements so indices stay exact
  for (const el of elements) {
    if (staleAudioIndices.has(el.index)) continue;

    const isFullBackdrop =
      el.componentName === 'GridBackdrop' ||
      (el.from <= 5 && el.durationInFrames >= effectiveOldTotal * 0.85);

    if (isFullBackdrop) {
      if (el.from !== 0 || el.durationInFrames !== newTotalFrames) {
        updatedCode = updateSequenceTimingInTsx(
          updatedCode,
          el.index,
          0,
          newTotalFrames
        );
      }
      continue;
    }

    if (totalDelta > 0) {
      const nextFrom = Math.max(0, mapFrame(el.from));
      const mappedEnd = mapFrame(el.from + el.durationInFrames);
      const nextDur = Math.max(15, mappedEnd - nextFrom);
      if (nextFrom !== el.from || nextDur !== el.durationInFrames) {
        updatedCode = updateSequenceTimingInTsx(
          updatedCode,
          el.index,
          nextFrom,
          nextDur
        );
      }
    }
  }

  let boundAvatarCount = 0;
  for (const binding of avatarBindings) {
    updatedCode = updateElementPropInTsx(
      updatedCode,
      binding.elementIndex,
      'audioSrc',
      binding.win.audioUrl
    );
    updatedCode = updateElementPropInTsx(
      updatedCode,
      binding.elementIndex,
      'audioOffsetFrames',
      binding.win.newFrom
    );
    updatedCode = updateElementPropInTsx(
      updatedCode,
      binding.elementIndex,
      'speaking',
      true
    );
    boundAvatarCount++;
  }

  // Pass 2: Remove stale auto-generated caption narration tracks in descending index order
  const descRemovalIndices = Array.from(staleAudioIndices).sort((a, b) => b - a);
  for (const idx of descRemovalIndices) {
    updatedCode = removeElementFromTsx(updatedCode, idx);
  }

  // Pass 3: Insert new <Sequence><Audio role="narration" /></Sequence> blocks
  for (const w of windows) {
    updatedCode = insertAudioSequenceIntoTsx(
      updatedCode,
      w.audioUrl,
      w.newFrom,
      w.audioDur,
      { role: 'narration', volume: 1 }
    );
  }

  return {
    tsxCode: updatedCode,
    totalDurationInFrames: newTotalFrames,
    insertedAudioCount: windows.length,
    boundAvatarCount,
    retimedSegments: windows.map((w) => ({
      elementIndex: w.elementIndex,
      fromFrame: w.newFrom,
      durationInFrames: w.newDur,
      audioDurationFrames: w.audioDur,
      audioUrl: w.audioUrl,
    })),
  };
}


