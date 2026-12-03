import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeWaveformPeaksFromPcm,
  inferAssetTypeFromFilename,
  insertAudioSequenceIntoTsx,
  parseFfprobeJson,
  parseGlbHeaderMetadata,
  retimeTsxWithMeasuredAudio,
  syncCaptionsWithTtsAudio,
} from './audioTiming';
import { extractExplicitElements } from './tsxSync';

test('inferAssetTypeFromFilename detects audio, video, image, svg, font, subtitle, and model3d', () => {
  assert.equal(inferAssetTypeFromFilename('locucion.wav', 'audio/wav'), 'audio');
  assert.equal(inferAssetTypeFromFilename('presentador.mp4'), 'video');
  assert.equal(inferAssetTypeFromFilename('logo.svg'), 'svg');
  assert.equal(inferAssetTypeFromFilename('captura.webp'), 'image');
  assert.equal(inferAssetTypeFromFilename('inter.woff2'), 'font');
  assert.equal(inferAssetTypeFromFilename('subtitulos.srt'), 'subtitle');
  assert.equal(
    inferAssetTypeFromFilename('avatar.glb', 'model/gltf-binary'),
    'model3d'
  );
  assert.equal(inferAssetTypeFromFilename('escena.gltf'), 'model3d');
});

test('parseGlbHeaderMetadata validates GLB header and extracts mesh/morph/skeleton stats', () => {
  const jsonPayload = JSON.stringify({
    asset: { version: '2.0' },
    meshes: [
      {
        extras: { targetNames: ['jawOpen', 'eyeBlinkLeft'] },
        primitives: [{ targets: [{ POSITION: 0 }] }],
      },
    ],
    animations: [{ name: 'Talk' }],
    skins: [{ joints: [0, 1] }],
  });
  const paddedLen = Math.ceil(Buffer.byteLength(jsonPayload) / 4) * 4;
  const jsonBuf = Buffer.alloc(paddedLen, 0x20);
  jsonBuf.write(jsonPayload, 0, 'utf-8');

  const glb = Buffer.alloc(12 + 8 + paddedLen);
  glb.write('glTF', 0, 'ascii');
  glb.writeUInt32LE(2, 4);
  glb.writeUInt32LE(glb.length, 8);
  glb.writeUInt32LE(paddedLen, 12);
  glb.writeUInt32LE(0x4e4f534a, 16);
  jsonBuf.copy(glb, 20);

  const meta = parseGlbHeaderMetadata(glb);
  assert.equal(meta.valid, true);
  assert.equal(meta.version, 2);
  assert.equal(meta.meshCount, 1);
  assert.equal(meta.animationCount, 1);
  assert.equal(meta.hasMorphTargets, true);
  assert.equal(meta.hasMouthMorphs, true);
  assert.equal(meta.hasSkeleton, true);

  const invalid = parseGlbHeaderMetadata(Buffer.from('not-a-glb-file-123456'));
  assert.equal(invalid.valid, false);
});

test('parseFfprobeJson extracts duration, dimensions, fps, codec, and sampleRate', () => {
  const sample = JSON.stringify({
    format: { duration: '4.250000' },
    streams: [
      {
        codec_type: 'audio',
        codec_name: 'pcm_s16le',
        sample_rate: '24000',
        duration: '4.250000',
      },
    ],
  });
  const parsed = parseFfprobeJson(sample);
  assert.equal(parsed.durationSec, 4.25);
  assert.equal(parsed.sampleRate, 24000);
  assert.equal(parsed.codec, 'pcm_s16le');
  assert.equal(parsed.hasAudio, true);
  assert.equal(parsed.hasVideo, false);
});

test('computeWaveformPeaksFromPcm computes normalized amplitude bins', () => {
  const buf = Buffer.alloc(16 * 2);
  for (let i = 0; i < 8; i++) buf.writeInt16LE(16384, i * 2);
  for (let i = 8; i < 16; i++) buf.writeInt16LE(-32768, i * 2);
  const peaks = computeWaveformPeaksFromPcm(buf, 8);
  assert.equal(peaks.length, 8);
  assert.equal(peaks[0], 0.5);
  assert.equal(peaks[7], 1);
});

test('retimeTsxWithMeasuredAudio adjusts Sequence windows and injects <Audio> layers', () => {
  const initialTsx = `import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import { GridBackdrop, AnimatedTitle, KineticCaptions } from '@framecode/elements';

export const MainComposition: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: '#0B0F17' }}>
      <Sequence from={0} durationInFrames={180}>
        <GridBackdrop baseColor="#0B0F17" gridColor="#1E293B" />
      </Sequence>
      <Sequence from={0} durationInFrames={90}>
        <AnimatedTitle title="Escena 1" subtitle="Intro" />
      </Sequence>
      <Sequence from={0} durationInFrames={90}>
        <KineticCaptions transcript="Hola bienvenidos" highlightColor="#10B981" />
      </Sequence>
      <Sequence from={90} durationInFrames={90}>
        <AnimatedTitle title="Escena 2" subtitle="Cierre" />
      </Sequence>
    </AbsoluteFill>
  );
};`;

  const result = retimeTsxWithMeasuredAudio({
    tsxCode: initialTsx,
    fps: 30,
    initialTotalFrames: 180,
    scenes: [
      {
        order: 1,
        name: 'Intro',
        estimatedDurationSec: 3,
        measuredDurationSec: 4.5, // (4.5 + 0.35) * 30 = 146 frames
        narration: 'Hola bienvenidos',
        audioUrl: '/workspace/demo/public/tts-escena-1.wav',
      },
      {
        order: 2,
        name: 'Cierre',
        estimatedDurationSec: 3,
        measuredDurationSec: 2.0, // (2.0 + 0.35) * 30 = 71 frames
        narration: 'Comienza hoy mismo',
        audioUrl: '/workspace/demo/public/tts-escena-2.wav',
      },
    ],
  });

  assert.equal(result.retimedScenes[0].fromFrame, 0);
  assert.equal(result.retimedScenes[0].durationInFrames, 146);
  assert.equal(result.retimedScenes[1].fromFrame, 146);
  assert.equal(result.retimedScenes[1].durationInFrames, 71);
  assert.equal(result.totalDurationInFrames, 217);

  const elements = extractExplicitElements(result.tsxCode);
  const backdrop = elements.find((e) => e.componentName === 'GridBackdrop');
  assert.equal(backdrop?.durationInFrames, 217);

  const secondTitle = elements.filter((e) => e.componentName === 'AnimatedTitle')[1];
  assert.equal(secondTitle.from, 146);
  assert.equal(secondTitle.durationInFrames, 71);

  const audios = elements.filter((e) => e.componentName === 'Audio');
  assert.equal(audios.length, 2);
  assert.equal(audios[0].from, 0);
  assert.equal(audios[0].durationInFrames, 146);
  assert.equal(audios[1].from, 146);
  assert.equal(audios[1].durationInFrames, 71);
});

test('insertAudioSequenceIntoTsx adds Audio import and Sequence block', () => {
  const base = `import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';

export const Demo: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: '#0B0F17' }}>
    </AbsoluteFill>
  );
};`;
  const updated = insertAudioSequenceIntoTsx(
    base,
    '/workspace/simu/public/voz.wav',
    15,
    120
  );
  assert.ok(updated.includes('Audio'));
  const els = extractExplicitElements(updated);
  assert.equal(els.length, 1);
  assert.equal(els[0].componentName, 'Audio');
  assert.equal(els[0].from, 15);
  assert.equal(els[0].durationInFrames, 120);
  assert.equal(els[0].props.src, '/workspace/simu/public/voz.wav');
});

test('syncCaptionsWithTtsAudio expands scenes when needed, preserves music, inserts narration tracks, and binds Avatar3D', () => {
  const tsx = `import React from 'react';
import { AbsoluteFill, Audio, Sequence } from 'remotion';
import { GridBackdrop, Avatar3D, KineticCaptions } from '@framecode/elements';

export const MainComposition: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: '#131B36' }}>
      <Sequence from={0} durationInFrames={180}>
        <GridBackdrop baseColor="#131B36" gridColor="#2A3B68" />
      </Sequence>
      <Sequence from={0} durationInFrames={180}>
        <Audio src="/workspace/simu/public/musica.wav" volume={0.32} startFrom={0} role="music" ducking={true} duckVolume={0.18} />
      </Sequence>
      <Sequence from={0} durationInFrames={90}>
        <Avatar3D src="/workspace/simu/public/ghost.glb" speaking={true} />
      </Sequence>
      <Sequence from={0} durationInFrames={90}>
        <KineticCaptions transcript="¿Te quedaste sin internet? ¡Tranqui!" highlightColor="#FBBF24" />
      </Sequence>
      <Sequence from={90} durationInFrames={90}>
        <Avatar3D src="/workspace/simu/public/ghost.glb" speaking={true} />
      </Sequence>
      <Sequence from={90} durationInFrames={90}>
        <KineticCaptions transcript="Ahora podés usar Simu sin conexión." highlightColor="#34D399" />
      </Sequence>
    </AbsoluteFill>
  );
};`;

  const elements = extractExplicitElements(tsx);
  const captions = elements.filter((e) => e.componentName === 'KineticCaptions');
  assert.equal(captions.length, 2);

  // Caption 1 audio is 3.8s -> ceil((3.8 + 0.2) * 30) = 120 frames (> 90f original slot)
  // Caption 2 audio is 2.0s -> ceil((2.0 + 0.2) * 30) = 66 frames (fits inside 90f slot)
  const synced = syncCaptionsWithTtsAudio({
    tsxCode: tsx,
    fps: 30,
    initialTotalFrames: 180,
    mode: 'all',
    captions: [
      {
        elementIndex: captions[0].index,
        audioUrl: '/workspace/simu/public/voz-caption-1-a.wav',
        measuredDurationSec: 3.8,
      },
      {
        elementIndex: captions[1].index,
        audioUrl: '/workspace/simu/public/voz-caption-2-a.wav',
        measuredDurationSec: 2.0,
      },
    ],
  });

  assert.equal(synced.insertedAudioCount, 2);
  assert.equal(synced.boundAvatarCount, 2);
  assert.equal(synced.totalDurationInFrames, 210);

  const after = extractExplicitElements(synced.tsxCode);
  const backdrop = after.find((e) => e.componentName === 'GridBackdrop');
  const music = after.find(
    (e) => e.componentName === 'Audio' && e.props.role === 'music'
  );
  const narrations = after.filter(
    (e) => e.componentName === 'Audio' && e.props.role === 'narration'
  );
  const avatars = after.filter((e) => e.componentName === 'Avatar3D');
  const capsAfter = after.filter((e) => e.componentName === 'KineticCaptions');

  assert.equal(backdrop?.durationInFrames, 210);
  assert.equal(music?.durationInFrames, 210);
  assert.equal(capsAfter[0].from, 0);
  assert.equal(capsAfter[0].durationInFrames, 120);
  assert.equal(capsAfter[1].from, 120);
  assert.equal(capsAfter[1].durationInFrames, 90);

  assert.equal(narrations.length, 2);
  assert.equal(narrations[0].from, 0);
  assert.equal(narrations[0].durationInFrames, 120);
  assert.equal(narrations[1].from, 120);
  assert.equal(narrations[1].durationInFrames, 66);

  assert.equal(avatars[0].props.audioSrc, '/workspace/simu/public/voz-caption-1-a.wav');
  assert.equal(avatars[0].props.audioOffsetFrames, 0);
  assert.equal(avatars[1].from, 120);
  assert.equal(avatars[1].props.audioSrc, '/workspace/simu/public/voz-caption-2-a.wav');
  assert.equal(avatars[1].props.audioOffsetFrames, 120);

  // Idempotent re-generation replaces stale voz-caption-* narration tracks without duplicating or touching music
  const capsBeforeResync = after.filter((e) => e.componentName === 'KineticCaptions');
  const resynced = syncCaptionsWithTtsAudio({
    tsxCode: synced.tsxCode,
    fps: 30,
    initialTotalFrames: synced.totalDurationInFrames,
    mode: 'all',
    captions: [
      {
        elementIndex: capsBeforeResync[0].index,
        audioUrl: '/workspace/simu/public/voz-caption-1-b.wav',
        measuredDurationSec: 3.8,
      },
      {
        elementIndex: capsBeforeResync[1].index,
        audioUrl: '/workspace/simu/public/voz-caption-2-b.wav',
        measuredDurationSec: 2.0,
      },
    ],
  });

  const finalEls = extractExplicitElements(resynced.tsxCode);
  const finalMusic = finalEls.filter(
    (e) => e.componentName === 'Audio' && e.props.role === 'music'
  );
  const finalNarrations = finalEls.filter(
    (e) => e.componentName === 'Audio' && e.props.role === 'narration'
  );
  assert.equal(finalMusic.length, 1);
  assert.equal(finalNarrations.length, 2);
  assert.equal(
    finalNarrations[0].props.src,
    '/workspace/simu/public/voz-caption-1-b.wav'
  );
  assert.equal(
    finalNarrations[1].props.src,
    '/workspace/simu/public/voz-caption-2-b.wav'
  );
});

test('syncCaptionsWithTtsAudio single mode converts only target caption and shifts downstream scenes', () => {
  const tsx = `import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import { Avatar3D, KineticCaptions } from '@framecode/elements';

export const Demo: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: '#0B0F17' }}>
      <Sequence from={0} durationInFrames={90}>
        <Avatar3D src="/workspace/simu/public/ghost.glb" speaking={true} />
      </Sequence>
      <Sequence from={0} durationInFrames={90}>
        <KineticCaptions transcript="Primera frase" />
      </Sequence>
      <Sequence from={90} durationInFrames={90}>
        <KineticCaptions transcript="Segunda frase" />
      </Sequence>
    </AbsoluteFill>
  );
};`;

  const caps = extractExplicitElements(tsx).filter(
    (e) => e.componentName === 'KineticCaptions'
  );
  const result = syncCaptionsWithTtsAudio({
    tsxCode: tsx,
    fps: 30,
    initialTotalFrames: 180,
    mode: 'single',
    captions: [
      {
        elementIndex: caps[0].index,
        audioUrl: '/workspace/simu/public/voz-caption-1-single.wav',
        measuredDurationSec: 4.0, // ceil((4.0 + 0.2) * 30) = 126 frames
      },
    ],
  });

  assert.equal(result.insertedAudioCount, 1);
  assert.equal(result.boundAvatarCount, 1);
  assert.equal(result.totalDurationInFrames, 216);

  const els = extractExplicitElements(result.tsxCode);
  const audios = els.filter((e) => e.componentName === 'Audio');
  assert.equal(audios.length, 1);
  assert.equal(audios[0].durationInFrames, 126);
  const secondCap = els.filter((e) => e.componentName === 'KineticCaptions')[1];
  assert.equal(secondCap.from, 126);
  assert.equal(secondCap.durationInFrames, 90);
});

