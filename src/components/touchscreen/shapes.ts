// Highlight shapes on the display, in display pixels.

/** A rounded rectangle; x and y are its top left corner. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A band along the edge of the display, between two angles (degrees, clockwise from 3 o'clock). */
export interface Arc {
  from: number;
  to: number;
}

export type Shape = Box | Arc;

const CENTRE = 240;
/** Inner and outer radius of an arc: the ring the gauges are drawn on. */
const ARC_INNER = 203;
const ARC_OUTER = 236;
const CORNER = 12;

const onCircle = (angle: number, r: number): [number, number] => {
  const a = (angle * Math.PI) / 180;
  return [CENTRE + r * Math.cos(a), CENTRE + r * Math.sin(a)];
};

/** Whether (x, y) is inside the shape, edge included. */
export function contains(s: Shape, x: number, y: number): boolean {
  if ('w' in s) return x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h;
  const r = Math.hypot(x - CENTRE, y - CENTRE);
  const angle = (Math.atan2(y - CENTRE, x - CENTRE) * 180) / Math.PI;
  const offset = (((angle - s.from) % 360) + 360) % 360;
  return r >= ARC_INNER && r <= ARC_OUTER && offset <= s.to - s.from;
}

export function area(s: Shape): number {
  if ('w' in s) return s.w * s.h;
  return ((s.to - s.from) / 360) * Math.PI * (ARC_OUTER ** 2 - ARC_INNER ** 2);
}

/** Where a number badge goes by default: outside a box's top right corner, or halfway along an arc. */
export function badgeAnchor(s: Shape): [number, number] {
  if ('w' in s) return [s.x + s.w + 4, s.y - 4];
  return onCircle((s.from + s.to) / 2, (ARC_INNER + ARC_OUTER) / 2);
}

/** SVG path of the outline. */
export function outline(s: Shape): string {
  if ('w' in s) {
    const r = Math.min(CORNER, s.w / 2, s.h / 2);
    const corner = (dx: number, dy: number) => `a${r} ${r} 0 0 1 ${dx} ${dy}`;
    return `M${s.x + r} ${s.y}h${s.w - 2 * r}${corner(r, r)}v${s.h - 2 * r}${corner(-r, r)}h${2 * r - s.w}${corner(-r, -r)}v${2 * r - s.h}${corner(r, -r)}z`;
  }
  const large = s.to - s.from > 180 ? 1 : 0;
  const at = (angle: number, r: number) => onCircle(angle, r).map(v => v.toFixed(1)).join(' ');
  const cap = (ARC_OUTER - ARC_INNER) / 2;
  return [
    `M${at(s.from, ARC_OUTER)}`,
    `A${ARC_OUTER} ${ARC_OUTER} 0 ${large} 1 ${at(s.to, ARC_OUTER)}`,
    `A${cap} ${cap} 0 0 1 ${at(s.to, ARC_INNER)}`,
    `A${ARC_INNER} ${ARC_INNER} 0 ${large} 0 ${at(s.from, ARC_INNER)}`,
    `A${cap} ${cap} 0 0 1 ${at(s.from, ARC_OUTER)}z`,
  ].join('');
}
