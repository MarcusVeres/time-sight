// THE TREEMAP's layout (squarified): boxes in proportion to their values, as square as they can be, filling a w x h
// box exactly. Zeros are dropped; the biggest comes first. Pure.

export interface Box<K> {
  key: K;
  value: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export function squarify<K>(items: { key: K; value: number }[], width: number, height: number): Box<K>[] {
  const out: Box<K>[] = [];
  let rest = items.filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
  let x = 0, y = 0, w = width, h = height;
  // How far the worst box in a row strays from a square, if the row is laid along the shorter side.
  const worst = (row: typeof rest, side: number, total: number, area: number) => {
    const a = row.map((i) => (i.value / total) * area), s = a.reduce((p, c) => p + c, 0);
    return Math.max((side * side * Math.max(...a)) / (s * s), (s * s) / (side * side * Math.min(...a)));
  };
  while (rest.length) {
    const total = rest.reduce((a, i) => a + i.value, 0), side = Math.min(w, h), area = w * h;
    let row: typeof rest = [], best = Infinity;
    for (const it of rest) {
      const candidate = [...row, it], ratio = worst(candidate, side, total, area);
      if (ratio > best) break;
      row = candidate;
      best = ratio;
    }
    const sum = row.reduce((a, i) => a + i.value, 0), part = (sum / total) * area;
    if (w >= h) {
      const rw = part / h;
      let yy = y;
      for (const it of row) { const ih = (it.value / sum) * h; out.push({ ...it, x, y: yy, w: rw, h: ih }); yy += ih; }
      x += rw; w -= rw;
    } else {
      const rh = part / w;
      let xx = x;
      for (const it of row) { const iw = (it.value / sum) * w; out.push({ ...it, x: xx, y, w: iw, h: rh }); xx += iw; }
      y += rh; h -= rh;
    }
    rest = rest.slice(row.length);
  }
  return out;
}
