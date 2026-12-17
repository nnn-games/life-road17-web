// 시작 카드 조작 그림에 쓰는 작은 SVG 기호(글자 없음, 장식). 설명은 옆의 글이 한다.
import { svg } from './dom.ts';

const box = (w = 40, h = 40): SVGSVGElement => {
  const s = svg('svg', { viewBox: `0 0 ${w} ${h}`, width: w, height: h, 'aria-hidden': 'true', focusable: 'false', class: 'mg-icon' });
  return s;
};

export function sackIcon(): SVGSVGElement {
  const s = box();
  s.append(
    svg('path', { d: 'M9 15 Q6 35 20 37 Q34 35 31 15 Z', fill: '#c99a5c', stroke: '#4a3220', 'stroke-width': 2, 'stroke-linejoin': 'round' }),
    svg('ellipse', { cx: 20, cy: 15, rx: 11, ry: 4.5, fill: '#5d3f24', stroke: '#4a3220', 'stroke-width': 2 }),
    svg('path', { d: 'M13 23 L27 23 M12 29 L28 29', stroke: '#8a6236', 'stroke-width': 1.5, 'stroke-linecap': 'round' }),
  );
  return s;
}

export function crateIcon(): SVGSVGElement {
  const s = box();
  s.append(
    svg('rect', { x: 5, y: 15, width: 30, height: 20, rx: 2, fill: '#a9773f', stroke: '#4a3220', 'stroke-width': 2 }),
    svg('path', { d: 'M5 22 H35 M5 28 H35 M13 15 V35 M27 15 V35', stroke: '#6e4a26', 'stroke-width': 1.5 }),
  );
  return s;
}

export function mouseIcon(): SVGSVGElement {
  const s = box(28, 28);
  s.append(
    svg('rect', { x: 7, y: 3, width: 14, height: 22, rx: 7, fill: '#fffaf0', stroke: '#2d2219', 'stroke-width': 2 }),
    svg('path', { d: 'M14 3 V11', stroke: '#2d2219', 'stroke-width': 2 }),
  );
  return s;
}

export function touchIcon(): SVGSVGElement {
  const s = box(28, 28);
  s.append(
    svg('circle', { cx: 14, cy: 14, r: 10, fill: 'none', stroke: '#8a5d12', 'stroke-width': 1.5, 'stroke-dasharray': '3 3' }),
    svg('circle', { cx: 14, cy: 14, r: 5, fill: '#8a5d12' }),
  );
  return s;
}

export function keyboardIcon(): SVGSVGElement {
  const s = box(28, 28);
  s.append(
    svg('rect', { x: 2, y: 7, width: 24, height: 15, rx: 3, fill: '#fffaf0', stroke: '#2d2219', 'stroke-width': 2 }),
    svg('path', { d: 'M6 12 H8 M11 12 H13 M16 12 H18 M21 12 H22 M8 17 H20', stroke: '#2d2219', 'stroke-width': 2, 'stroke-linecap': 'round' }),
  );
  return s;
}

/** 별 모양(다섯 갈래). 크기는 CSS로 정한다. */
export function starShape(className = 'mg-star__shape'): SVGSVGElement {
  const s = svg('svg', { viewBox: '-12 -12 24 24', 'aria-hidden': 'true', focusable: 'false', class: className });
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 11 : 4.6;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(Math.cos(a) * r).toFixed(2)},${(Math.sin(a) * r).toFixed(2)}`);
  }
  s.append(svg('polygon', { points: pts.join(' ') }));
  return s;
}

/** 시작 카드의 별 잇기 그림: 별 셋, 1→2는 이은 선, 2→3은 끌어 잇는 점선과 손가락 */
export function starsHowto(): SVGSVGElement {
  const s = svg('svg', { viewBox: '0 0 220 90', width: 220, height: 90, 'aria-hidden': 'true', focusable: 'false', class: 'mg-howto-stars' });
  const star = (x: number, y: number, lit: boolean) => {
    const pts: string[] = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 11 : 4.6;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push(`${(x + Math.cos(a) * r).toFixed(1)},${(y + Math.sin(a) * r).toFixed(1)}`);
    }
    return svg('polygon', { points: pts.join(' '), fill: lit ? '#f2c14e' : '#e8ecff', stroke: lit ? '#fff2c2' : '#9fb0e8', 'stroke-width': 1.5 });
  };
  s.append(
    svg('rect', { x: 0, y: 0, width: 220, height: 90, rx: 10, fill: '#1c2747' }),
    svg('line', { x1: 40, y1: 30, x2: 105, y2: 60, stroke: '#f2c14e', 'stroke-width': 3, 'stroke-linecap': 'round' }),
    svg('line', { x1: 105, y1: 60, x2: 160, y2: 44, stroke: '#f2c14e', 'stroke-width': 2.5, 'stroke-dasharray': '5 5', 'stroke-linecap': 'round', opacity: 0.85 }),
    star(40, 30, true),
    star(105, 60, true),
    star(180, 34, false),
    svg('circle', { cx: 160, cy: 44, r: 8, fill: '#fffaf0', opacity: 0.9 }),
    svg('circle', { cx: 160, cy: 44, r: 13, fill: 'none', stroke: '#fffaf0', 'stroke-width': 1.5, opacity: 0.6 }),
  );
  ([
    [40, 30, '1'],
    [105, 60, '2'],
    [180, 34, '3'],
  ] as const).forEach(([x, y, n]) => {
    const t = svg('text', { x, y: y + 26, 'text-anchor': 'middle', fill: '#fffaf0', 'font-size': 13, 'font-weight': 700 });
    t.textContent = n;
    s.append(t);
  });
  return s;
}
