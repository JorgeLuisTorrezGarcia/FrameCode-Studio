import { extractExplicitElements, updateElementPropInTsx } from './tsxSync';

export type AspectPreset = '16:9' | '9:16' | '1:1';

export function classifyAspectRatio(width: number, height: number): AspectPreset {
  if (width < height) return '9:16';
  if (width === height) return '1:1';
  return '16:9';
}

/**
 * Deterministically adapts explicit JSX scene elements in TSX when switching
 * between 16:9 (horizontal), 9:16 (vertical/Reels), and 1:1 (square), preserving
 * readability, safe margins, and Avatar3D / KineticCaptions placement.
 */
export function adaptTsxForAspectRatio(
  tsxCode: string,
  targetWidth: number,
  targetHeight: number
): { tsxCode: string; adjustedCount: number; targetPreset: AspectPreset } {
  const targetPreset = classifyAspectRatio(targetWidth, targetHeight);
  const elements = extractExplicitElements(tsxCode);
  if (elements.length === 0) {
    return { tsxCode, adjustedCount: 0, targetPreset };
  }

  const hasWideCard = elements.some((el) =>
    [
      'BrowserMockup',
      'PhoneMockup',
      'CodeHighlighter',
      'MetricBarChart',
      'MathFormulaCard',
    ].includes(el.componentName)
  );

  let nextCode = tsxCode;
  let adjustedCount = 0;

  const setProp = (
    idx: number,
    propName: string,
    nextVal: string | number | boolean
  ) => {
    const before = nextCode;
    nextCode = updateElementPropInTsx(nextCode, idx, propName, nextVal);
    if (nextCode !== before) adjustedCount++;
  };

  for (const el of elements) {
    if (targetPreset === '9:16') {
      if (el.componentName === 'Avatar3D') {
        const pos = String(el.props.positionPreset ?? 'center');
        if (pos === 'right' || pos === 'left') {
          setProp(el.index, 'positionPreset', hasWideCard ? 'bottom-right' : 'center');
        }
        const curScale = Number(el.props.scale ?? 1);
        if (curScale > 0.9) {
          setProp(el.index, 'scale', hasWideCard ? 0.82 : 0.9);
        }
      } else if (el.componentName === 'PhoneMockup') {
        setProp(el.index, 'positionPreset', 'center');
        setProp(el.index, 'scale', 1.15);
      } else if (el.componentName === 'AnimatedTitle') {
        const curFont = Number(el.props.fontSize ?? 68);
        if (curFont > 60) setProp(el.index, 'fontSize', 58);
        setProp(el.index, 'align', 'center');
        if (hasWideCard) {
          setProp(el.index, 'yOffset', -180);
        }
      } else if (el.componentName === 'KineticCaptions') {
        setProp(el.index, 'yOffset', 540);
        const curFont = Number(el.props.fontSize ?? 34);
        if (curFont < 40) setProp(el.index, 'fontSize', 42);
      } else if (el.componentName === 'LowerThird') {
        setProp(el.index, 'align', 'left');
      } else if (el.componentName === 'BrowserMockup') {
        const curScale = Number(el.props.scale ?? 1);
        if (curScale > 0.95) setProp(el.index, 'scale', 0.92);
      }
    } else if (targetPreset === '1:1') {
      if (el.componentName === 'Avatar3D') {
        const pos = String(el.props.positionPreset ?? 'center');
        if (pos === 'right' || pos === 'left') {
          setProp(el.index, 'positionPreset', 'bottom-right');
        }
        const curScale = Number(el.props.scale ?? 1);
        if (curScale > 0.92) setProp(el.index, 'scale', 0.88);
      } else if (el.componentName === 'AnimatedTitle') {
        const curFont = Number(el.props.fontSize ?? 68);
        if (curFont > 64) setProp(el.index, 'fontSize', 62);
      } else if (el.componentName === 'KineticCaptions') {
        setProp(el.index, 'yOffset', 340);
        setProp(el.index, 'fontSize', 36);
      }
    } else {
      // Restore balanced 16:9 widescreen proportions
      if (el.componentName === 'KineticCaptions') {
        const curY = Number(el.props.yOffset ?? 240);
        if (curY > 300) setProp(el.index, 'yOffset', 240);
        const curFont = Number(el.props.fontSize ?? 34);
        if (curFont > 36) setProp(el.index, 'fontSize', 34);
      } else if (el.componentName === 'AnimatedTitle') {
        const curY = Number(el.props.yOffset ?? 0);
        if (curY < -100) setProp(el.index, 'yOffset', 0);
      } else if (el.componentName === 'Avatar3D') {
        const curScale = Number(el.props.scale ?? 1);
        if (curScale < 0.9) setProp(el.index, 'scale', 1);
      }
    }
  }

  return { tsxCode: nextCode, adjustedCount, targetPreset };
}
