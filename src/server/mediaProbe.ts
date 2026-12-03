import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import {
  computeWaveformPeaksFromPcm,
  parseFfprobeJson,
  type ProbedMediaInfo,
} from '../engine/audioTiming';

const execFileAsync = promisify(execFile);

const ALLOWED_MEDIA_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.svg',
  '.mp4',
  '.webm',
  '.mov',
  '.m4v',
  '.mp3',
  '.wav',
  '.aac',
  '.m4a',
  '.ogg',
  '.opus',
  '.flac',
  '.srt',
  '.vtt',
  '.ttf',
  '.otf',
  '.woff',
  '.woff2',
  '.glb',
  '.gltf',
]);

export function sanitizeUploadFilename(rawName: string): string {
  const base = path.basename(rawName || '').trim();
  const ext = path.extname(base).toLowerCase();
  if (!ext || !ALLOWED_MEDIA_EXTENSIONS.has(ext)) {
    throw new Error(
      `Formato no permitido (${ext || 'sin extensión'}). Usa PNG, JPG, WebP, SVG, MP4, WebM, MOV, MP3, WAV, AAC, M4A, OGG, GLB/GLTF, SRT, VTT o fuentes.`
    );
  }
  const stem = path
    .basename(base, ext)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);

  return `${stem || 'recurso'}${ext}`;
}

export async function probeMediaFile(
  filePath: string
): Promise<ProbedMediaInfo> {
  try {
    const { stdout } = await execFileAsync(
      'ffprobe',
      [
        '-v',
        'quiet',
        '-print_format',
        'json',
        '-show_format',
        '-show_streams',
        filePath,
      ],
      { timeout: 10000, maxBuffer: 2 * 1024 * 1024 }
    );
    return parseFfprobeJson(stdout);
  } catch {
    return { hasAudio: false, hasVideo: false };
  }
}

export async function extractAudioWaveform(
  filePath: string,
  bins = 48
): Promise<number[]> {
  try {
    const { stdout } = await execFileAsync(
      'ffmpeg',
      [
        '-v',
        'error',
        '-i',
        filePath,
        '-vn',
        '-ac',
        '1',
        '-ar',
        '8000',
        '-f',
        's16le',
        'pipe:1',
      ],
      {
        encoding: 'buffer',
        timeout: 12000,
        maxBuffer: 16 * 1024 * 1024,
      }
    );
    if (!Buffer.isBuffer(stdout) || stdout.length < 4) return [];
    return computeWaveformPeaksFromPcm(stdout, bins);
  } catch {
    return [];
  }
}
