// Colisão própria (AABB + rampas), raycast independente das malhas decorativas e grade de navegação.
export interface Box { x: number; z: number; w: number; d: number; y0: number; y1: number; walk?: boolean }
export interface Ramp { x: number; z: number; w: number; d: number; dir: 0 | 1 | 2 | 3; y0: number; y1: number }
export interface Rect { x: number; z: number; w: number; d: number }
export const PIT_Y = -40;

export class Collision {
  boxes: Box[] = []; ramps: Ramp[] = []; pits: Rect[] = [];
  private tris: Float32Array[] = [];
  add(b: Box) { this.boxes.push(b); }
  addRamp(r: Ramp) {
    this.ramps.push(r);
    const x0 = r.x - r.w / 2, x1 = r.x + r.w / 2, z0 = r.z - r.d / 2, z1 = r.z + r.d / 2;
    const h = (x: number, z: number) => this.rampH(r, x, z);
    const P = (x: number, z: number, y?: number): number[] => [x, y ?? h(x, z), z];
    const corners: Array<[number, number]> = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
    const top = corners.map(([x, z]) => P(x, z));
    const bot = corners.map(([x, z]) => P(x, z, 0));
    const t: number[][] = [];
    const quad = (a: number[], b: number[], c: number[], d: number[]) => { t.push([...a, ...b, ...c], [...a, ...c, ...d]); };
    quad(top[0], top[1], top[2], top[3]);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(bot[i], bot[j], top[j], top[i]); }
    this.tris.push(...t.map(a => new Float32Array(a)));
  }
  rampH(r: Ramp, x: number, z: number) {
    let t: number;
    if (r.dir === 0) t = (x - (r.x - r.w / 2)) / r.w; else if (r.dir === 1) t = ((r.x + r.w / 2) - x) / r.w;
    else if (r.dir === 2) t = (z - (r.z - r.d / 2)) / r.d; else t = ((r.z + r.d / 2) - z) / r.d;
    t = Math.max(0, Math.min(1, t)); return r.y0 + (r.y1 - r.y0) * t;
  }
  inPit(x: number, z: number) { for (const p of this.pits) if (Math.abs(x - p.x) < p.w / 2 && Math.abs(z - p.z) < p.d / 2) return true; return false; }
  groundAt(x: number, z: number, r: number, feetY: number, step: number) {
    let g = this.inPit(x, z) ? PIT_Y : 0;
    const lim = feetY + step;
    for (const b of this.boxes) {
      if (b.y1 > lim || b.y1 <= g) continue;
      const cx = Math.max(b.x - b.w / 2, Math.min(x, b.x + b.w / 2)), cz = Math.max(b.z - b.d / 2, Math.min(z, b.z + b.d / 2));
      const dx = x - cx, dz = z - cz; if (dx * dx + dz * dz < r * r) g = b.y1;
    }
    for (const rp of this.ramps) {
      const cx = Math.max(rp.x - rp.w / 2, Math.min(x, rp.x + rp.w / 2)), cz = Math.max(rp.z - rp.d / 2, Math.min(z, rp.z + rp.d / 2));
      const dx = x - cx, dz = z - cz;
      if (dx * dx + dz * dz < r * r) { const hh = this.rampH(rp, cx, cz); if (hh <= lim && hh > g) g = hh; }
    }
    return g;
  }
  ceilingAt(x: number, z: number, r: number, headY: number) {
    let c = Infinity;
    for (const b of this.boxes) {
      if (b.y0 < headY - 0.05 || b.y0 >= c || b.y0 <= 0.01) continue;
      const cx = Math.max(b.x - b.w / 2, Math.min(x, b.x + b.w / 2)), cz = Math.max(b.z - b.d / 2, Math.min(z, b.z + b.d / 2));
      const dx = x - cx, dz = z - cz; if (dx * dx + dz * dz < r * r) c = b.y0;
    }
    return c;
  }
  private push(p: { x: number; y: number; z: number }, r: number, h: number, step: number) {
    for (let pass = 0; pass < 2; pass++) {
      for (const b of this.boxes) {
        if (b.y1 <= p.y + step || b.y0 >= p.y + h) continue;
        const hx = b.w / 2, hz = b.d / 2;
        const cx = Math.max(b.x - hx, Math.min(p.x, b.x + hx)), cz = Math.max(b.z - hz, Math.min(p.z, b.z + hz));
        let dx = p.x - cx, dz = p.z - cz; const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x += dx / d * (r - d); p.z += dz / d * (r - d); }
        else {
          const px = hx - Math.abs(p.x - b.x), pz = hz - Math.abs(p.z - b.z);
          if (px < pz) p.x += Math.sign(p.x - b.x || 1) * (px + r); else p.z += Math.sign(p.z - b.z || 1) * (pz + r);
        }
        dx = 0;
      }
      for (const rp of this.ramps) {
        const hx = rp.w / 2, hz = rp.d / 2;
        const cx = Math.max(rp.x - hx, Math.min(p.x, rp.x + hx)), cz = Math.max(rp.z - hz, Math.min(p.z, rp.z + hz));
        const dx = p.x - cx, dz = p.z - cz; const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (this.rampH(rp, cx, cz) <= p.y + step) continue;
        if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x += dx / d * (r - d); p.z += dz / d * (r - d); }
      }
    }
  }
  /** Move com colisão (sub-passos contra tunelamento: dash e projéteis rápidos). */
  move(p: { x: number; y: number; z: number }, dx: number, dz: number, r: number, h: number, step: number) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 0.22));
    for (let i = 0; i < n; i++) { p.x += dx / n; p.z += dz / n; this.push(p, r, h, step); }
  }
  /** Distância do primeiro obstáculo (Infinity se livre). Inclui piso. */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number {
    let best = max;
    for (const b of this.boxes) {
      let t0 = 0, t1 = best;
      const lo = [b.x - b.w / 2, b.y0, b.z - b.d / 2], hi = [b.x + b.w / 2, b.y1, b.z + b.d / 2];
      const o = [ox, oy, oz], d = [dx, dy, dz]; let ok = true;
      for (let a = 0; a < 3; a++) {
        if (Math.abs(d[a]) < 1e-9) { if (o[a] < lo[a] || o[a] > hi[a]) { ok = false; break; } }
        else { let ta = (lo[a] - o[a]) / d[a], tb = (hi[a] - o[a]) / d[a]; if (ta > tb) { const s = ta; ta = tb; tb = s; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) { ok = false; break; } }
      }
      if (ok && t0 < best && t0 >= 0) best = t0;
    }
    for (const t of this.tris) {
      const e1x = t[3] - t[0], e1y = t[4] - t[1], e1z = t[5] - t[2], e2x = t[6] - t[0], e2y = t[7] - t[1], e2z = t[8] - t[2];
      const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
      const det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-9) continue;
      const inv = 1 / det, sx = ox - t[0], sy = oy - t[1], sz = oz - t[2];
      const u = (sx * px + sy * py + sz * pz) * inv; if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
      const v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue;
      const tt = (e2x * qx + e2y * qy + e2z * qz) * inv; if (tt > 0 && tt < best) best = tt;
    }
    if (dy < -1e-6 && oy > 0) { const tf = -oy / dy; if (tf > 0 && tf < best && !this.inPit(ox + dx * tf, oz + dz * tf)) best = tf; }
    return best >= max ? Infinity : best;
  }
  los(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z; const L = Math.hypot(dx, dy, dz); if (L < 0.01) return true;
    return this.ray(a.x, a.y, a.z, dx / L, dy / L, dz / L, L - 0.05) === Infinity;
  }
}

// ---------------- Navegação (grade com altura + campo de fluxo a partir do jogador) ----------------
const DIRS: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
export class NavGrid {
  cell = 1; x0 = 0; z0 = 0; nx = 0; nz = 0; h!: Float32Array; ok!: Uint8Array; link!: Uint8Array; dist!: Float32Array;
  build(col: Collision, bounds: { x0: number; x1: number; z0: number; z1: number }) {
    this.x0 = bounds.x0; this.z0 = bounds.z0; this.nx = Math.ceil((bounds.x1 - bounds.x0) / this.cell); this.nz = Math.ceil((bounds.z1 - bounds.z0) / this.cell);
    const n = this.nx * this.nz; this.h = new Float32Array(n); this.ok = new Uint8Array(n); this.link = new Uint8Array(n); this.dist = new Float32Array(n).fill(Infinity);
    const R = 0.58;
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      const x = this.x0 + (i + 0.5) * this.cell, z = this.z0 + (j + 0.5) * this.cell, id = j * this.nx + i;
      if (col.inPit(x, z) && !col.boxes.some(b => b.walk && b.y0 <= 0.5 && Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2)) continue;
      let top = 0, blocked = false, ledge = 0;
      for (const b of col.boxes) {
        if (b.y0 > 0.5) continue;
        const cx = Math.max(b.x - b.w / 2, Math.min(x, b.x + b.w / 2)), cz = Math.max(b.z - b.d / 2, Math.min(z, b.z + b.d / 2));
        const dx = x - cx, dz = z - cz; const near = dx * dx + dz * dz < R * R;
        if (!near) continue;
        if (b.walk) { const inside = Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2; if (inside && b.y1 > top) top = b.y1; else if (!inside) ledge = Math.max(ledge,b.y1); } else blocked = true;
      }
      for (const rp of col.ramps) {
        const cx = Math.max(rp.x - rp.w / 2, Math.min(x, rp.x + rp.w / 2)), cz = Math.max(rp.z - rp.d / 2, Math.min(z, rp.z + rp.d / 2));
        const dx = x - cx, dz = z - cz; if (dx * dx + dz * dz >= 0.01) continue;
        const hh = col.rampH(rp, cx, cz); if (hh > top) top = hh;
      }
      if (!blocked && ledge <= top + .6) { this.ok[id] = 1; this.h[id] = top; }
    }
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      const id = j * this.nx + i; if (!this.ok[id]) continue; let m = 0;
      for (let k = 0; k < 8; k++) {
        const ni = i + DIRS[k][0], nj = j + DIRS[k][1]; if (ni < 0 || nj < 0 || ni >= this.nx || nj >= this.nz) continue;
        const nid = nj * this.nx + ni; if (!this.ok[nid] || Math.abs(this.h[nid] - this.h[id]) > 0.8) continue;
        if (k >= 4) { const a = j * this.nx + ni, b = nj * this.nx + i; if (!this.ok[a] || !this.ok[b] || Math.abs(this.h[a] - this.h[id]) > 0.8 || Math.abs(this.h[b] - this.h[id]) > 0.8) continue; }
        m |= 1 << k;
      }
      this.link[id] = m;
    }
  }
  idx(x: number, z: number) { const i = Math.floor((x - this.x0) / this.cell), j = Math.floor((z - this.z0) / this.cell); if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) return -1; return j * this.nx + i; }
  nearestOk(x: number, z: number, maxR = 3) {
    const i0 = Math.floor((x - this.x0) / this.cell), j0 = Math.floor((z - this.z0) / this.cell);
    let best = -1, bd = 1e9;
    for (let r = 0; r <= maxR; r++) {
      for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) {
        if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) continue; const id = j * this.nx + i; if (!this.ok[id]) continue;
        const d = (i - i0) ** 2 + (j - j0) ** 2; if (d < bd) { bd = d; best = id; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }
  field(px: number, pz: number) {
    const src = this.nearestOk(px, pz, 4); this.dist.fill(Infinity); if (src < 0) return;
    const heap: Array<[number, number]> = [[0, src]]; this.dist[src] = 0;
    const push = (e: [number, number]) => { heap.push(e); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    while (heap.length) {
      const [d, id] = pop(); if (d > this.dist[id]) continue;
      const i = id % this.nx, j = (id / this.nx) | 0, m = this.link[id];
      for (let k = 0; k < 8; k++) if (m & (1 << k)) {
        const nid = (j + DIRS[k][1]) * this.nx + i + DIRS[k][0], nd = d + (k < 4 ? 1 : 1.414);
        if (nd < this.dist[nid]) { this.dist[nid] = nd; push([this.dist[nid], nid]); }
      }
    }
  }
  /** Próximo ponto no caminho para o jogador (ou null). */
  step(x: number, z: number, out: { x: number; z: number }) {
    let id = this.idx(x, z); if (id < 0 || !this.ok[id]) id = this.nearestOk(x, z, 2); if (id < 0 || this.dist[id] === Infinity) return false;
    let cur = id;
    for (let hop = 0; hop < 2; hop++) {
      const i = cur % this.nx, j = (cur / this.nx) | 0, m = this.link[cur]; let best = cur, bd = this.dist[cur];
      for (let k = 0; k < 8; k++) if (m & (1 << k)) { const nid = (j + DIRS[k][1]) * this.nx + i + DIRS[k][0]; if (this.dist[nid] < bd) { bd = this.dist[nid]; best = nid; } }
      if (best === cur) break; cur = best;
    }
    out.x = this.x0 + ((cur % this.nx) + 0.5) * this.cell; out.z = this.z0 + (((cur / this.nx) | 0) + 0.5) * this.cell; return cur !== id || this.dist[id] > 0;
  }
  distAt(x: number, z: number) { const id = this.idx(x, z); return id < 0 ? Infinity : this.dist[id]; }
}
