import type { DifficultyMode, RunSummary } from '../core/types';

const CARD_WIDTH = 1080;
const CARD_HEIGHT = 620;
const FONT_SANS = '"Yu Gothic UI", "Hiragino Kaku Gothic ProN", "Meiryo", system-ui, sans-serif';
const FONT_SERIF = '"Yu Mincho", "Hiragino Mincho ProN", Georgia, serif';
const LINE_START_FORBIDDEN = new Set(['、', '。', '，', '．', '」', '』', '）', '！', '？', '・']);

const MODE_LABELS: Readonly<Record<DifficultyMode, string>> = {
  normal: '導きの光',
  hard: '聖句のみで挑む · HARD',
  endless: 'エンドレス嵐 · SCORE',
};

const MODE_BADGE_COLORS: Readonly<Record<DifficultyMode, { bg: string; border: string; text: string }>> = {
  normal: { bg: 'rgba(250, 204, 21, 0.18)', border: 'rgba(250, 204, 21, 0.65)', text: '#fef08a' },
  hard: { bg: 'rgba(239, 68, 68, 0.22)', border: 'rgba(248, 113, 113, 0.72)', text: '#fecaca' },
  endless: { bg: 'rgba(56, 189, 248, 0.2)', border: 'rgba(56, 189, 248, 0.7)', text: '#bae6fd' },
};

export function formatRunDuration(elapsedSec: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(elapsedSec) ? elapsedSec : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function getCleanGameUrl(): string {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('blessing');
    url.searchParams.delete('from');
    url.hash = '';
    return url.toString();
  } catch {
    return window.location.href.split('?')[0] ?? '';
  }
}

function loadImageSafe(src: string, timeoutMs = 2500): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let settled = false;

    const finish = (result: HTMLImageElement | null): void => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timerId);
      resolve(result);
    };

    const timerId = window.setTimeout(() => finish(null), timeoutMs);
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number
): void {
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = width / height;
  let drawW = width;
  let drawH = height;
  let offsetX = 0;
  let offsetY = 0;

  if (imgRatio > boxRatio) {
    drawW = height * imgRatio;
    offsetX = (width - drawW) / 2;
  } else {
    drawH = width / imgRatio;
    offsetY = (height - drawH) / 2;
  }

  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
}

function wrapJapaneseLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const chars = Array.from(text);
  const lines: string[] = [];
  let current = '';

  for (const ch of chars) {
    const candidate = current + ch;
    if (current.length > 0 && ctx.measureText(candidate).width > maxWidth) {
      if (LINE_START_FORBIDDEN.has(ch)) {
        lines.push(candidate);
        current = '';
      } else {
        lines.push(current);
        current = ch;
      }
    } else {
      current = candidate;
    }
  }

  if (current.length > 0) {
    lines.push(current);
  }
  return lines;
}

function fitQuoteLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): { fontSize: number; lineHeight: number; lines: string[] } {
  const candidates = [23, 20, 18, 16];

  for (const fontSize of candidates) {
    ctx.font = `500 ${fontSize}px ${FONT_SERIF}`;
    const lines = wrapJapaneseLines(ctx, text, maxWidth);
    if (lines.length <= 4) {
      return { fontSize, lineHeight: Math.round(fontSize * 1.48), lines };
    }
  }

  const fallbackSize = 15;
  ctx.font = `500 ${fallbackSize}px ${FONT_SERIF}`;
  const rawLines = wrapJapaneseLines(ctx, text, maxWidth);
  if (rawLines.length <= 4) {
    return { fontSize: fallbackSize, lineHeight: 22, lines: rawLines };
  }
  const clipped = rawLines.slice(0, 4);
  const last = clipped[3] ?? '';
  clipped[3] = `${last.slice(0, Math.max(0, last.length - 1))}…`;
  return { fontSize: fallbackSize, lineHeight: 22, lines: clipped };
}

function drawCornerAccent(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.save();
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 6);
  ctx.lineTo(cx + 6, cy);
  ctx.lineTo(cx, cy + 6);
  ctx.lineTo(cx - 6, cy);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export async function generateResultCardDataUrl(summary: RunSummary): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return '';
  }

  const baseGrad = ctx.createLinearGradient(0, 0, CARD_WIDTH, CARD_HEIGHT);
  baseGrad.addColorStop(0, '#091124');
  baseGrad.addColorStop(0.55, '#070b16');
  baseGrad.addColorStop(1, '#121022');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  const bgPath = summary.cleared ? './assets/bg-wilderness.webp' : './assets/bg-city.webp';
  const bgImg = await loadImageSafe(bgPath);
  if (bgImg) {
    ctx.save();
    ctx.globalAlpha = 0.36;
    drawCoverImage(ctx, bgImg, CARD_WIDTH, CARD_HEIGHT);
    ctx.restore();
  }

  const overlayGrad = ctx.createLinearGradient(0, 0, 0, CARD_HEIGHT);
  overlayGrad.addColorStop(0, 'rgba(6, 9, 19, 0.72)');
  overlayGrad.addColorStop(0.48, 'rgba(6, 9, 19, 0.62)');
  overlayGrad.addColorStop(1, 'rgba(6, 9, 19, 0.9)');
  ctx.fillStyle = overlayGrad;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  const aura = ctx.createRadialGradient(
    summary.cleared ? 840 : 220,
    110,
    20,
    summary.cleared ? 840 : 220,
    110,
    460
  );
  if (summary.cleared) {
    aura.addColorStop(0, 'rgba(250, 204, 21, 0.22)');
    aura.addColorStop(1, 'rgba(250, 204, 21, 0)');
  } else {
    aura.addColorStop(0, 'rgba(56, 189, 248, 0.18)');
    aura.addColorStop(1, 'rgba(56, 189, 248, 0)');
  }
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  drawRoundedRect(ctx, 20, 20, CARD_WIDTH - 40, CARD_HEIGHT - 40, 20);
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  drawRoundedRect(ctx, 32, 32, CARD_WIDTH - 64, CARD_HEIGHT - 64, 14);
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();

  drawCornerAccent(ctx, 32, 32);
  drawCornerAccent(ctx, CARD_WIDTH - 32, 32);
  drawCornerAccent(ctx, 32, CARD_HEIGHT - 32);
  drawCornerAccent(ctx, CARD_WIDTH - 32, CARD_HEIGHT - 32);

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.font = `700 20px ${FONT_SANS}`;
  ctx.fillStyle = '#fef08a';
  ctx.fillText('REFUGE 〜嵐の夜、エホバの避難所へ〜', 56, 76);

  const statusHeading = summary.cleared
    ? '✦ エホバの避難所へ到達！'
    : summary.mode === 'endless'
      ? '✦ エンドレス嵐 挑戦記録'
      : '✦ 嵐の中で挑んだ記録';
  ctx.font = `800 30px ${FONT_SERIF}`;
  ctx.fillStyle = '#fffbeb';
  ctx.fillText(statusHeading, 56, 118);

  const modeLabel = MODE_LABELS[summary.mode];
  const modeStyle = MODE_BADGE_COLORS[summary.mode];
  ctx.font = `700 16px ${FONT_SANS}`;
  const badgeW = Math.ceil(ctx.measureText(modeLabel).width) + 32;
  const badgeX = CARD_WIDTH - 56 - badgeW;
  drawRoundedRect(ctx, badgeX, 56, badgeW, 36, 18);
  ctx.fillStyle = modeStyle.bg;
  ctx.fill();
  ctx.strokeStyle = modeStyle.border;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = modeStyle.text;
  ctx.textAlign = 'center';
  ctx.fillText(modeLabel, badgeX + badgeW / 2, 80);

  const dividerGrad = ctx.createLinearGradient(56, 0, CARD_WIDTH - 56, 0);
  dividerGrad.addColorStop(0, 'rgba(250, 204, 21, 0.65)');
  dividerGrad.addColorStop(0.5, 'rgba(250, 204, 21, 0.28)');
  dividerGrad.addColorStop(1, 'rgba(250, 204, 21, 0.05)');
  ctx.strokeStyle = dividerGrad;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(56, 138);
  ctx.lineTo(CARD_WIDTH - 56, 138);
  ctx.stroke();

  const sealCx = 148;
  const sealCy = 236;
  ctx.save();
  const sealGlow = ctx.createRadialGradient(sealCx, sealCy, 16, sealCx, sealCy, 86);
  sealGlow.addColorStop(0, 'rgba(250, 204, 21, 0.34)');
  sealGlow.addColorStop(1, 'rgba(250, 204, 21, 0)');
  ctx.fillStyle = sealGlow;
  ctx.beginPath();
  ctx.arc(sealCx, sealCy, 86, 0, Math.PI * 2);
  ctx.fill();

  const sealFill = ctx.createRadialGradient(sealCx, sealCy - 18, 10, sealCx, sealCy, 72);
  sealFill.addColorStop(0, 'rgba(113, 63, 18, 0.92)');
  sealFill.addColorStop(1, 'rgba(15, 23, 42, 0.96)');
  ctx.fillStyle = sealFill;
  ctx.beginPath();
  ctx.arc(sealCx, sealCy, 72, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(254, 240, 138, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(sealCx, sealCy, 63, 0, Math.PI * 2);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.font = `800 13px ${FONT_SANS}`;
  ctx.fillStyle = '#fef08a';
  ctx.fillText('RANK', sealCx, sealCy - 32);

  ctx.shadowColor = 'rgba(250, 204, 21, 0.65)';
  ctx.shadowBlur = 16;
  ctx.font = `900 72px ${FONT_SANS}`;
  ctx.fillStyle = '#fffbeb';
  ctx.fillText(summary.rank, sealCx, sealCy + 34);
  ctx.restore();

  const metrics: Array<{ label: string; value: string }> = [
    { label: 'スコア', value: summary.score.toLocaleString('ja-JP') },
    { label: 'クリアタイム', value: formatRunDuration(summary.elapsedSec) },
    { label: '退けた闇', value: `${summary.demonsPurified}体` },
    { label: 'ジャスト回避', value: `${summary.perfectDodges}回` },
    { label: '最大連鎖', value: `${summary.maxCombo} CHAIN` },
    { label: '聖句正解率', value: `${Math.round(summary.accuracyPct)}%` },
  ];

  const gridStartX = 254;
  const gridStartY = 158;
  const cellW = 248;
  const cellH = 72;
  const cellGap = 13;

  metrics.forEach((metric, index) => {
    const col = index % 3;
    const row = Math.floor(index / 3);
    const x = gridStartX + col * (cellW + cellGap);
    const y = gridStartY + row * (cellH + cellGap);

    drawRoundedRect(ctx, x, y, cellW, cellH, 12);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.font = `600 13px ${FONT_SANS}`;
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(metric.label, x + 16, y + 25);

    ctx.font = `800 24px ${FONT_SANS}`;
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(metric.value, x + 16, y + 56);
  });

  const boxX = 56;
  const boxY = 342;
  const boxW = CARD_WIDTH - 112;
  const boxH = 216;

  drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 14);
  const quoteBg = ctx.createLinearGradient(boxX, boxY, boxX + boxW, boxY + boxH);
  quoteBg.addColorStop(0, 'rgba(48, 36, 14, 0.82)');
  quoteBg.addColorStop(1, 'rgba(15, 23, 42, 0.92)');
  ctx.fillStyle = quoteBg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = `800 15px ${FONT_SANS}`;
  ctx.fillStyle = '#facc15';
  ctx.fillText('✦ 今回あなたを支えた聖句', boxX + 28, boxY + 34);

  const wrapped = fitQuoteLines(ctx, `「${summary.bestScripture.text}」`, boxW - 56);
  ctx.font = `500 ${wrapped.fontSize}px ${FONT_SERIF}`;
  ctx.fillStyle = '#fffbeb';
  const totalQuoteHeight = wrapped.lines.length * wrapped.lineHeight;
  const quoteAreaTop = boxY + 54;
  const quoteAreaHeight = 118;
  const startY =
    quoteAreaTop + Math.max(0, (quoteAreaHeight - totalQuoteHeight) / 2) + wrapped.fontSize;

  wrapped.lines.forEach((line, idx) => {
    ctx.fillText(line, boxX + 28, startY + idx * wrapped.lineHeight);
  });

  ctx.textAlign = 'right';
  ctx.font = `700 17px ${FONT_SANS}`;
  ctx.fillStyle = '#fef08a';
  ctx.fillText(`— ${summary.bestScripture.reference}（新世界訳聖書）`, boxX + boxW - 28, boxY + boxH - 18);

  ctx.font = `600 12px ${FONT_SANS}`;
  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'left';
  ctx.fillText('ACTION × SCRIPTURE SURVIVAL', 56, 578);
  ctx.textAlign = 'right';
  ctx.fillText('聖句引用：新世界訳聖書（JW.org）', CARD_WIDTH - 56, 578);

  return canvas.toDataURL('image/png');
}

export function buildLineResultShareText(summary: RunSummary, gameUrl: string): string {
  const modeName = MODE_LABELS[summary.mode];
  const header = summary.cleared
    ? `【REFUGE】エホバの避難所へ到達！（${modeName}）`
    : summary.mode === 'endless'
      ? `【REFUGE】エンドレス嵐に挑戦しました！`
      : `【REFUGE】嵐の夜に挑みました！（${modeName}）`;

  const lines = [
    header,
    `🏆 ランク ${summary.rank}｜スコア ${summary.score.toLocaleString('ja-JP')}`,
    `⏱ タイム ${formatRunDuration(summary.elapsedSec)}｜退けた闇 ${summary.demonsPurified}体｜ジャスト回避 ${summary.perfectDodges}回`,
    '',
    `✨ 今回支えてくれた聖句`,
    `「${summary.bestScripture.cardExcerpt}」`,
    `— ${summary.bestScripture.reference}（新世界訳聖書）`,
    '',
    'スマホ・PCですぐ遊べるよ👇',
    gameUrl,
  ];

  return lines.join('\n');
}

export function openLineShare(text: string): void {
  const shareUrl = `https://line.me/R/share?text=${encodeURIComponent(text)}`;
  const popup = window.open(shareUrl, '_blank', 'noopener,noreferrer');
  if (!popup) {
    window.location.href = shareUrl;
  }
}

async function dataUrlToPngFile(dataUrl: string, filename: string): Promise<File | null> {
  try {
    const response = await fetch(dataUrl);
    const blob = await response.blob();
    return new File([blob], filename, { type: 'image/png' });
  } catch {
    return null;
  }
}

export async function shareResultViaLineOrNative(
  summary: RunSummary,
  cardDataUrl: string | null,
  preferNative = false
): Promise<'shared' | 'line' | 'copied'> {
  const gameUrl = getCleanGameUrl();
  const shareText = buildLineResultShareText(summary, gameUrl);

  if (preferNative && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const shareData: ShareData = {
        title: 'REFUGE 〜嵐の夜、エホバの避難所へ〜',
        text: shareText,
      };
      if (cardDataUrl && typeof navigator.canShare === 'function') {
        const file = await dataUrlToPngFile(cardDataUrl, 'refuge-record.png');
        if (file && navigator.canShare({ files: [file] })) {
          shareData.files = [file];
        }
      }
      await navigator.share(shareData);
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'shared';
      }
    }
  }

  try {
    openLineShare(shareText);
    return 'line';
  } catch {
    await copyToClipboard(shareText);
    return 'copied';
  }
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return null;
  const header = dataUrl.slice(0, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  const mimeMatch = /^data:([^;]+);base64$/i.exec(header);
  if (!mimeMatch?.[1]) return null;
  try {
    const binary = window.atob(payload);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeMatch[1] });
  } catch {
    return null;
  }
}

export function downloadCardImage(dataUrl: string, filename = 'refuge-record.png'): void {
  if (!dataUrl) return;

  const blob = dataUrlToBlob(dataUrl);
  const href = blob && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(blob) : dataUrl;

  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = filename;
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  if (href !== dataUrl) {
    window.setTimeout(() => URL.revokeObjectURL(href), 60_000);
  }
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      void 0;
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}
