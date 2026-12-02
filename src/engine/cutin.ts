import type { CutInEvent, Scripture } from '../core/types';

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

const DEFAULT_RGB: RgbColor = { r: 246, g: 200, b: 95 };
const FONT_FAMILY = '"Hiragino Kaku Gothic ProN", "Yu Gothic", "Noto Sans JP", sans-serif';
const DISPLAY_FONT_FAMILY = '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';
const NO_START_CHARS = new Set(['、', '。', '，', '．', '！', '？', '」', '』', '）', '・', 'ー']);

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function easeOutExpo(t: number): number {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

function easeInCubic(t: number): number {
  return t * t * t;
}

function parseColor(color: string): RgbColor {
  const trimmed = color.trim();
  if (trimmed.startsWith('#')) {
    const hex = trimmed.slice(1);
    if (hex.length === 3) {
      const r = parseInt(hex.charAt(0) + hex.charAt(0), 16);
      const g = parseInt(hex.charAt(1) + hex.charAt(1), 16);
      const b = parseInt(hex.charAt(2) + hex.charAt(2), 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        return { r, g, b };
      }
    } else if (hex.length >= 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        return { r, g, b };
      }
    }
  }
  const rgbMatch = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(trimmed);
  if (rgbMatch) {
    const r = Number(rgbMatch[1]);
    const g = Number(rgbMatch[2]);
    const b = Number(rgbMatch[3]);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return { r: clamp(r, 0, 255), g: clamp(g, 0, 255), b: clamp(b, 0, 255) };
    }
  }
  return DEFAULT_RGB;
}

function rgba(rgb: RgbColor, alpha: number): string {
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${clamp(alpha, 0, 1)})`;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (ctx.measureText(clean).width <= maxWidth) return [clean];

  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean.charAt(i);
    const candidate = current + ch;
    if (ctx.measureText(candidate).width <= maxWidth || current.length === 0) {
      current = candidate;
      continue;
    }

    if (lines.length + 1 >= maxLines) {
      let truncated = current;
      while (truncated.length > 1 && ctx.measureText(`${truncated}…`).width > maxWidth) {
        truncated = truncated.slice(0, -1);
      }
      lines.push(`${truncated}…`);
      return lines;
    }

    if (NO_START_CHARS.has(ch) && current.length > 1) {
      const carry = current.slice(-1);
      lines.push(current.slice(0, -1));
      current = carry + ch;
    } else {
      lines.push(current);
      current = ch === ' ' ? '' : ch;
    }
  }

  if (current) {
    lines.push(current);
  }
  return lines;
}

export class CutInController {
  private active: CutInEvent | null = null;
  private activeCritical = false;

  triggerScriptureBreak(scripture: Scripture, color: string, isCritical: boolean): void {
    this.activeCritical = isCritical;
    this.active = {
      kind: 'scripture_break',
      title: scripture.keyword || scripture.shortTitle,
      subtitle: isCritical
        ? `${scripture.reference}  CRITICAL BREAK`
        : `${scripture.reference}  ${scripture.shortTitle}`,
      quote: scripture.cardExcerpt || scripture.text,
      color,
      duration: isCritical ? 1.15 : 0.92,
      elapsed: 0,
    };
  }

  triggerRefugeBurst(scripture: Scripture): void {
    this.activeCritical = true;
    this.active = {
      kind: 'refuge_burst',
      title: scripture.shortTitle || 'エホバの避難所',
      subtitle: `${scripture.reference}  REFUGE BURST`,
      quote: scripture.cardExcerpt || scripture.text,
      color: '#F6C85F',
      duration: 1.5,
      elapsed: 0,
    };
  }

  triggerDemonAssault(title: string, subtitle: string, color: string, spritePath: string): void {
    this.activeCritical = false;
    this.active = {
      kind: 'demon_assault',
      title,
      subtitle,
      color,
      spritePath,
      duration: 1.35,
      elapsed: 0,
    };
  }

  triggerBlessingArrive(senderName: string, scripture: Scripture): void {
    this.activeCritical = false;
    const sender = senderName.trim() || '仲間';
    this.active = {
      kind: 'blessing_arrive',
      title: `${sender}からの励まし`,
      subtitle: `${scripture.reference}  ${scripture.shortTitle}`,
      quote: scripture.cardExcerpt || scripture.text,
      color: '#F4D27A',
      duration: 1.35,
      elapsed: 0,
    };
  }

  update(realDt: number): void {
    if (!this.active || realDt <= 0) return;
    this.active.elapsed += realDt;
    if (this.active.elapsed >= this.active.duration) {
      this.active = null;
      this.activeCritical = false;
    }
  }

  getActive(): CutInEvent | null {
    return this.active;
  }

  clear(): void {
    this.active = null;
    this.activeCritical = false;
  }

  render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    sprites: Map<string, HTMLImageElement>,
  ): void {
    const evt = this.active;
    if (!evt || width <= 0 || height <= 0) return;

    const progress = clamp(evt.elapsed / evt.duration, 0, 1);
    const enterEnd = 0.16;
    const exitStart = 0.78;

    let alpha = 1;
    let slideNorm = 0;
    let barFactor = 1;

    if (progress < enterEnd) {
      const p = easeOutExpo(progress / enterEnd);
      alpha = p;
      slideNorm = -(1 - p);
      barFactor = p;
    } else if (progress > exitStart) {
      const p = easeInCubic((progress - exitStart) / (1 - exitStart));
      alpha = 1 - p;
      slideNorm = p;
      barFactor = 1 - p;
    } else {
      const holdP = (progress - enterEnd) / (exitStart - enterEnd);
      slideNorm = (holdP - 0.5) * 0.03;
    }

    const accent = parseColor(evt.color);
    const isPortraitScreen = height > width * 1.05;
    const isCompact = width < 520;
    const centerY = isPortraitScreen ? height * 0.39 : height * 0.45;
    const bandHeight = isCompact
      ? clamp(height * 0.21, 138, 178)
      : clamp(height * 0.27, 168, 224);
    const skewRad = -0.095;
    const barHeight = clamp(height * 0.072, 26, 62) * barFactor;

    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);

    ctx.fillStyle = `rgba(4, 7, 18, ${0.42 * barFactor})`;
    ctx.fillRect(0, 0, width, height);

    this.drawCinemaBars(ctx, width, height, barHeight, accent);

    const bandSlidePx = slideNorm * width * 0.28;
    const bandWidth = width * 1.32;

    ctx.save();
    ctx.translate(width * 0.5 + bandSlidePx, centerY);
    ctx.rotate(skewRad);

    const bandGrad = ctx.createLinearGradient(-bandWidth * 0.5, 0, bandWidth * 0.5, 0);
    bandGrad.addColorStop(0, 'rgba(6, 9, 22, 0.94)');
    bandGrad.addColorStop(0.28, rgba(accent, 0.26));
    bandGrad.addColorStop(0.5, 'rgba(11, 15, 32, 0.95)');
    bandGrad.addColorStop(0.75, rgba(accent, 0.3));
    bandGrad.addColorStop(1, 'rgba(6, 9, 22, 0.94)');

    ctx.fillStyle = bandGrad;
    ctx.fillRect(-bandWidth * 0.5, -bandHeight * 0.5, bandWidth, bandHeight);

    ctx.save();
    ctx.beginPath();
    ctx.rect(-bandWidth * 0.5, -bandHeight * 0.5, bandWidth, bandHeight);
    ctx.clip();

    this.drawSpeedRays(ctx, bandWidth, bandHeight, evt.elapsed, accent, this.activeCritical);

    if (evt.kind === 'refuge_burst' || this.activeCritical) {
      const auraGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, bandWidth * 0.36);
      auraGrad.addColorStop(0, rgba(accent, 0.34));
      auraGrad.addColorStop(0.55, rgba(accent, 0.1));
      auraGrad.addColorStop(1, rgba(accent, 0));
      ctx.fillStyle = auraGrad;
      ctx.fillRect(-bandWidth * 0.5, -bandHeight * 0.5, bandWidth, bandHeight);
    }

    if (progress < 0.15) {
      const flashAlpha = (1 - progress / 0.15) * (this.activeCritical ? 0.8 : 0.55);
      const sweepX = -bandWidth * 0.4 + (progress / 0.15) * bandWidth * 0.85;
      const flashGrad = ctx.createLinearGradient(sweepX - 110, 0, sweepX + 110, 0);
      flashGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      flashGrad.addColorStop(0.5, `rgba(255, 255, 255, ${flashAlpha})`);
      flashGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = flashGrad;
      ctx.fillRect(sweepX - 110, -bandHeight * 0.5, 220, bandHeight);
    }

    ctx.restore();

    this.drawBandBorders(ctx, bandWidth, bandHeight, accent, this.activeCritical);
    ctx.restore();

    this.drawEmblemAndTypography(
      ctx,
      evt,
      width,
      height,
      centerY,
      bandHeight,
      slideNorm,
      accent,
      isCompact,
      sprites,
    );

    this.drawOuterSparks(ctx, width, centerY, bandHeight, evt.elapsed, accent, this.activeCritical);

    ctx.restore();
  }

  private drawCinemaBars(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    barHeight: number,
    accent: RgbColor,
  ): void {
    if (barHeight <= 0.5) return;
    ctx.fillStyle = '#04060D';
    ctx.fillRect(0, 0, width, barHeight);
    ctx.fillRect(0, height - barHeight, width, barHeight);

    ctx.fillStyle = rgba(accent, 0.72);
    ctx.fillRect(0, barHeight - 1.5, width, 1.5);
    ctx.fillRect(0, height - barHeight, width, 1.5);
  }

  private drawSpeedRays(
    ctx: CanvasRenderingContext2D,
    bandWidth: number,
    bandHeight: number,
    elapsed: number,
    accent: RgbColor,
    intense: boolean,
  ): void {
    const rayCount = intense ? 24 : 16;
    const speed = intense ? 1150 : 820;

    for (let i = 0; i < rayCount; i += 1) {
      const seed = (i * 0.61803398875) % 1;
      const y = (seed - 0.5) * bandHeight * 0.94;
      const rayLen = 110 + ((i * 53) % 190);
      const thickness = i % 4 === 0 ? 3.2 : 1.4;
      const travel = (elapsed * speed * (0.75 + seed * 0.7) + i * 173) % (bandWidth + rayLen);
      const x = -bandWidth * 0.5 + travel - rayLen;
      const isWhite = i % 5 === 0;

      const grad = ctx.createLinearGradient(x, y, x + rayLen, y);
      grad.addColorStop(0, isWhite ? 'rgba(255,255,255,0)' : rgba(accent, 0));
      grad.addColorStop(0.55, isWhite ? 'rgba(255,255,255,0.48)' : rgba(accent, 0.52));
      grad.addColorStop(1, isWhite ? 'rgba(255,255,255,0)' : rgba(accent, 0));

      ctx.fillStyle = grad;
      ctx.fillRect(x, y - thickness * 0.5, rayLen, thickness);
    }
  }

  private drawBandBorders(
    ctx: CanvasRenderingContext2D,
    bandWidth: number,
    bandHeight: number,
    accent: RgbColor,
    intense: boolean,
  ): void {
    const halfW = bandWidth * 0.5;
    const halfH = bandHeight * 0.5;

    ctx.save();
    ctx.shadowColor = rgba(accent, 0.95);
    ctx.shadowBlur = intense ? 20 : 12;
    ctx.strokeStyle = rgba(accent, 0.96);
    ctx.lineWidth = intense ? 3.5 : 2.5;

    ctx.beginPath();
    ctx.moveTo(-halfW, -halfH);
    ctx.lineTo(halfW, -halfH);
    ctx.moveTo(-halfW, halfH);
    ctx.lineTo(halfW, halfH);
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-halfW, -halfH + 6);
    ctx.lineTo(halfW, -halfH + 6);
    ctx.moveTo(-halfW, halfH - 6);
    ctx.lineTo(halfW, halfH - 6);
    ctx.stroke();
    ctx.restore();
  }

  private drawEmblemAndTypography(
    ctx: CanvasRenderingContext2D,
    evt: CutInEvent,
    width: number,
    height: number,
    centerY: number,
    bandHeight: number,
    slideNorm: number,
    accent: RgbColor,
    isCompact: boolean,
    sprites: Map<string, HTMLImageElement>,
  ): void {
    const textSlidePx = slideNorm * width * 0.16;
    const emblemSlidePx = -slideNorm * width * 0.18;
    const sidePad = clamp(width * 0.055, 16, 44);
    const contentWidth = Math.min(width - sidePad * 2, 740);
    const contentLeft = (width - contentWidth) * 0.5;

    const sprite = evt.spritePath ? sprites.get(evt.spritePath) : undefined;
    const hasReadySprite =
      sprite !== undefined && sprite.complete && sprite.naturalWidth > 0 && sprite.naturalHeight > 0;

    const emblemSize = isCompact ? bandHeight * 0.72 : bandHeight * 0.88;
    const placeVisualRight = evt.kind === 'demon_assault' || isCompact;

    const visualCenterX = placeVisualRight
      ? contentLeft + contentWidth - emblemSize * (isCompact ? 0.34 : 0.48) + emblemSlidePx
      : contentLeft + emblemSize * 0.52 + emblemSlidePx;
    const visualCenterY = centerY;

    ctx.save();
    if (isCompact) {
      ctx.globalAlpha *= hasReadySprite ? 0.65 : 0.42;
    }
    if (hasReadySprite && sprite) {
      this.drawDemonPortrait(ctx, sprite, visualCenterX, visualCenterY, emblemSize, accent);
    } else {
      this.drawGoldenCrest(ctx, visualCenterX, visualCenterY, emblemSize * 0.52, evt.elapsed, accent, evt.kind);
    }
    ctx.restore();

    if (isCompact) {
      const fadeGrad = ctx.createLinearGradient(contentLeft, 0, contentLeft + contentWidth, 0);
      fadeGrad.addColorStop(0, 'rgba(6, 9, 22, 0.55)');
      fadeGrad.addColorStop(0.68, 'rgba(6, 9, 22, 0.25)');
      fadeGrad.addColorStop(1, 'rgba(6, 9, 22, 0)');
      ctx.fillStyle = fadeGrad;
      ctx.fillRect(contentLeft - 8, centerY - bandHeight * 0.45, contentWidth + 16, bandHeight * 0.9);
    }

    const reservedVisualW = isCompact ? emblemSize * 0.32 : emblemSize + 24;
    const textLeft = placeVisualRight
      ? contentLeft + textSlidePx
      : contentLeft + reservedVisualW + textSlidePx;
    const maxTextWidth = Math.max(150, contentWidth - reservedVisualW);

    const badgeLabel = this.getBadgeLabel(evt);
    const badgeFontSize = isCompact ? 10 : 12;
    const subFontSize = isCompact ? 12 : 15;
    const quoteFontSize = isCompact ? 12 : 14;

    const baseTitleSize = isCompact
      ? clamp(width * 0.068, 20, 28)
      : clamp(Math.min(width * 0.042, height * 0.095), 24, 42);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    let titleFontSize = baseTitleSize;
    ctx.font = `900 ${titleFontSize}px ${DISPLAY_FONT_FAMILY}`;
    while (titleFontSize > 17 && ctx.measureText(evt.title).width > maxTextWidth * 1.75) {
      titleFontSize -= 2;
      ctx.font = `900 ${titleFontSize}px ${DISPLAY_FONT_FAMILY}`;
    }
    const titleLines = wrapText(ctx, evt.title, maxTextWidth, 2);
    const titleLineH = titleFontSize * 1.18;

    ctx.font = `700 ${subFontSize}px ${FONT_FAMILY}`;
    const subLines = wrapText(ctx, evt.subtitle, maxTextWidth, 1);
    const subLineH = subFontSize * 1.3;

    let quoteLines: string[] = [];
    const quoteLineH = quoteFontSize * 1.32;
    if (evt.quote) {
      ctx.font = `500 ${quoteFontSize}px ${FONT_FAMILY}`;
      quoteLines = wrapText(ctx, evt.quote, maxTextWidth, 2);
    }

    const badgeH = badgeFontSize + 8;
    const gapBadge = 6;
    const gapSub = 4;
    const gapQuote = quoteLines.length > 0 ? 6 : 0;
    const totalTextH =
      badgeH +
      gapBadge +
      titleLines.length * titleLineH +
      gapSub +
      subLines.length * subLineH +
      gapQuote +
      quoteLines.length * quoteLineH;

    let cursorY = centerY - totalTextH * 0.5;

    ctx.font = `800 ${badgeFontSize}px ${FONT_FAMILY}`;
    const badgeTextW = ctx.measureText(badgeLabel).width;
    const badgeW = badgeTextW + 16;
    drawRoundedRectPath(ctx, textLeft, cursorY, badgeW, badgeH, 4);
    ctx.fillStyle = rgba(accent, 0.92);
    ctx.fill();
    ctx.fillStyle = '#090C18';
    ctx.fillText(badgeLabel, textLeft + 8, cursorY + 4);
    cursorY += badgeH + gapBadge;

    ctx.save();
    ctx.font = `900 ${titleFontSize}px ${DISPLAY_FONT_FAMILY}`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = isCompact ? 5 : 6;
    ctx.strokeStyle = 'rgba(4, 6, 14, 0.94)';
    ctx.shadowColor = rgba(accent, 0.85);
    ctx.shadowBlur = this.activeCritical ? 18 : 11;
    ctx.fillStyle = '#FFFFFF';
    for (const line of titleLines) {
      ctx.strokeText(line, textLeft, cursorY);
      ctx.fillText(line, textLeft, cursorY);
      cursorY += titleLineH;
    }
    ctx.restore();

    cursorY += gapSub;

    ctx.save();
    ctx.font = `700 ${subFontSize}px ${FONT_FAMILY}`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(4, 6, 14, 0.9)';
    ctx.fillStyle = `rgb(${Math.min(255, accent.r + 75)}, ${Math.min(255, accent.g + 75)}, ${Math.min(255, accent.b + 75)})`;
    for (const line of subLines) {
      ctx.strokeText(line, textLeft, cursorY);
      ctx.fillText(line, textLeft, cursorY);
      cursorY += subLineH;
    }
    ctx.restore();

    if (quoteLines.length > 0) {
      cursorY += gapQuote;
      ctx.save();
      ctx.font = `500 ${quoteFontSize}px ${FONT_FAMILY}`;
      ctx.lineJoin = 'round';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(4, 6, 14, 0.85)';
      ctx.fillStyle = 'rgba(241, 245, 255, 0.94)';
      for (const line of quoteLines) {
        ctx.strokeText(line, textLeft, cursorY);
        ctx.fillText(line, textLeft, cursorY);
        cursorY += quoteLineH;
      }
      ctx.restore();
    }
  }

  private drawDemonPortrait(
    ctx: CanvasRenderingContext2D,
    sprite: HTMLImageElement,
    cx: number,
    cy: number,
    size: number,
    accent: RgbColor,
  ): void {
    const aspect = sprite.naturalWidth / sprite.naturalHeight;
    const drawH = size * 1.15;
    const drawW = drawH * aspect;

    ctx.save();
    const glow = ctx.createRadialGradient(cx, cy, size * 0.1, cx, cy, size * 0.65);
    glow.addColorStop(0, rgba(accent, 0.62));
    glow.addColorStop(0.6, rgba(accent, 0.18));
    glow.addColorStop(1, rgba(accent, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.65, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowColor = rgba(accent, 0.9);
    ctx.shadowBlur = 18;
    ctx.drawImage(sprite, cx - drawW * 0.5, cy - drawH * 0.5, drawW, drawH);
    ctx.restore();
  }

  private drawGoldenCrest(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    elapsed: number,
    accent: RgbColor,
    kind: CutInEvent['kind'],
  ): void {
    ctx.save();
    ctx.translate(cx, cy);

    const halo = ctx.createRadialGradient(0, 0, radius * 0.1, 0, 0, radius * 1.35);
    halo.addColorStop(0, rgba(accent, 0.55));
    halo.addColorStop(0.55, rgba(accent, 0.18));
    halo.addColorStop(1, rgba(accent, 0));
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.35, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.rotate(elapsed * 0.9);
    ctx.strokeStyle = rgba(accent, 0.85);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.92, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([7, 5]);
    ctx.strokeStyle = 'rgba(255, 250, 230, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.76, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const points = kind === 'refuge_burst' ? 8 : 6;
    ctx.strokeStyle = rgba(accent, 0.92);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < points * 2; i += 1) {
      const r = i % 2 === 0 ? radius * 0.88 : radius * 0.34;
      const angle = (i * Math.PI) / points;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = rgba(accent, 0.22);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    const shieldW = radius * 0.48;
    const shieldH = radius * 0.58;
    ctx.beginPath();
    ctx.moveTo(0, -shieldH * 0.52);
    ctx.lineTo(shieldW * 0.52, -shieldH * 0.28);
    ctx.lineTo(shieldW * 0.44, shieldH * 0.16);
    ctx.quadraticCurveTo(0, shieldH * 0.56, 0, shieldH * 0.56);
    ctx.quadraticCurveTo(0, shieldH * 0.56, -shieldW * 0.44, shieldH * 0.16);
    ctx.lineTo(-shieldW * 0.52, -shieldH * 0.28);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 252, 238, 0.92)';
    ctx.shadowColor = rgba(accent, 0.95);
    ctx.shadowBlur = 14;
    ctx.fill();

    ctx.restore();
  }

  private drawOuterSparks(
    ctx: CanvasRenderingContext2D,
    width: number,
    centerY: number,
    bandHeight: number,
    elapsed: number,
    accent: RgbColor,
    intense: boolean,
  ): void {
    const count = intense ? 18 : 10;
    ctx.save();
    for (let i = 0; i < count; i += 1) {
      const seed = (i * 0.381966) % 1;
      const side = i % 2 === 0 ? -1 : 1;
      const x = ((elapsed * (460 + seed * 320) + i * 137) % (width + 80)) - 40;
      const y = centerY + side * (bandHeight * 0.54 + 8 + ((i * 29) % 34)) - (x - width * 0.5) * 0.095;
      const len = 10 + (i % 4) * 6;
      const sparkAlpha = 0.45 + 0.45 * Math.sin(elapsed * 14 + i);

      ctx.strokeStyle = i % 3 === 0 ? `rgba(255,255,255,${sparkAlpha})` : rgba(accent, sparkAlpha);
      ctx.lineWidth = i % 3 === 0 ? 2 : 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y - len * 0.12);
      ctx.stroke();
    }
    ctx.restore();
  }

  private getBadgeLabel(evt: CutInEvent): string {
    switch (evt.kind) {
      case 'scripture_break':
        return this.activeCritical ? 'CRITICAL SCRIPTURE BREAK' : 'SCRIPTURE BREAK';
      case 'refuge_burst':
        return 'REFUGE BURST';
      case 'demon_assault':
        return 'DEMON ASSAULT';
      case 'blessing_arrive':
        return 'BLESSING RECEIVED';
    }
  }
}
