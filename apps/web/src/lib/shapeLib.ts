/**
 * The shape library (Insert → Shapes): outlines drawn as SVG paths in a 100 × 100 box, made here from simple
 * geometry so they can be filled, outlined, turned and exported like any shape. More than 400, in groups.
 */

export interface LibShape {
  id: string;
  name: string;
  cat: string;
  d: string;
  /** A line (not filled): lines, arcs, brackets. */
  open?: boolean;
  /** Lines: arrow heads it starts with. */
  head?: 'arrow';
  tail?: 'arrow';
  /** Width ÷ height it looks best at (default 1, a square on screen). */
  ratio?: number;
}

type P = [number, number];
const r1 = (n: number) => Math.round(n * 10) / 10;
const pt = ([x, y]: P) => `${r1(x)} ${r1(y)}`;
const poly = (ps: P[]) => `M${ps.map(pt).join(' L')} Z`;
const line = (ps: P[]) => `M${ps.map(pt).join(' L')}`;
const rad = (deg: number) => (deg * Math.PI) / 180;
const around = (n: number, r: number, rot = -90, cx = 50, cy = 50): P[] =>
  Array.from({ length: n }, (_, i) => [cx + r * Math.cos(rad(rot + (360 / n) * i)), cy + r * Math.sin(rad(rot + (360 / n) * i))] as P);
const starPts = (n: number, inner: number, rot = -90): P[] =>
  Array.from({ length: n * 2 }, (_, i) => {
    const r = i % 2 ? 50 * inner : 50;
    const a = rad(rot + (180 / n) * i);
    return [50 + r * Math.cos(a), 50 + r * Math.sin(a)] as P;
  });
/** Turn points about the middle of the box. */
const turn = (ps: P[], deg: number): P[] => ps.map(([x, y]) => {
  const a = rad(deg), dx = x - 50, dy = y - 50;
  return [50 + dx * Math.cos(a) - dy * Math.sin(a), 50 + dx * Math.sin(a) + dy * Math.cos(a)] as P;
});
/** A polygon with its corners rounded (r: how far along each side the rounding starts, 0–0.5). */
const roundPoly = (ps: P[], r = 0.2) => {
  const n = ps.length;
  const mid = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  let d = '';
  for (let i = 0; i < n; i++) {
    const prev = ps[(i - 1 + n) % n]!, cur = ps[i]!, next = ps[(i + 1) % n]!;
    const a = mid(cur, prev, r), b = mid(cur, next, r);
    d += `${i ? ' L' : 'M'}${pt(a)} Q${pt(cur)} ${pt(b)}`;
  }
  return `${d} Z`;
};
const ellipse = (cx: number, cy: number, rx: number, ry: number) =>
  `M${r1(cx - rx)} ${r1(cy)} A${r1(rx)} ${r1(ry)} 0 1 0 ${r1(cx + rx)} ${r1(cy)} A${r1(rx)} ${r1(ry)} 0 1 0 ${r1(cx - rx)} ${r1(cy)} Z`;
const rect = (x: number, y: number, w: number, h: number) => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
const roundRect = (x: number, y: number, w: number, h: number, r: number) =>
  `M${r1(x + r)} ${r1(y)} H${r1(x + w - r)} Q${r1(x + w)} ${r1(y)} ${r1(x + w)} ${r1(y + r)} V${r1(y + h - r)} Q${r1(x + w)} ${r1(y + h)} ${r1(x + w - r)} ${r1(y + h)} H${r1(x + r)} Q${r1(x)} ${r1(y + h)} ${r1(x)} ${r1(y + h - r)} V${r1(y + r)} Q${r1(x)} ${r1(y)} ${r1(x + r)} ${r1(y)} Z`;
/** Scalloped edge: n bumps round a circle. */
const scallop = (n: number, r = 44, bump = 6) => {
  const ps = around(n, r, -90);
  let d = `M${pt(ps[0]!)}`;
  for (let i = 0; i < n; i++) {
    const a = ps[i]!, b = ps[(i + 1) % n]!;
    const m = rad(-90 + (360 / n) * (i + 0.5));
    const c: P = [50 + (r + bump * 2) * Math.cos(m), 50 + (r + bump * 2) * Math.sin(m)];
    d += ` Q${pt(c)} ${pt(b)}`;
    void a;
  }
  return `${d} Z`;
};

const S: LibShape[] = [];
const add = (cat: string, name: string, d: string, more: Partial<LibShape> = {}) =>
  S.push({ id: `${cat}-${name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'), cat, name, d, ...more });

// ---------- Lines ----------
{
  const c = 'Lines';
  add(c, 'Line', 'M0 50 L100 50', { open: true, ratio: 4 });
  add(c, 'Arrow', 'M0 50 L100 50', { open: true, tail: 'arrow', ratio: 4 });
  add(c, 'Double arrow', 'M0 50 L100 50', { open: true, head: 'arrow', tail: 'arrow', ratio: 4 });
  add(c, 'Diagonal line', 'M0 100 L100 0', { open: true });
  add(c, 'Elbow connector', 'M0 10 H50 V90 H100', { open: true });
  add(c, 'Elbow arrow', 'M0 10 H50 V90 H100', { open: true, tail: 'arrow' });
  add(c, 'Elbow double arrow', 'M0 10 H50 V90 H100', { open: true, head: 'arrow', tail: 'arrow' });
  add(c, 'Curved connector', 'M0 10 C60 10 40 90 100 90', { open: true });
  add(c, 'Curved arrow', 'M0 10 C60 10 40 90 100 90', { open: true, tail: 'arrow' });
  add(c, 'Curved double arrow', 'M0 10 C60 10 40 90 100 90', { open: true, head: 'arrow', tail: 'arrow' });
  add(c, 'Curve', 'M0 90 Q50 -30 100 90', { open: true });
  add(c, 'S-curve', 'M0 50 C25 0 25 0 50 50 S75 100 100 50', { open: true, ratio: 2 });
  add(c, 'Wave line', 'M0 50 Q12.5 20 25 50 T50 50 T75 50 T100 50', { open: true, ratio: 3 });
  add(c, 'Zigzag', line([[0, 70], [12.5, 30], [25, 70], [37.5, 30], [50, 70], [62.5, 30], [75, 70], [87.5, 30], [100, 70]]), { open: true, ratio: 3 });
  add(c, 'Scribble', 'M5 60 C15 20 30 20 30 50 S45 90 55 55 S70 15 80 45 S90 80 95 40', { open: true, ratio: 2 });
  add(c, 'Loop', 'M0 80 C30 80 60 70 60 40 C60 15 30 15 35 40 C40 70 75 80 100 80', { open: true, ratio: 2 });
  add(c, 'Spiral', 'M50 50 C50 45 56 45 56 50 C56 58 44 58 44 50 C44 38 62 38 62 50 C62 66 38 66 38 50 C38 30 70 30 70 50 C70 74 30 74 30 50', { open: true });
}

// ---------- Rectangles ----------
{
  const c = 'Rectangles';
  add(c, 'Rectangle', rect(0, 0, 100, 100), { ratio: 1.6 });
  add(c, 'Rounded rectangle', roundRect(0, 0, 100, 100, 16), { ratio: 1.6 });
  add(c, 'Snip single corner', poly([[0, 0], [82, 0], [100, 18], [100, 100], [0, 100]]), { ratio: 1.6 });
  add(c, 'Snip same side corners', poly([[18, 0], [82, 0], [100, 18], [100, 100], [0, 100], [0, 18]]), { ratio: 1.6 });
  add(c, 'Snip diagonal corners', poly([[0, 0], [82, 0], [100, 18], [100, 100], [18, 100], [0, 82]]), { ratio: 1.6 });
  add(c, 'Snip and round corner', `M14 0 H82 L100 18 V100 H0 V14 Q0 0 14 0 Z`, { ratio: 1.6 });
  add(c, 'Round single corner', `M0 0 H82 Q100 0 100 18 V100 H0 Z`, { ratio: 1.6 });
  add(c, 'Round same side corners', `M18 0 H82 Q100 0 100 18 V100 H0 V18 Q0 0 18 0 Z`, { ratio: 1.6 });
  add(c, 'Round diagonal corners', `M18 0 H100 V82 Q100 100 82 100 H0 V18 Q0 0 18 0 Z`, { ratio: 1.6 });
  add(c, 'Pill', roundRect(0, 20, 100, 60, 30), { ratio: 2.5 });
}

// ---------- Basic shapes ----------
{
  const c = 'Basic Shapes';
  add(c, 'Oval', ellipse(50, 50, 50, 50));
  add(c, 'Triangle', poly([[50, 0], [100, 100], [0, 100]]));
  add(c, 'Right triangle', poly([[0, 0], [100, 100], [0, 100]]));
  add(c, 'Parallelogram', poly([[25, 0], [100, 0], [75, 100], [0, 100]]), { ratio: 1.6 });
  add(c, 'Trapezoid', poly([[22, 0], [78, 0], [100, 100], [0, 100]]), { ratio: 1.4 });
  add(c, 'Diamond', poly([[50, 0], [100, 50], [50, 100], [0, 50]]));
  for (const [n, nm] of [[5, 'Pentagon'], [6, 'Hexagon'], [7, 'Heptagon'], [8, 'Octagon'], [10, 'Decagon'], [12, 'Dodecagon']] as const)
    add(c, nm, poly(around(n, 50, n % 2 ? -90 : -90 + 180 / n)));
  add(c, 'Pie', 'M50 50 L100 50 A50 50 0 1 1 50 0 Z');
  add(c, 'Chord', 'M85.4 85.4 A50 50 0 1 1 85.4 14.6 Z');
  add(c, 'Teardrop', 'M50 0 H100 V50 A50 50 0 1 1 50 0 Z');
  add(c, 'Frame', `${rect(0, 0, 100, 100)} ${rect(12, 12, 76, 76)}`, { ratio: 1.3 });
  add(c, 'Half frame', poly([[0, 0], [100, 0], [80, 18], [18, 18], [18, 80], [0, 100]]));
  add(c, 'L-shape', poly([[0, 0], [40, 0], [40, 60], [100, 60], [100, 100], [0, 100]]));
  add(c, 'Diagonal stripe', poly([[0, 50], [50, 0], [100, 0], [0, 100]]));
  add(c, 'Cross', poly([[33, 0], [67, 0], [67, 33], [100, 33], [100, 67], [67, 67], [67, 100], [33, 100], [33, 67], [0, 67], [0, 33], [33, 33]]));
  add(c, 'Plaque', 'M15 0 H85 A15 15 0 0 0 100 15 V85 A15 15 0 0 0 85 100 H15 A15 15 0 0 0 0 85 V15 A15 15 0 0 0 15 0 Z', { ratio: 1.6 });
  add(c, 'Cylinder', `M0 15 A50 15 0 0 0 100 15 V85 A50 15 0 0 1 0 85 Z ${ellipse(50, 15, 50, 15)}`, { ratio: 0.8 });
  add(c, 'Cube', `${poly([[0, 25], [75, 25], [75, 100], [0, 100]])} ${poly([[0, 25], [25, 0], [100, 0], [75, 25]])} ${poly([[75, 25], [100, 0], [100, 75], [75, 100]])}`);
  add(c, 'Bevel', `${rect(0, 0, 100, 100)} ${rect(14, 14, 72, 72)}`, { ratio: 1.3 });
  add(c, 'Donut', `${ellipse(50, 50, 50, 50)} ${ellipse(50, 50, 28, 28)}`);
  add(c, 'No symbol', `${ellipse(50, 50, 50, 50)} M26 18 L82 74 A34 34 0 0 0 26 18 Z M18 26 A34 34 0 0 0 74 82 Z`);
  add(c, 'Block arc', 'M0 50 A50 50 0 0 1 100 50 H75 A25 25 0 0 0 25 50 Z', { ratio: 2 });
  add(c, 'Folded corner', `${poly([[0, 0], [100, 0], [100, 78], [78, 100], [0, 100]])} M78 100 L82 82 L100 78`, { ratio: 1.3 });
  add(c, 'Smiley face', `${ellipse(50, 50, 50, 50)} ${ellipse(34, 36, 6, 8)} ${ellipse(66, 36, 6, 8)} M25 62 Q50 88 75 62 Q50 78 25 62 Z`);
  add(c, 'Heart', 'M50 92 C20 70 0 52 0 30 C0 12 13 2 27 2 C38 2 46 9 50 18 C54 9 62 2 73 2 C87 2 100 12 100 30 C100 52 80 70 50 92 Z');
  add(c, 'Lightning bolt', poly([[38, 0], [70, 0], [55, 38], [85, 38], [30, 100], [44, 52], [15, 52]]));
  add(c, 'Sun', `${ellipse(50, 50, 22, 22)} ${Array.from({ length: 8 }, (_, i) => poly(turn([[46, 4], [54, 4], [50, 20]], i * 45))).join(' ')}`);
  add(c, 'Moon', 'M70 4 A48 48 0 1 0 70 96 A38 38 0 1 1 70 4 Z', { ratio: 0.8 });
  add(c, 'Cloud', 'M25 85 A20 20 0 0 1 18 47 A22 22 0 0 1 50 25 A24 24 0 0 1 88 40 A20 20 0 0 1 82 85 Z', { ratio: 1.5 });
  add(c, 'Arc', 'M5 70 A45 45 0 0 1 95 70', { open: true, ratio: 2 });
  add(c, 'Double bracket', 'M30 0 Q0 0 0 30 V70 Q0 100 30 100 M70 0 Q100 0 100 30 V70 Q100 100 70 100', { open: true, ratio: 1.6 });
  add(c, 'Double brace', 'M30 0 Q15 0 15 15 V40 Q15 50 0 50 Q15 50 15 60 V85 Q15 100 30 100 M70 0 Q85 0 85 15 V40 Q85 50 100 50 Q85 50 85 60 V85 Q85 100 70 100', { open: true, ratio: 1.6 });
  add(c, 'Left bracket', 'M80 0 Q20 0 20 20 V80 Q20 100 80 100', { open: true, ratio: 0.3 });
  add(c, 'Right bracket', 'M20 0 Q80 0 80 20 V80 Q80 100 20 100', { open: true, ratio: 0.3 });
  add(c, 'Left brace', 'M90 0 Q50 0 50 15 V40 Q50 50 10 50 Q50 50 50 60 V85 Q50 100 90 100', { open: true, ratio: 0.3 });
  add(c, 'Right brace', 'M10 0 Q50 0 50 15 V40 Q50 50 90 50 Q50 50 50 60 V85 Q50 100 10 100', { open: true, ratio: 0.3 });
  add(c, 'Square bracket left', 'M80 0 H25 V100 H80', { open: true, ratio: 0.3 });
  add(c, 'Square bracket right', 'M20 0 H75 V100 H20', { open: true, ratio: 0.3 });
  add(c, 'Ring', `${ellipse(50, 50, 50, 50)} ${ellipse(50, 50, 42, 42)}`);
  add(c, 'Semicircle', 'M0 100 A50 50 0 0 1 100 100 Z', { ratio: 2 });
  add(c, 'Quarter circle', 'M0 0 A100 100 0 0 1 100 100 H0 Z');
  add(c, 'Egg', 'M50 0 C80 0 95 45 95 65 C95 88 75 100 50 100 C25 100 5 88 5 65 C5 45 20 0 50 0 Z', { ratio: 0.8 });
  add(c, 'Drop', 'M50 0 C65 25 85 45 85 65 A35 35 0 0 1 15 65 C15 45 35 25 50 0 Z', { ratio: 0.8 });
  add(c, 'Shield', 'M50 0 L95 15 V45 C95 72 75 90 50 100 C25 90 5 72 5 45 V15 Z', { ratio: 0.85 });
  add(c, 'Tag', poly([[0, 0], [72, 0], [100, 50], [72, 100], [0, 100]]), { ratio: 1.8 });
  add(c, 'Ticket', 'M0 0 H100 V35 A15 15 0 0 0 100 65 V100 H0 V65 A15 15 0 0 0 0 35 Z', { ratio: 2 });
  add(c, 'Badge', 'M0 0 H100 V75 L50 100 L0 75 Z', { ratio: 0.8 });
  add(c, 'Bookmark', 'M10 0 H90 V100 L50 72 L10 100 Z', { ratio: 0.6 });
  add(c, 'Flag', 'M5 0 V100 M5 5 H95 L75 30 L95 55 H5', { ratio: 1.3 });
  add(c, 'Speech label', 'M0 10 Q0 0 10 0 H90 Q100 0 100 10 V60 Q100 70 90 70 H35 L15 95 L20 70 H10 Q0 70 0 60 Z', { ratio: 1.6 });
  add(c, 'Check mark', poly([[0, 55], [14, 41], [36, 63], [86, 13], [100, 27], [36, 91]]));
  add(c, 'X mark', poly([[0, 14], [14, 0], [50, 36], [86, 0], [100, 14], [64, 50], [100, 86], [86, 100], [50, 64], [14, 100], [0, 86], [36, 50]]));
  add(c, 'Gear', `${scallop(10, 40, 4)} ${ellipse(50, 50, 16, 16)}`);
  add(c, 'Hourglass', poly([[0, 0], [100, 0], [55, 50], [100, 100], [0, 100], [45, 50]]), { ratio: 0.7 });
  add(c, 'Bow tie', poly([[0, 0], [50, 40], [100, 0], [100, 100], [50, 60], [0, 100]]), { ratio: 1.6 });
  add(c, 'Infinity', 'M50 50 C35 25 5 25 5 50 C5 75 35 75 50 50 C65 25 95 25 95 50 C95 75 65 75 50 50 Z', { open: true, ratio: 2 });
}

// ---------- Block arrows ----------
const rightArrow: P[] = [[0, 30], [60, 30], [60, 5], [100, 50], [60, 95], [60, 70], [0, 70]];
{
  const c = 'Block Arrows';
  add(c, 'Right arrow', poly(rightArrow), { ratio: 1.6 });
  add(c, 'Left arrow', poly(turn(rightArrow, 180)), { ratio: 1.6 });
  add(c, 'Up arrow', poly(turn(rightArrow, -90)), { ratio: 0.6 });
  add(c, 'Down arrow', poly(turn(rightArrow, 90)), { ratio: 0.6 });
  add(c, 'Left-right arrow', poly([[0, 50], [28, 8], [28, 30], [72, 30], [72, 8], [100, 50], [72, 92], [72, 70], [28, 70], [28, 92]]), { ratio: 2 });
  add(c, 'Up-down arrow', poly(turn([[0, 50], [28, 8], [28, 30], [72, 30], [72, 8], [100, 50], [72, 92], [72, 70], [28, 70], [28, 92]], 90)), { ratio: 0.5 });
  add(c, 'Quad arrow', poly([[60, 40], [80, 40], [80, 28], [100, 50], [80, 72], [80, 60], [60, 60], [60, 80], [72, 80], [50, 100], [28, 80], [40, 80], [40, 60], [20, 60], [20, 72], [0, 50], [20, 28], [20, 40], [40, 40], [40, 20], [28, 20], [50, 0], [72, 20], [60, 20]]));
  add(c, 'Left-right-up arrow', poly([[0, 75], [20, 55], [20, 67], [42, 67], [42, 22], [30, 22], [50, 0], [70, 22], [58, 22], [58, 67], [80, 67], [80, 55], [100, 75], [80, 95], [80, 83], [20, 83], [20, 95]]));
  add(c, 'Bent arrow', 'M0 100 V45 Q0 25 20 25 H65 V5 L100 35 L65 65 V45 H25 Q20 45 20 50 V100 Z');
  add(c, 'U-turn arrow', 'M0 100 V40 A40 40 0 0 1 80 40 V55 H95 L70 85 L45 55 H60 V40 A20 20 0 0 0 20 40 V100 Z');
  add(c, 'Left-up arrow', poly([[0, 75], [25, 50], [25, 65], [65, 65], [65, 25], [50, 25], [75, 0], [100, 25], [85, 25], [85, 85], [25, 85], [25, 100]]));
  add(c, 'Bent-up arrow', poly([[0, 70], [60, 70], [60, 25], [45, 25], [70, 0], [95, 25], [80, 25], [80, 90], [0, 90]]));
  add(c, 'Curved right arrow', 'M0 0 C40 0 70 25 70 60 H90 L60 100 L30 60 H50 C50 35 30 20 0 20 Z', { ratio: 0.8 });
  add(c, 'Curved left arrow', 'M100 0 C60 0 30 25 30 60 H10 L40 100 L70 60 H50 C50 35 70 20 100 20 Z', { ratio: 0.8 });
  add(c, 'Curved up arrow', 'M0 100 C0 60 25 30 60 30 V10 L100 40 L60 70 V50 C35 50 20 70 20 100 Z', { ratio: 1.2 });
  add(c, 'Curved down arrow', 'M0 0 C0 40 25 70 60 70 V90 L100 60 L60 30 V50 C35 50 20 30 20 0 Z', { ratio: 1.2 });
  add(c, 'Striped right arrow', `${rect(0, 30, 6, 40)} ${rect(10, 30, 8, 40)} ${poly([[22, 30], [60, 30], [60, 5], [100, 50], [60, 95], [60, 70], [22, 70]])}`, { ratio: 1.6 });
  add(c, 'Notched right arrow', poly([[0, 30], [60, 30], [60, 5], [100, 50], [60, 95], [60, 70], [0, 70], [15, 50]]), { ratio: 1.6 });
  add(c, 'Pentagon arrow', poly([[0, 0], [70, 0], [100, 50], [70, 100], [0, 100]]), { ratio: 1.8 });
  add(c, 'Chevron', poly([[0, 0], [70, 0], [100, 50], [70, 100], [0, 100], [30, 50]]), { ratio: 1.6 });
  add(c, 'Right arrow callout', poly([[0, 0], [55, 0], [55, 30], [75, 30], [75, 12], [100, 50], [75, 88], [75, 70], [55, 70], [55, 100], [0, 100]]), { ratio: 1.6 });
  add(c, 'Down arrow callout', poly(turn([[0, 0], [55, 0], [55, 30], [75, 30], [75, 12], [100, 50], [75, 88], [75, 70], [55, 70], [55, 100], [0, 100]], 90)));
  add(c, 'Left arrow callout', poly(turn([[0, 0], [55, 0], [55, 30], [75, 30], [75, 12], [100, 50], [75, 88], [75, 70], [55, 70], [55, 100], [0, 100]], 180)), { ratio: 1.6 });
  add(c, 'Up arrow callout', poly(turn([[0, 0], [55, 0], [55, 30], [75, 30], [75, 12], [100, 50], [75, 88], [75, 70], [55, 70], [55, 100], [0, 100]], -90)));
  add(c, 'Left-right arrow callout', poly([[0, 50], [15, 25], [15, 38], [25, 38], [25, 0], [75, 0], [75, 38], [85, 38], [85, 25], [100, 50], [85, 75], [85, 62], [75, 62], [75, 100], [25, 100], [25, 62], [15, 62], [15, 75]]), { ratio: 1.8 });
  add(c, 'Circular arrow', 'M15 60 A38 38 0 1 1 85 60 H100 L78 88 L56 60 H70 A22 22 0 1 0 30 60 Z', { ratio: 1.3 });
  add(c, 'Thick right arrow', poly([[0, 20], [50, 20], [50, 0], [100, 50], [50, 100], [50, 80], [0, 80]]), { ratio: 1.4 });
  add(c, 'Thin right arrow', poly([[0, 42], [80, 42], [80, 25], [100, 50], [80, 75], [80, 58], [0, 58]]), { ratio: 3 });
  add(c, 'Double chevron', `${poly([[0, 0], [35, 0], [65, 50], [35, 100], [0, 100], [30, 50]])} ${poly([[40, 0], [70, 0], [100, 50], [70, 100], [40, 100], [70, 50]])}`, { ratio: 1.4 });
  add(c, 'Arrow pointer', poly([[0, 0], [100, 50], [55, 55], [50, 100]]));
  add(c, 'Swoosh arrow', 'M0 90 C30 40 60 25 80 25 V5 L100 35 L80 65 V45 C60 45 35 55 0 90 Z', { ratio: 1.4 });
}

// ---------- Equation shapes ----------
{
  const c = 'Equation Shapes';
  add(c, 'Plus', poly([[38, 10], [62, 10], [62, 38], [90, 38], [90, 62], [62, 62], [62, 90], [38, 90], [38, 62], [10, 62], [10, 38], [38, 38]]));
  add(c, 'Minus', rect(10, 38, 80, 24), { ratio: 2 });
  add(c, 'Multiply', poly(turn([[38, 10], [62, 10], [62, 38], [90, 38], [90, 62], [62, 62], [62, 90], [38, 90], [38, 62], [10, 62], [10, 38], [38, 38]], 45)));
  add(c, 'Divide', `${rect(10, 42, 80, 16)} ${ellipse(50, 22, 10, 10)} ${ellipse(50, 78, 10, 10)}`);
  add(c, 'Equal', `${rect(10, 25, 80, 18)} ${rect(10, 57, 80, 18)}`, { ratio: 1.6 });
  add(c, 'Not equal', `${rect(10, 25, 80, 18)} ${rect(10, 57, 80, 18)} ${poly([[60, 5], [72, 10], [40, 95], [28, 90]])}`, { ratio: 1.6 });
}

// ---------- Flowchart ----------
{
  const c = 'Flowchart';
  add(c, 'Process', rect(0, 0, 100, 100), { ratio: 1.6 });
  add(c, 'Alternate process', roundRect(0, 0, 100, 100, 18), { ratio: 1.6 });
  add(c, 'Decision', poly([[50, 0], [100, 50], [50, 100], [0, 50]]), { ratio: 1.6 });
  add(c, 'Data', poly([[20, 0], [100, 0], [80, 100], [0, 100]]), { ratio: 1.6 });
  add(c, 'Predefined process', `${rect(0, 0, 100, 100)} M12 0 V100 M88 0 V100`, { ratio: 1.6 });
  add(c, 'Internal storage', `${rect(0, 0, 100, 100)} M15 0 V100 M0 18 H100`, { ratio: 1.3 });
  add(c, 'Document', 'M0 0 H100 V85 C75 70 25 105 0 88 Z', { ratio: 1.6 });
  add(c, 'Multidocument', 'M12 0 H100 V72 C95 70 92 70 88 71 V12 H12 Z M6 6 H94 V78 C90 76 86 76 82 77 V18 H6 Z M0 18 H82 V88 C60 75 20 105 0 90 Z', { ratio: 1.6 });
  add(c, 'Terminator', roundRect(0, 15, 100, 70, 35), { ratio: 2 });
  add(c, 'Preparation', poly([[20, 0], [80, 0], [100, 50], [80, 100], [20, 100], [0, 50]]), { ratio: 1.6 });
  add(c, 'Manual input', poly([[0, 30], [100, 0], [100, 100], [0, 100]]), { ratio: 1.6 });
  add(c, 'Manual operation', poly([[0, 0], [100, 0], [80, 100], [20, 100]]), { ratio: 1.6 });
  add(c, 'Connector', ellipse(50, 50, 50, 50));
  add(c, 'Off-page connector', poly([[0, 0], [100, 0], [100, 70], [50, 100], [0, 70]]));
  add(c, 'Card', poly([[20, 0], [100, 0], [100, 100], [0, 100], [0, 20]]), { ratio: 1.6 });
  add(c, 'Punched tape', 'M0 10 C25 25 25 -5 50 10 C75 25 75 -5 100 10 V90 C75 75 75 105 50 90 C25 75 25 105 0 90 Z', { ratio: 1.6 });
  add(c, 'Summing junction', `${ellipse(50, 50, 50, 50)} M15 15 L85 85 M85 15 L15 85`);
  add(c, 'Or', `${ellipse(50, 50, 50, 50)} M50 0 V100 M0 50 H100`);
  add(c, 'Collate', poly([[0, 0], [100, 0], [0, 100], [100, 100]]), { ratio: 0.8 });
  add(c, 'Sort', `${poly([[50, 0], [100, 50], [50, 100], [0, 50]])} M0 50 H100`, { ratio: 0.8 });
  add(c, 'Extract', poly([[50, 0], [100, 100], [0, 100]]));
  add(c, 'Merge', poly([[0, 0], [100, 0], [50, 100]]));
  add(c, 'Stored data', 'M18 0 H100 C85 15 85 85 100 100 H18 C0 85 0 15 18 0 Z', { ratio: 1.6 });
  add(c, 'Delay', 'M0 0 H55 A45 50 0 0 1 55 100 H0 Z', { ratio: 1.6 });
  add(c, 'Sequential access storage', `${ellipse(50, 50, 50, 50)} M50 100 H100 V85`);
  add(c, 'Magnetic disk', `M0 15 A50 15 0 0 0 100 15 V85 A50 15 0 0 1 0 85 Z ${ellipse(50, 15, 50, 15)}`, { ratio: 1.3 });
  add(c, 'Direct access storage', 'M15 0 H85 A15 50 0 0 1 85 100 H15 A15 50 0 0 1 15 0 Z M85 0 A15 50 0 0 0 85 100', { ratio: 1.6 });
  add(c, 'Display', 'M20 0 H80 A20 50 0 0 1 80 100 H20 L0 50 Z', { ratio: 1.6 });
}

// ---------- Stars and banners ----------
{
  const c = 'Stars and Banners';
  add(c, 'Explosion 1', poly([[50, 0], [58, 30], [85, 10], [72, 38], [100, 42], [75, 58], [95, 85], [65, 72], [60, 100], [45, 75], [20, 95], [28, 65], [0, 62], [22, 45], [5, 18], [35, 28]]));
  add(c, 'Explosion 2', poly([[30, 0], [45, 25], [70, 5], [68, 32], [100, 30], [80, 50], [98, 72], [70, 70], [72, 100], [52, 78], [35, 95], [32, 72], [5, 85], [18, 60], [0, 40], [25, 35], [15, 10], [35, 22]]));
  for (const n of [4, 5, 6, 7, 8, 10, 12, 16, 24, 32]) add(c, `${n}-point star`, poly(starPts(n, n <= 5 ? 0.42 : n <= 8 ? 0.55 : n <= 12 ? 0.7 : 0.82)));
  add(c, 'Ribbon up', poly([[20, 0], [80, 0], [80, 60], [100, 60], [88, 80], [100, 100], [65, 100], [65, 80], [35, 80], [35, 100], [0, 100], [12, 80], [0, 60], [20, 60]]), { ratio: 2 });
  add(c, 'Ribbon down', poly([[0, 0], [35, 0], [35, 20], [65, 20], [65, 0], [100, 0], [88, 20], [100, 40], [80, 40], [80, 100], [20, 100], [20, 40], [0, 40], [12, 20]]), { ratio: 2 });
  add(c, 'Banner', poly([[0, 20], [15, 20], [15, 0], [85, 0], [85, 20], [100, 20], [90, 50], [100, 80], [85, 80], [85, 100], [15, 100], [15, 80], [0, 80], [10, 50]]), { ratio: 2.4 });
  add(c, 'Vertical scroll', 'M20 10 A10 10 0 0 1 30 0 H90 A10 10 0 0 1 90 20 H80 V90 A10 10 0 0 1 70 100 H10 A10 10 0 0 1 10 80 H20 Z M30 0 A10 10 0 0 1 30 20 H20', { ratio: 0.7 });
  add(c, 'Horizontal scroll', 'M10 20 A10 10 0 0 1 0 10 V90 A10 10 0 0 0 20 90 V80 H90 A10 10 0 0 0 100 70 V10 A10 10 0 0 0 80 10 V20 Z M0 10 A10 10 0 0 1 20 10 V20', { ratio: 1.6 });
  add(c, 'Wave', 'M0 15 C25 -5 50 35 100 15 V85 C75 105 50 65 0 85 Z', { ratio: 1.8 });
  add(c, 'Double wave', 'M0 15 C17 -5 33 35 50 15 C67 -5 83 35 100 15 V85 C83 105 67 65 50 85 C33 105 17 65 0 85 Z', { ratio: 1.8 });
  add(c, 'Seal', scallop(16, 40, 4));
  add(c, 'Award ribbon', `${scallop(12, 30, 4).replace(/(\d+(\.\d+)?) (\d+(\.\d+)?)/g, (_m, x, _a, y) => `${r1(Number(x))} ${r1(Number(y) * 0.8 - 5)}`)} ${poly([[30, 55], [22, 100], [36, 90], [45, 100], [48, 62]])} ${poly([[70, 55], [78, 100], [64, 90], [55, 100], [52, 62]])}`, { ratio: 0.8 });
}

// ---------- Callouts ----------
{
  const c = 'Callouts';
  add(c, 'Rectangle callout', poly([[0, 0], [100, 0], [100, 70], [45, 70], [25, 100], [28, 70], [0, 70]]), { ratio: 1.6 });
  add(c, 'Rounded callout', 'M10 0 H90 Q100 0 100 10 V60 Q100 70 90 70 H45 L25 100 L28 70 H10 Q0 70 0 60 V10 Q0 0 10 0 Z', { ratio: 1.6 });
  add(c, 'Oval callout', 'M28 66 A50 35 0 1 1 42 70 L20 100 Z', { ratio: 1.6 });
  add(c, 'Cloud callout', `M25 70 A18 18 0 0 1 15 38 A20 20 0 0 1 45 18 A22 22 0 0 1 82 28 A18 18 0 0 1 85 70 Z ${ellipse(22, 82, 6, 5)} ${ellipse(12, 94, 4, 3.5)}`, { ratio: 1.6 });
  add(c, 'Line callout', `${rect(30, 0, 70, 60)} M30 60 L0 100`, { ratio: 1.6 });
  add(c, 'Line callout with bar', `${rect(30, 0, 70, 60)} M25 0 V60 M25 30 L0 100`, { ratio: 1.6 });
  add(c, 'Bent line callout', `${rect(40, 0, 60, 60)} M40 30 H20 L0 100`, { ratio: 1.6 });
  add(c, 'Thought bubble', `${ellipse(55, 40, 45, 35)} ${ellipse(22, 82, 7, 6)} ${ellipse(10, 95, 4, 4)}`, { ratio: 1.6 });
  add(c, 'Shout callout', `${poly(starPts(14, 0.78))}`);
  add(c, 'Double line callout', `${rect(35, 0, 65, 60)} M35 50 L10 90 M35 58 L18 100`, { ratio: 1.6 });
}

// ---------- Faith (simple shapes for sermons: crosses, dove, fish…) ----------
{
  const c = 'Faith';
  add(c, 'Latin cross', poly([[42, 0], [58, 0], [58, 25], [82, 25], [82, 41], [58, 41], [58, 100], [42, 100], [42, 41], [18, 41], [18, 25], [42, 25]]), { ratio: 0.7 });
  add(c, 'Greek cross', poly([[38, 0], [62, 0], [62, 38], [100, 38], [100, 62], [62, 62], [62, 100], [38, 100], [38, 62], [0, 62], [0, 38], [38, 38]]));
  add(c, 'Tau cross', poly([[0, 0], [100, 0], [100, 18], [59, 18], [59, 100], [41, 100], [41, 18], [0, 18]]), { ratio: 0.8 });
  add(c, 'Celtic cross', `${poly([[44, 0], [56, 0], [56, 22], [80, 22], [80, 34], [56, 34], [56, 100], [44, 100], [44, 34], [20, 34], [20, 22], [44, 22]])} M50 10 A18 18 0 1 1 49.9 10 Z M50 16 A12 12 0 1 0 50.1 16 Z`, { ratio: 0.7 });
  add(c, 'Maltese cross', poly([[50, 42], [30, 0], [50, 12], [70, 0], [58, 42], [100, 30], [88, 50], [100, 70], [58, 58], [70, 100], [50, 88], [30, 100], [42, 58], [0, 70], [12, 50], [0, 30], [42, 42]].map(([x, y]) => [x, y] as P)));
  add(c, 'Budded cross', `${poly([[44, 14], [56, 14], [56, 32], [72, 32], [72, 44], [56, 44], [56, 100], [44, 100], [44, 44], [28, 44], [28, 32], [44, 32]])} ${ellipse(50, 9, 9, 9)} ${ellipse(22, 38, 9, 9)} ${ellipse(78, 38, 9, 9)}`, { ratio: 0.7 });
  add(c, 'Cross in circle', `${ellipse(50, 50, 50, 50)} ${poly([[44, 15], [56, 15], [56, 35], [74, 35], [74, 47], [56, 47], [56, 85], [44, 85], [44, 47], [26, 47], [26, 35], [44, 35]])}`);
  add(c, 'Three crosses', `${poly([[46, 0], [54, 0], [54, 14], [66, 14], [66, 22], [54, 22], [54, 80], [46, 80], [46, 22], [34, 22], [34, 14], [46, 14]])} ${poly([[13, 25], [19, 25], [19, 35], [28, 35], [28, 41], [19, 41], [19, 85], [13, 85], [13, 41], [4, 41], [4, 35], [13, 35]])} ${poly([[81, 25], [87, 25], [87, 35], [96, 35], [96, 41], [87, 41], [87, 85], [81, 85], [81, 41], [72, 41], [72, 35], [81, 35]])} M0 100 Q50 70 100 100 Z`, { ratio: 1.4 });
  add(c, 'Cross on hill', `M0 100 Q50 45 100 100 Z ${poly([[45, 0], [55, 0], [55, 18], [70, 18], [70, 28], [55, 28], [55, 72], [45, 72], [45, 28], [30, 28], [30, 18], [45, 18]])}`, { ratio: 1.3 });
  add(c, 'Fish (ichthys)', 'M100 50 C80 15 40 10 5 75 M100 50 C80 85 40 90 5 25', { open: true, ratio: 1.8 });
  add(c, 'Fish', 'M0 50 C20 20 60 10 80 40 L100 25 L95 50 L100 75 L80 60 C60 90 20 80 0 50 Z', { ratio: 1.8 });
  add(c, 'Dove', 'M5 55 C20 50 30 45 38 38 L48 5 C58 20 58 35 52 48 C62 42 75 40 88 45 L100 40 L92 52 C85 65 70 75 52 78 L38 95 L38 78 C25 78 12 70 5 55 Z', { ratio: 1.2 });
  add(c, 'Crown', poly([[0, 25], [25, 55], [50, 10], [75, 55], [100, 25], [90, 85], [10, 85]]), { ratio: 1.3 });
  add(c, 'Flame', 'M50 0 C55 25 80 35 80 65 A30 32 0 0 1 20 65 C20 50 30 42 35 30 C40 42 45 45 48 48 C52 35 50 15 50 0 Z', { ratio: 0.7 });
  add(c, 'Water drop', 'M50 0 C65 25 85 45 85 65 A35 35 0 0 1 15 65 C15 45 35 25 50 0 Z', { ratio: 0.8 });
  add(c, 'Open book', 'M50 15 C35 5 15 5 0 10 V90 C15 85 35 85 50 95 C65 85 85 85 100 90 V10 C85 5 65 5 50 15 Z M50 15 V95', { ratio: 1.6 });
  add(c, 'Stone tablets', 'M2 100 V30 A23 23 0 0 1 48 30 V100 Z M52 100 V30 A23 23 0 0 1 98 30 V100 Z', { ratio: 1.2 });
  add(c, 'Church', poly([[50, 0], [55, 0], [55, 8], [61, 8], [61, 14], [55, 14], [55, 22], [75, 42], [75, 50], [100, 62], [100, 100], [0, 100], [0, 62], [25, 50], [25, 42], [45, 22], [45, 14], [39, 14], [39, 8], [45, 8], [45, 0]]));
  add(c, 'Chalice', 'M15 0 H85 C85 30 70 45 56 48 V80 C65 82 78 86 80 100 H20 C22 86 35 82 44 80 V48 C30 45 15 30 15 0 Z', { ratio: 0.8 });
  add(c, 'Candle', `${rect(35, 35, 30, 65)} M50 0 C58 12 60 20 50 30 C40 20 42 12 50 0 Z`, { ratio: 0.5 });
  add(c, 'Star of Bethlehem', poly([[50, 0], [56, 40], [90, 46], [56, 54], [50, 100], [44, 54], [10, 46], [44, 40]]), { ratio: 0.8 });
  add(c, 'Heart with cross', 'M50 92 C20 70 0 52 0 30 C0 12 13 2 27 2 C38 2 46 9 50 18 C54 9 62 2 73 2 C87 2 100 12 100 30 C100 52 80 70 50 92 Z M45 25 V38 H33 V48 H45 V72 H55 V48 H67 V38 H55 V25 Z');
  add(c, 'Anchor', 'M45 0 H55 V10 A8 8 0 1 1 45 10 Z M45 22 H55 V30 H70 V38 H55 V88 C70 86 82 78 86 62 L78 64 L92 48 L98 68 L92 64 C88 84 72 96 50 98 C28 96 12 84 8 64 L2 68 L8 48 L22 64 L14 62 C18 78 30 86 45 88 V38 H30 V30 H45 Z', { ratio: 0.9 });
  add(c, 'Shepherd staff', 'M42 100 V35 A25 25 0 1 1 92 35 V42 H82 V35 A15 15 0 1 0 52 35 V100 Z', { ratio: 0.6 });
  add(c, 'Olive leaf', 'M50 0 C80 20 80 70 50 100 C20 70 20 20 50 0 Z M50 10 V95', { ratio: 0.5 });
  add(c, 'Wheat', 'M48 30 H52 V100 H48 Z M50 0 C58 8 58 18 50 26 C42 18 42 8 50 0 Z M50 30 C62 26 68 32 70 42 C58 46 52 40 50 30 Z M50 30 C38 26 32 32 30 42 C42 46 48 40 50 30 Z M50 50 C62 46 68 52 70 62 C58 66 52 60 50 50 Z M50 50 C38 46 32 52 30 62 C42 66 48 60 50 50 Z', { ratio: 0.5 });
  add(c, 'Lamp', 'M0 55 C10 40 30 38 50 40 H80 C90 40 95 32 100 25 C100 50 90 65 70 70 H25 C12 70 4 65 0 55 Z M70 70 L75 85 H25 L30 70 M12 50 C8 42 10 35 14 28 C18 35 20 42 12 50 Z', { ratio: 1.6 });
  add(c, 'Rainbow arc', 'M0 100 A50 50 0 0 1 100 100 H88 A38 38 0 0 0 12 100 Z M18 100 A32 32 0 0 1 82 100 H70 A20 20 0 0 0 30 100 Z', { ratio: 2 });
  add(c, 'Ark', 'M0 60 H100 L85 90 H15 Z M20 60 V35 H80 V60 M35 35 V20 H65 V35', { ratio: 1.8 });
  add(c, 'Empty tomb', `M0 100 V55 A40 40 0 0 1 80 55 V100 Z M25 100 V70 A15 15 0 0 1 55 70 V100 Z ${ellipse(85, 80, 15, 20)}`, { ratio: 1.2 });
}

// ---------- Polygons (3 to 30 sides) ----------
for (let n = 3; n <= 30; n++) if (![5, 6, 7, 8, 10, 12].includes(n)) add('Polygons', `${n}-sided polygon`, poly(around(n, 50, -90 + (n % 2 ? 0 : 180 / n))));
for (let n = 3; n <= 16; n++) add('Polygons', `Rounded ${n}-sided`, roundPoly(around(n, 50, -90 + (n % 2 ? 0 : 180 / n)), n < 6 ? 0.22 : 0.3));

// ---------- More stars ----------
{
  const depths: [string, number][] = [['sharp', 0.38], ['classic', 0.5], ['soft', 0.66], ['round', 0.8]];
  for (const n of [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48])
    for (const [dn, dv] of depths) add('More Stars', `${n}-point ${dn} star`, poly(starPts(n, dv)));
}

// ---------- Seals and badges ----------
for (const n of [8, 10, 12, 14, 16, 20, 24, 28, 32]) {
  add('Seals and Badges', `Scalloped seal ${n}`, scallop(n, 42, 3));
  add('Seals and Badges', `Zigzag seal ${n}`, poly(starPts(n, 0.86)));
}
add('Seals and Badges', 'Rosette', `${scallop(12, 40, 4)} ${ellipse(50, 50, 30, 30)}`);
add('Seals and Badges', 'Stamp', `${poly(starPts(24, 0.9))} ${ellipse(50, 50, 36, 36)}`);

// ---------- Arrows: eight ways, six kinds ----------
{
  const kinds: [string, P[]][] = [
    ['Block', rightArrow],
    ['Thin', [[0, 42], [72, 42], [72, 25], [100, 50], [72, 75], [72, 58], [0, 58]]],
    ['Notched', [[0, 30], [60, 30], [60, 5], [100, 50], [60, 95], [60, 70], [0, 70], [15, 50]]],
    ['Chevron', [[0, 0], [60, 0], [100, 50], [60, 100], [0, 100], [40, 50]]],
    ['Triangle', [[0, 0], [100, 50], [0, 100]]],
    ['Wide', [[0, 20], [45, 20], [45, 0], [100, 50], [45, 100], [45, 80], [0, 80]]],
  ];
  const ways: [string, number][] = [['right', 0], ['down-right', 45], ['down', 90], ['down-left', 135], ['left', 180], ['up-left', 225], ['up', 270], ['up-right', 315]];
  for (const [k, ps] of kinds) for (const [w, deg] of ways) add('Arrows', `${k} arrow ${w}`, poly(turn(deg % 90 ? ps.map(([x, y]) => [15 + x * 0.7, 15 + y * 0.7] as P) : ps, deg)));
}

// ---------- Speech bubbles: four bodies, tail in eight places ----------
{
  const tails: [string, P, P, P][] = [
    ['bottom left', [22, 70], [12, 98], [36, 70]], ['bottom', [42, 70], [50, 98], [58, 70]], ['bottom right', [64, 70], [88, 98], [78, 70]],
    ['top left', [22, 30], [12, 2], [36, 30]], ['top', [42, 30], [50, 2], [58, 30]], ['top right', [64, 30], [88, 2], [78, 30]],
    ['left', [12, 42], [0, 50], [12, 58]], ['right', [88, 42], [100, 50], [88, 58]],
  ];
  const bodies: [string, string][] = [
    ['Square', rect(12, 30, 76, 40)],
    ['Rounded', roundRect(12, 30, 76, 40, 10)],
    ['Oval', ellipse(50, 50, 38, 20)],
    ['Snipped', poly([[20, 30], [88, 30], [88, 62], [80, 70], [12, 70], [12, 38]])],
  ];
  for (const [b, d] of bodies) for (const [t, a, tip, z] of tails) add('Speech Bubbles', `${b} bubble, tail ${t}`, `${d} ${poly([a, tip, z])}`, { ratio: 1.6 });
}

// ---------- Frames and borders ----------
{
  const c = 'Frames';
  add(c, 'Thin frame', `${rect(0, 0, 100, 100)} ${rect(5, 5, 90, 90)}`, { ratio: 1.6 });
  add(c, 'Thick frame', `${rect(0, 0, 100, 100)} ${rect(15, 15, 70, 70)}`, { ratio: 1.6 });
  add(c, 'Rounded frame', `${roundRect(0, 0, 100, 100, 14)} ${roundRect(7, 7, 86, 86, 9)}`, { ratio: 1.6 });
  add(c, 'Double frame', `${rect(0, 0, 100, 100)} ${rect(4, 4, 92, 92)} ${rect(8, 8, 84, 84)} ${rect(11, 11, 78, 78)}`, { ratio: 1.6 });
  add(c, 'Circle frame', `${ellipse(50, 50, 50, 50)} ${ellipse(50, 50, 44, 44)}`);
  add(c, 'Oval frame', `${ellipse(50, 50, 50, 50)} ${ellipse(50, 50, 45, 42)}`, { ratio: 1.4 });
  add(c, 'Corner frame', 'M0 0 H30 V6 H6 V30 H0 Z M100 0 V30 H94 V6 H70 V0 Z M100 100 H70 V94 H94 V70 H100 Z M0 100 V70 H6 V94 H30 V100 Z', { ratio: 1.6 });
  add(c, 'Arch frame', 'M0 100 V40 A50 40 0 0 1 100 40 V100 Z M8 100 V40 A42 33 0 0 1 92 40 V100 Z', { ratio: 0.8 });
  add(c, 'Arch window', 'M0 100 V40 A50 40 0 0 1 100 40 V100 Z', { ratio: 0.7 });
  add(c, 'Octagon frame', `${poly(around(8, 50, -90 + 22.5))} ${poly(around(8, 42, -90 + 22.5))}`);
  add(c, 'Hexagon frame', `${poly(around(6, 50, -90))} ${poly(around(6, 42, -90))}`);
  add(c, 'Diamond frame', `${poly([[50, 0], [100, 50], [50, 100], [0, 50]])} ${poly([[50, 9], [91, 50], [50, 91], [9, 50]])}`);
  add(c, 'Notched frame', `${poly([[10, 0], [90, 0], [100, 10], [100, 90], [90, 100], [10, 100], [0, 90], [0, 10]])} ${poly([[13, 6], [87, 6], [94, 13], [94, 87], [87, 94], [13, 94], [6, 87], [6, 13]])}`, { ratio: 1.6 });
  add(c, 'Scalloped frame', `${scallop(24, 44, 2.5)} ${ellipse(50, 50, 38, 38)}`);
}

/** The groups, in the order the menu shows them. */
export const SHAPE_CATS = ['Lines', 'Rectangles', 'Basic Shapes', 'Block Arrows', 'Equation Shapes', 'Flowchart', 'Stars and Banners', 'Callouts', 'Faith', 'Polygons', 'More Stars', 'Seals and Badges', 'Arrows', 'Speech Bubbles', 'Frames'];
export const SHAPE_LIB: LibShape[] = S;
export const shapeById = (id: string) => S.find((s) => s.id === id);
