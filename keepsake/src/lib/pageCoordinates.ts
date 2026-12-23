type Point = {x: number; y: number};
/** Inverse perspective mapping: screen quadrilateral -> page percentages. */
export function pointInQuad(point: Point, corners: [Point, Point, Point, Point]): Point | null {
  const [p0, p1, p2, p3] = corners;
  const dx1 = p1.x - p2.x,
    dx2 = p3.x - p2.x,
    dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y,
    dy2 = p3.y - p2.y,
    dy3 = p0.y - p1.y + p2.y - p3.y;
  const denominator = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(denominator) < 1e-8) return null;
  const g = (dx3 * dy2 - dx2 * dy3) / denominator,
    h = (dx1 * dy3 - dx3 * dy1) / denominator;
  const a = p1.x - p0.x + g * p1.x,
    b = p3.x - p0.x + h * p3.x;
  const d = p1.y - p0.y + g * p1.y,
    e = p3.y - p0.y + h * p3.y;
  const A = a - point.x * g,
    B = b - point.x * h,
    D = d - point.y * g,
    E = e - point.y * h;
  const determinant = A * E - B * D;
  if (Math.abs(determinant) < 1e-8) return null;
  const x = point.x - p0.x,
    y = point.y - p0.y;
  return {x: ((x * E - B * y) / determinant) * 100, y: ((A * y - x * D) / determinant) * 100};
}
/**
 * Measures the page once and returns its screen -> page percentage mapping. A gesture keeps one mapping from press to
 * release (the page does not move meanwhile): measuring on every pointer event made the browser lay the page out
 * again each time, which is what made fast drags fall behind.
 */
export function pageMapper(node: HTMLElement): (x: number, y: number) => Point {
  const page = (node.closest('.ks-page') ?? node) as HTMLElement;
  const probes = Array.from(page.querySelectorAll<HTMLElement>(':scope > [data-page-corner]'));
  if (probes.length === 4) {
    const corners = probes.map(probe => {
      const r = probe.getBoundingClientRect();
      return {x: r.x, y: r.y};
    }) as [Point, Point, Point, Point];
    if (pointInQuad(corners[0], corners)) return (x, y) => pointInQuad({x, y}, corners) ?? {x: 50, y: 50};
  }
  const r = page.getBoundingClientRect();
  return (x, y) => ({x: ((x - r.left) / r.width) * 100, y: ((y - r.top) / r.height) * 100});
}
/** Like pageMapper, in the page's own layout pixels. */
export function pagePixelMapper(node: HTMLElement): (x: number, y: number) => Point {
  const page = (node.closest('.ks-page') ?? node) as HTMLElement;
  const map = pageMapper(page),
    width = page.offsetWidth,
    height = page.offsetHeight;
  return (x, y) => {
    const p = map(x, y);
    return {x: (p.x / 100) * width, y: (p.y / 100) * height};
  };
}

/** Owner decision: arrow keys nudge a selected piece 1% of the page, 5% with Shift. */
const NUDGE_STEP = 1;
const NUDGE_STEP_LARGE = 5;
/** Arrow key -> nudge in page percent, or null for any other key. */
export function nudgeDelta(key: string, large: boolean): Point | null {
  const step = large ? NUDGE_STEP_LARGE : NUDGE_STEP;
  if (key === 'ArrowLeft') return {x: -step, y: 0};
  if (key === 'ArrowRight') return {x: step, y: 0};
  if (key === 'ArrowUp') return {x: 0, y: -step};
  if (key === 'ArrowDown') return {x: 0, y: step};
  return null;
}
/** Move a piece's centre, kept inside the same 2-98% bounds dragging uses. */
export function nudgedPosition(at: Point, delta: Point): Point {
  const keep = (v: number) => Math.min(98, Math.max(2, v));
  return {x: keep(at.x + delta.x), y: keep(at.y + delta.y)};
}
