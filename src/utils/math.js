export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const lerp = (start, end, t) => start + (end - start) * t;

export const damp = (current, target, smoothing, dt) =>
  lerp(current, target, 1 - Math.exp(-smoothing * dt));

export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export const rand = (min, max) => min + Math.random() * (max - min);

export const randInt = (min, max) => Math.floor(rand(min, max + 1));

export const pick = (list) => list[Math.floor(Math.random() * list.length)];

export const distance = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);

/** Whether segment (x1,y1)-(x2,y2) touches circle (cx,cy,r) — swept collision. */
export function segmentIntersectsCircle(x1, y1, x2, y2, cx, cy, r) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const fx = x1 - cx;
  const fy = y1 - cy;
  const a = dx * dx + dy * dy;
  if (a === 0) return fx * fx + fy * fy <= r * r;
  const t = clamp(-(fx * dx + fy * dy) / a, 0, 1);
  const px = x1 + dx * t - cx;
  const py = y1 + dy * t - cy;
  return px * px + py * py <= r * r;
}

/** Whether segment (x1,y1)-(x2,y2) touches an axis-aligned ellipse. */
export function segmentIntersectsEllipse(x1, y1, x2, y2, cx, cy, rx, ry) {
  if (rx <= 0 || ry <= 0) return false;
  return segmentIntersectsCircle(x1 / rx, y1 / ry, x2 / rx, y2 / ry, cx / rx, cy / ry, 1);
}

export const clampAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

export function cubicBezier(p0, p1, p2, p3, t) {
  const mt = 1 - t;
  const a = mt * mt * mt;
  const b = 3 * mt * mt * t;
  const c = 3 * mt * t * t;
  const d = t * t * t;
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  };
}

export function bezierAngle(p0, p1, p2, p3, t) {
  const mt = 1 - t;
  const dx =
    3 * mt * mt * (p1.x - p0.x) + 6 * mt * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x);
  const dy =
    3 * mt * mt * (p1.y - p0.y) + 6 * mt * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y);
  // Enemy art is drawn nose-down: rotation 0 means travelling down (positive Y).
  return Math.atan2(dy, dx) - Math.PI / 2;
}

const numberFormatters = new Map();

export function formatNumber(value, lang = 'en') {
  const locale = lang === 'ru' ? 'ru-RU' : 'en-US';
  if (!numberFormatters.has(locale)) {
    numberFormatters.set(locale, new Intl.NumberFormat(locale));
  }
  return numberFormatters.get(locale).format(Math.max(0, Math.floor(value)));
}

export function padNumber(value, length = 2) {
  return String(value).padStart(length, '0');
}
