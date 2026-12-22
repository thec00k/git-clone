import type {Page, PageElement} from '../types/scrapbook';
import {elementRect, type Rect} from './photoRows.ts';

const overlap = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2)) *
  Math.max(0, Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2));

/** Moves a new element to the spot nearest its usual one that covers the least of what is already on the page. */
export function freeSpot<T extends PageElement>(page: Page, element: T): T {
  const taken = page.elements.map(elementRect);
  if (page.titlePage) taken.push({x: 50, y: 50, w: 86, h: 42});
  const {x, y, w, h} = elementRect(element);
  const cost = (px: number, py: number) =>
    taken.reduce((sum, t) => sum + overlap({x: px, y: py, w, h}, t), 0);
  let best = {x, y, cost: cost(x, y), far: 0};
  for (let py = 5 + h / 2; py <= 95 - h / 2; py += 3)
    for (let px = 5 + w / 2; px <= 95 - w / 2; px += 3) {
      const next = {x: px, y: py, cost: cost(px, py), far: Math.hypot(px - x, py - y)};
      if (next.cost < best.cost || (next.cost === best.cost && next.far < best.far)) best = next;
    }
  return {...element, x: best.x, y: best.y};
}
