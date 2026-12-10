const glowCache = new Map();
const GLOW_SIZE = 128;

function hexToRgb(hex) {
  const normalized = hex.replace('#', '');
  const full = normalized.length === 3 ? normalized.split('').map((c) => c + c).join('') : normalized;
  const value = Number.parseInt(full, 16);
  if (!Number.isFinite(value)) return { r: 120, g: 210, b: 255 };
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

export function withAlpha(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Cached radial glow sprites keep the additive bloom cheap during combat. */
export function getGlowSprite(color) {
  if (glowCache.has(color)) return glowCache.get(color);
  const canvas = document.createElement('canvas');
  canvas.width = GLOW_SIZE;
  canvas.height = GLOW_SIZE;
  const ctx = canvas.getContext('2d');
  const center = GLOW_SIZE / 2;
  const gradient = ctx.createRadialGradient(center, center, 0, center, center, center);
  gradient.addColorStop(0, withAlpha(color, 0.9));
  gradient.addColorStop(0.28, withAlpha(color, 0.45));
  gradient.addColorStop(0.62, withAlpha(color, 0.12));
  gradient.addColorStop(1, withAlpha(color, 0));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, GLOW_SIZE, GLOW_SIZE);
  glowCache.set(color, canvas);
  return canvas;
}

export function drawGlow(ctx, x, y, radius, color, alpha = 1) {
  const sprite = getGlowSprite(color);
  const previousAlpha = ctx.globalAlpha;
  const previousComposite = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalAlpha = previousAlpha;
  ctx.globalCompositeOperation = previousComposite;
}
