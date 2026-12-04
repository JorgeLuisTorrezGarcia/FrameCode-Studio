import type { ParsedJsxElement, TsxValidationResult } from '../types/studio';

const FORBIDDEN_PATTERNS: Array<{ pattern: RegExp; message: string }> = [
  {
    pattern: /\bMath\.random\s*\(/,
    message:
      'Uso no determinista de Math.random(). Usa seededRandom("semilla") o random("semilla") para garantizar reproducibilidad entre fotogramas.',
  },
  {
    pattern: /\bDate\.now\s*\(|\bnew\s+Date\s*\(/,
    message:
      'Uso de reloj en tiempo real (Date). La animación debe calcularse únicamente a partir de frame / fps.',
  },
  {
    pattern: /\bperformance\.now\s*\(/,
    message:
      'Uso de performance.now(). Sustituye por useCurrentFrame() / fps para mantener el render determinista.',
  },
  {
    pattern: /\b(setInterval|setTimeout|requestAnimationFrame)\s*\(/,
    message:
      'Temporizador asíncrono detectado. Remotion exige cálculo síncrono y puro por fotograma.',
  },
  {
    pattern: /\b(eval|Function|fetch|XMLHttpRequest|window\.open)\b/,
    message:
      'API restringida por seguridad en entorno de composición TSX (QA-10).',
  },
];

export function validateTsxDeterminism(code: string): TsxValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!code || !code.trim()) {
    errors.push('El archivo TSX está vacío.');
    return { valid: false, errors, warnings };
  }

  for (const rule of FORBIDDEN_PATTERNS) {
    if (rule.pattern.test(code)) {
      errors.push(rule.message);
    }
  }

  // Check balanced curly braces and parentheses outside strings/comments
  const stripped = code
    .replace(/\/\/.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(["'`])(?:\\.|(?!\1)[^\\])*\1/g, '""');

  let braces = 0;
  let parens = 0;
  for (const ch of stripped) {
    if (ch === '{') braces++;
    if (ch === '}') braces--;
    if (ch === '(') parens++;
    if (ch === ')') parens--;
    if (braces < 0 || parens < 0) {
      errors.push('Llaves o paréntesis desbalanceados en el código TSX.');
      break;
    }
  }
  if (braces !== 0) {
    errors.push(`Llaves sin cerrar detectadas (diferencia: ${braces}).`);
  }
  if (parens !== 0) {
    errors.push(`Paréntesis sin cerrar detectados (diferencia: ${parens}).`);
  }

  if (!/export\s+(const|function|default)\s+/.test(code)) {
    warnings.push(
      'No se detectó una exportación estándar de composición (export const MainComposition).'
    );
  }

  if (/\.map\s*\(/.test(code)) {
    warnings.push(
      'Elementos generados mediante .map() mantienen compatibilidad en render, pero la edición visual individual requiere nodos JSX explícitos.'
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export function extractImportedLibrarySymbols(code: string): string[] {
  const symbols = new Set<string>();
  const importRegex =
    /import\s*\{([^}]+)\}\s*from\s*['"]@framecode\/elements['"];?/g;
  let match: RegExpExecArray | null;
  while ((match = importRegex.exec(code)) !== null) {
    const rawList = match[1].split(',');
    for (const item of rawList) {
      const cleaned = item
        .trim()
        .replace(/\s+as\s+\w+$/, '')
        .trim();
      if (cleaned) symbols.add(cleaned);
    }
  }
  return Array.from(symbols);
}

function extractTopLevelConstants(
  code: string
): Record<string, string | number | boolean> {
  const constants: Record<string, string | number | boolean> = {};
  const declRegex =
    /^[ \t]*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)(?:\s*:\s*[^=]+)?\s*=\s*(?:"([^"]*)"|'([^']*)'|`([^`${}]*)`|(true|false)|(-?\d+(?:\.\d+)?))\s*;?/gm;
  let m: RegExpExecArray | null;
  while ((m = declRegex.exec(code)) !== null) {
    const name = m[1];
    if (m[2] !== undefined) {
      constants[name] = m[2];
    } else if (m[3] !== undefined) {
      constants[name] = m[3];
    } else if (m[4] !== undefined) {
      constants[name] = m[4];
    } else if (m[5] !== undefined) {
      constants[name] = m[5] === 'true';
    } else if (m[6] !== undefined) {
      constants[name] = Number(m[6]);
    }
  }
  return constants;
}

function parsePropsString(
  rawProps: string,
  constants?: Record<string, string | number | boolean>
): Record<string, string | number | boolean> {
  const props: Record<string, string | number | boolean> = {};
  // Match key="string", key='string', key={number}, key={true|false}, key={'string'}, key={CONST}
  const propRegex =
    /([A-Za-z_][\w]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|\{([^}]+)\})/g;
  let m: RegExpExecArray | null;
  while ((m = propRegex.exec(rawProps)) !== null) {
    const key = m[1];
    if (m[2] !== undefined) {
      props[key] = m[2];
    } else if (m[3] !== undefined) {
      props[key] = m[3];
    } else if (m[4] !== undefined) {
      const expr = m[4].trim();
      if (expr === 'true') {
        props[key] = true;
      } else if (expr === 'false') {
        props[key] = false;
      } else if (/^-?\d+(\.\d+)?$/.test(expr)) {
        props[key] = Number(expr);
      } else if (
        (expr.startsWith('"') && expr.endsWith('"')) ||
        (expr.startsWith("'") && expr.endsWith("'")) ||
        (expr.startsWith('`') && expr.endsWith('`') && !expr.includes('${'))
      ) {
        props[key] = expr.slice(1, -1);
      } else if (
        constants &&
        /^[A-Za-z_$][\w$]*$/.test(expr) &&
        Object.prototype.hasOwnProperty.call(constants, expr)
      ) {
        props[key] = constants[expr];
      } else {
        props[key] = expr;
      }
    }
  }
  return props;
}

function formatPropValue(value: string | number | boolean): string {
  if (typeof value === 'string') {
    const escaped = value.replace(/"/g, '\\"');
    return `"${escaped}"`;
  }
  if (typeof value === 'number') {
    return `{${value}}`;
  }
  return `{${value ? 'true' : 'false'}}`;
}

/**
 * Extracts explicit JSX scene elements (either wrapped in <Sequence> or direct library tags)
 * so the Visual Inspector and Timeline stay strictly synchronized with the TSX source of truth.
 */
export function extractExplicitElements(code: string): ParsedJsxElement[] {
  const elements: ParsedJsxElement[] = [];
  const constants = extractTopLevelConstants(code);
  const ignoredTags = new Set([
    'AbsoluteFill',
    'Sequence',
    'Series',
    'Loop',
    'Freeze',
    'div',
    'span',
    'svg',
    'path',
    'p',
    'h1',
    'h2',
    'h3',
  ]);

  // First find <Sequence ...> blocks with single direct child element
  const seqRegex =
    /<Sequence\b([^>]*)>\s*<([A-Z][\w]*)\b([^>]*)\/>\s*<\/Sequence>/g;
  const matchedRanges: Array<[number, number]> = [];
  let match: RegExpExecArray | null;

  while ((match = seqRegex.exec(code)) !== null) {
    const seqProps = parsePropsString(match[1], constants);
    const componentName = match[2];
    const elProps = parsePropsString(match[3], constants);
    const line = code.slice(0, match.index).split('\n').length;
    matchedRanges.push([match.index, match.index + match[0].length]);
    elements.push({
      index: elements.length,
      componentName,
      from: typeof seqProps.from === 'number' ? seqProps.from : 0,
      durationInFrames:
        typeof seqProps.durationInFrames === 'number'
          ? seqProps.durationInFrames
          : 90,
      hasSequenceWrapper: true,
      props: elProps,
      line,
    });
  }

  // Also scan standalone self-closing PascalCase components not inside already matched Sequence blocks
  const standaloneRegex = /<([A-Z][\w]*)\b([^>]*)\/>/g;
  while ((match = standaloneRegex.exec(code)) !== null) {
    const start = match.index;
    const isInsideMatched = matchedRanges.some(
      ([s, e]) => start >= s && start <= e
    );
    if (isInsideMatched) continue;
    const componentName = match[1];
    if (ignoredTags.has(componentName)) continue;
    const elProps = parsePropsString(match[2], constants);
    const line = code.slice(0, start).split('\n').length;
    elements.push({
      index: elements.length,
      componentName,
      from: 0,
      durationInFrames: 150,
      hasSequenceWrapper: false,
      props: elProps,
      line,
    });
  }

  return elements.sort((a, b) => a.line - b.line).map((el, idx) => ({ ...el, index: idx }));
}

export function computeMaxSequenceEndFrame(code: string): number {
  const elements = extractExplicitElements(code);
  let maxEnd = 0;
  for (const el of elements) {
    if (!el.hasSequenceWrapper) continue;
    const end = Math.max(0, el.from) + Math.max(1, el.durationInFrames);
    if (end > maxEnd) maxEnd = end;
  }
  return maxEnd;
}

interface TagMatch {
  fullStart: number;
  fullEnd: number;
  tagStart: number;
  tagEnd: number;
  seqStart?: number;
  seqEnd?: number;
  seqAttrs?: string;
  componentName: string;
  attrs: string;
  line: number;
}

function findTagMatches(code: string): TagMatch[] {
  const ignoredTags = new Set([
    'AbsoluteFill',
    'Sequence',
    'Series',
    'Loop',
    'Freeze',
  ]);
  const matches: TagMatch[] = [];
  const matchedRanges: Array<[number, number]> = [];

  const seqRegex =
    /(<Sequence\b([^>]*)>)\s*(<([A-Z][\w]*)\b([^>]*)\/>)\s*<\/Sequence>/g;
  let m: RegExpExecArray | null;
  while ((m = seqRegex.exec(code)) !== null) {
    const seqStart = m.index;
    const seqEnd = m.index + m[1].length;
    const tagStart = m.index + m[0].indexOf(m[3]);
    const tagEnd = tagStart + m[3].length;
    matchedRanges.push([m.index, m.index + m[0].length]);
    matches.push({
      fullStart: m.index,
      fullEnd: m.index + m[0].length,
      tagStart,
      tagEnd,
      seqStart,
      seqEnd,
      seqAttrs: m[2],
      componentName: m[4],
      attrs: m[5],
      line: code.slice(0, m.index).split('\n').length,
    });
  }

  const standaloneRegex = /<([A-Z][\w]*)\b([^>]*)\/>/g;
  while ((m = standaloneRegex.exec(code)) !== null) {
    const start = m.index;
    if (matchedRanges.some(([s, e]) => start >= s && start <= e)) continue;
    if (ignoredTags.has(m[1])) continue;
    matches.push({
      fullStart: start,
      fullEnd: start + m[0].length,
      tagStart: start,
      tagEnd: start + m[0].length,
      componentName: m[1],
      attrs: m[2],
      line: code.slice(0, start).split('\n').length,
    });
  }

  return matches.sort((a, b) => a.line - b.line);
}

function setAttrInString(
  attrs: string,
  propName: string,
  value: string | number | boolean
): string {
  const formatted = `${propName}=${formatPropValue(value)}`;
  const existingRegex = new RegExp(
    `(\\s+${propName}\\s*=\\s*(?:"[^"]*"|'[^']*'|\\{[^}]+\\}))`
  );
  if (existingRegex.test(attrs)) {
    return attrs.replace(existingRegex, ` ${formatted}`);
  }
  const trimmedEnd = attrs.replace(/\s+$/, '');
  return `${trimmedEnd} ${formatted} `;
}

export function updateElementPropInTsx(
  code: string,
  elementIndex: number,
  propName: string,
  value: string | number | boolean
): string {
  const matches = findTagMatches(code);
  const target = matches[elementIndex];
  if (!target) return code;

  const newAttrs = setAttrInString(target.attrs, propName, value);
  const newTag = `<${target.componentName}${newAttrs}/>`;
  return (
    code.slice(0, target.tagStart) + newTag + code.slice(target.tagEnd)
  );
}

export function updateSequenceTimingInTsx(
  code: string,
  elementIndex: number,
  from: number,
  durationInFrames: number
): string {
  const matches = findTagMatches(code);
  const target = matches[elementIndex];
  if (!target) return code;

  const safeFrom = Math.max(0, Math.round(from));
  const safeDuration = Math.max(1, Math.round(durationInFrames));

  if (
    target.seqStart !== undefined &&
    target.seqEnd !== undefined &&
    target.seqAttrs !== undefined
  ) {
    let nextAttrs = setAttrInString(target.seqAttrs, 'from', safeFrom);
    nextAttrs = setAttrInString(nextAttrs, 'durationInFrames', safeDuration);
    const newSeqOpen = `<Sequence${nextAttrs}>`;
    return (
      code.slice(0, target.seqStart) + newSeqOpen + code.slice(target.seqEnd)
    );
  }

  // Wrap standalone tag in a <Sequence>
  const originalTag = code.slice(target.tagStart, target.tagEnd);
  const wrapped = `<Sequence from={${safeFrom}} durationInFrames={${safeDuration}}>\n        ${originalTag}\n      </Sequence>`;
  return code.slice(0, target.tagStart) + wrapped + code.slice(target.tagEnd);
}

export function removeElementFromTsx(
  code: string,
  elementIndex: number
): string {
  const matches = findTagMatches(code);
  const target = matches[elementIndex];
  if (!target) return code;
  const before = code.slice(0, target.fullStart).replace(/[ \t]+$/, '');
  const after = code.slice(target.fullEnd).replace(/^\r?\n/, '');
  return before + after;
}

export function insertLibraryElementIntoTsx(
  code: string,
  importName: string,
  defaultProps: Record<string, string | number | boolean>,
  from = 0,
  durationInFrames = 120
): string {
  let updated = code;

  // 1. Add import symbol to @framecode/elements without duplicating
  const existingImportRegex =
    /import\s*\{([^}]+)\}\s*from\s*['"]@framecode\/elements['"];?/;
  const match = existingImportRegex.exec(updated);
  if (match) {
    const symbols = match[1]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!symbols.includes(importName)) {
      symbols.push(importName);
      updated = updated.replace(
        existingImportRegex,
        `import { ${symbols.join(', ')} } from '@framecode/elements';`
      );
    }
  } else {
    // Insert after remotion import or at top
    const remotionImport = /import[^\n]+from\s*['"]remotion['"];?\n?/;
    if (remotionImport.test(updated)) {
      updated = updated.replace(
        remotionImport,
        (m) => `${m}import { ${importName} } from '@framecode/elements';\n`
      );
    } else {
      updated = `import { ${importName} } from '@framecode/elements';\n${updated}`;
    }
  }

  // 2. Build explicit JSX node
  const propsInline = Object.entries(defaultProps)
    .map(([k, v]) => `${k}=${formatPropValue(v)}`)
    .join(' ');
  const jsxBlock = `\n      <Sequence from={${from}} durationInFrames={${durationInFrames}}>\n        <${importName} ${propsInline} />\n      </Sequence>`;

  // 3. Insert before closing </AbsoluteFill>
  const closingIdx = updated.lastIndexOf('</AbsoluteFill>');
  if (closingIdx !== -1) {
    updated =
      updated.slice(0, closingIdx) +
      jsxBlock +
      '\n    ' +
      updated.slice(closingIdx);
  } else {
    const returnCloseIdx = updated.lastIndexOf('</div>');
    if (returnCloseIdx !== -1) {
      updated =
        updated.slice(0, returnCloseIdx) +
        jsxBlock +
        '\n    ' +
        updated.slice(returnCloseIdx);
    }
  }

  return updated;
}

export function replaceAssetUrlInTsx(
  code: string,
  oldUrl: string,
  newUrl: string
): string {
  if (!oldUrl || oldUrl === newUrl) return code;
  return code.split(oldUrl).join(newUrl);
}

export function createEmptyCompositionTsx(name: string): string {
  const safeName = name.replace(/[^A-Za-z0-9]/g, '') || 'MainComposition';
  return `import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';

export const ${safeName}: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: '#0B0F17' }}>
      {/* Composición vacía lista para recibir elementos de @framecode/elements o código TSX propio */}
    </AbsoluteFill>
  );
};
`;
}

