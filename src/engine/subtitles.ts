import { extractExplicitElements } from './tsxSync';

export interface SubtitleCue {
  index: number;
  startSec: number;
  endSec: number;
  text: string;
}

function parseTimestampToSec(raw: string): number {
  const clean = raw.trim().replace(',', '.');
  const parts = clean.split(':').map((p) => Number(p));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return parts[0] ?? 0;
}

function stripCueMarkup(text: string): string {
  return text
    .replace(/<[^>]+>/g, '')
    .replace(/\{\\[^}]+\}/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseSubtitleFile(rawContent: string): SubtitleCue[] {
  const normalized = rawContent
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();
  if (!normalized) return [];

  const blocks = normalized
    .replace(/^WEBVTT[^\n]*\n*/i, '')
    .split(/\n{2,}/);

  const cues: SubtitleCue[] = [];
  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    // Skip NOTE / STYLE / REGION blocks in WebVTT
    if (/^(NOTE|STYLE|REGION)\b/i.test(lines[0])) continue;

    const timingLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (timingLineIdx === -1) continue;

    const timingLine = lines[timingLineIdx];
    const [startRaw, endRest] = timingLine.split('-->');
    if (!startRaw || !endRest) continue;
    const endRaw = endRest.trim().split(/\s+/)[0] ?? '';

    const startSec = Math.max(0, parseTimestampToSec(startRaw));
    const endSec = Math.max(startSec + 0.2, parseTimestampToSec(endRaw));
    const body = stripCueMarkup(lines.slice(timingLineIdx + 1).join(' '));
    if (!body) continue;

    cues.push({
      index: cues.length + 1,
      startSec,
      endSec,
      text: body,
    });
  }

  return cues;
}

function formatSecParts(totalSec: number): {
  hh: string;
  mm: string;
  ss: string;
  ms: string;
} {
  const safeMs = Math.max(0, Math.round(totalSec * 1000));
  const ms = safeMs % 1000;
  const totalSeconds = Math.floor(safeMs / 1000);
  const ss = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const mm = totalMinutes % 60;
  const hh = Math.floor(totalMinutes / 60);
  return {
    hh: String(hh).padStart(2, '0'),
    mm: String(mm).padStart(2, '0'),
    ss: String(ss).padStart(2, '0'),
    ms: String(ms).padStart(3, '0'),
  };
}

export function formatAsSrt(cues: SubtitleCue[]): string {
  return cues
    .map((cue, idx) => {
      const s = formatSecParts(cue.startSec);
      const e = formatSecParts(cue.endSec);
      return `${idx + 1}\n${s.hh}:${s.mm}:${s.ss},${s.ms} --> ${e.hh}:${e.mm}:${e.ss},${e.ms}\n${cue.text}`;
    })
    .join('\n\n')
    .concat(cues.length > 0 ? '\n' : '');
}

export function formatAsVtt(cues: SubtitleCue[]): string {
  const body = cues
    .map((cue, idx) => {
      const s = formatSecParts(cue.startSec);
      const e = formatSecParts(cue.endSec);
      return `${idx + 1}\n${s.hh}:${s.mm}:${s.ss}.${s.ms} --> ${e.hh}:${e.mm}:${e.ss}.${e.ms}\n${cue.text}`;
    })
    .join('\n\n');
  return body ? `WEBVTT\n\n${body}\n` : 'WEBVTT\n\n';
}

export function extractCuesFromTsx(
  tsxCode: string,
  fps: number
): SubtitleCue[] {
  const safeFps = Math.max(1, fps);
  const elements = extractExplicitElements(tsxCode);
  return elements
    .filter(
      (el) =>
        el.componentName === 'KineticCaptions' &&
        typeof el.props.transcript === 'string' &&
        String(el.props.transcript).trim().length > 0
    )
    .map((el, idx) => ({
      index: idx + 1,
      startSec: Number((el.from / safeFps).toFixed(3)),
      endSec: Number(((el.from + el.durationInFrames) / safeFps).toFixed(3)),
      text: String(el.props.transcript).trim(),
    }));
}

export function insertSubtitleCuesIntoTsx(
  tsxCode: string,
  cues: SubtitleCue[],
  fps: number,
  options?: {
    highlightColor?: string;
    fontSize?: number;
    yOffset?: number;
  }
): { tsxCode: string; maxEndFrame: number; insertedCount: number } {
  if (cues.length === 0) {
    return { tsxCode, maxEndFrame: 0, insertedCount: 0 };
  }
  const safeFps = Math.max(1, fps);
  const highlightColor = options?.highlightColor ?? '#10B981';
  const fontSize = options?.fontSize ?? 34;
  const yOffset = options?.yOffset ?? 240;

  let updated = tsxCode;

  // Ensure KineticCaptions is imported from @framecode/elements
  const elementsImportRegex =
    /import\s*\{([^}]+)\}\s*from\s*['"]@framecode\/elements['"];?/;
  const importMatch = elementsImportRegex.exec(updated);
  if (importMatch) {
    const syms = importMatch[1]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!syms.includes('KineticCaptions')) {
      syms.push('KineticCaptions');
      updated = updated.replace(
        elementsImportRegex,
        `import { ${syms.join(', ')} } from '@framecode/elements';`
      );
    }
  } else {
    const remotionImport = /import[^\n]+from\s*['"]remotion['"];?\n?/;
    if (remotionImport.test(updated)) {
      updated = updated.replace(
        remotionImport,
        (m) => `${m}import { KineticCaptions } from '@framecode/elements';\n`
      );
    } else {
      updated = `import { KineticCaptions } from '@framecode/elements';\n${updated}`;
    }
  }

  let maxEndFrame = 0;
  const blocks: string[] = [];
  for (const cue of cues) {
    const from = Math.max(0, Math.round(cue.startSec * safeFps));
    const dur = Math.max(
      12,
      Math.round((cue.endSec - cue.startSec) * safeFps)
    );
    maxEndFrame = Math.max(maxEndFrame, from + dur);
    const safeTranscript = cue.text.replace(/"/g, '\\"');
    blocks.push(
      `      <Sequence from={${from}} durationInFrames={${dur}}>\n        <KineticCaptions transcript="${safeTranscript}" highlightColor="${highlightColor}" fontSize={${fontSize}} yOffset={${yOffset}} />\n      </Sequence>`
    );
  }

  const snippet = '\n' + blocks.join('\n');
  const closingIdx = updated.lastIndexOf('</AbsoluteFill>');
  if (closingIdx !== -1) {
    updated =
      updated.slice(0, closingIdx) + snippet + '\n    ' + updated.slice(closingIdx);
  } else {
    const divIdx = updated.lastIndexOf('</div>');
    if (divIdx !== -1) {
      updated =
        updated.slice(0, divIdx) + snippet + '\n    ' + updated.slice(divIdx);
    }
  }

  return {
    tsxCode: updated,
    maxEndFrame,
    insertedCount: blocks.length,
  };
}
