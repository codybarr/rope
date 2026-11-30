import * as THREE from "three";

/** Small deterministic PRNG so the ruins look the same every time a level loads. */
export function rng(seed: number) {
  let s = Math.floor(seed) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

type Draw = (g: CanvasRenderingContext2D, r: () => number, s: number) => void;

function canvasTex(size: number, draw: Draw, seed: number, opts: { repeat?: boolean; color?: boolean } = {}) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  draw(g, rng(seed), size);
  const t = new THREE.CanvasTexture(c);
  if (opts.color !== false) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (opts.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function grain(g: CanvasRenderingContext2D, r: () => number, y: number, h: number, s: number, alpha: number) {
  for (let k = 0; k < 12; k++) {
    g.strokeStyle = `rgba(55,28,10,${alpha * (0.4 + r())})`;
    g.lineWidth = 1 + r() * 1.5;
    g.beginPath();
    const gy = y + 5 + r() * (h - 10);
    const amp = 1 + r() * 2.5;
    const ph = r() * 6;
    g.moveTo(0, gy);
    for (let x = 0; x <= s; x += 12) g.lineTo(x, gy + Math.sin(x * 0.025 + ph) * amp);
    g.stroke();
  }
}

function speckle(g: CanvasRenderingContext2D, r: () => number, s: number, n: number, dark: string, light: string) {
  for (let i = 0; i < n; i++) {
    g.fillStyle =
      r() < 0.55
        ? dark.replace("A", (0.05 + r() * 0.12).toFixed(2))
        : light.replace("A", (0.04 + r() * 0.1).toFixed(2));
    const d = 1 + r() * 2.5;
    g.fillRect(r() * s, r() * s, d, d);
  }
}

export const stoneTexture = (repeat = false) =>
  canvasTex(
    256,
    (g, r, s) => {
      g.fillStyle = "#6f6858";
      g.fillRect(0, 0, s, s);
      const rows = 4;
      const bh = s / rows;
      const bw = s / 2;
      for (let row = 0; row < rows; row++) {
        const off = row % 2 ? bw / 2 : 0;
        for (let i = -1; i <= 2; i++) {
          const x = i * bw + off;
          const y = row * bh;
          g.fillStyle = `hsl(${36 + r() * 14},${10 + r() * 12}%,${55 + r() * 12}%)`;
          g.beginPath();
          g.roundRect(x + 3, y + 3, bw - 6, bh - 6, 7);
          g.fill();
          g.fillStyle = "rgba(255,248,228,0.16)";
          g.fillRect(x + 7, y + 4, bw - 14, 5);
          g.fillStyle = "rgba(30,24,16,0.18)";
          g.fillRect(x + 7, y + bh - 10, bw - 14, 6);
        }
      }
      speckle(g, r, s, 1400, "rgba(40,34,26,A)", "rgba(255,250,235,A)");
      g.strokeStyle = "rgba(40,32,24,0.35)";
      g.lineWidth = 1.5;
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        let x = r() * s;
        let y = r() * s;
        g.moveTo(x, y);
        for (let k = 0; k < 5; k++) {
          x += (r() - 0.5) * 30;
          y += r() * 18;
          g.lineTo(x, y);
        }
        g.stroke();
      }
      for (let i = 0; i < 6; i++) {
        const x = r() * s;
        const y = r() * s;
        const rad = 6 + r() * 18;
        const grd = g.createRadialGradient(x, y, 0, x, y, rad);
        grd.addColorStop(0, "rgba(92,128,48,0.55)");
        grd.addColorStop(1, "rgba(92,128,48,0)");
        g.fillStyle = grd;
        g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    },
    11,
    { repeat },
  );

export const woodTexture = () =>
  canvasTex(
    256,
    (g, r, s) => {
      const planks = 3;
      const ph = s / planks;
      g.fillStyle = "#2e1a0b";
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < planks; i++) {
        const y = i * ph;
        g.fillStyle = `hsl(${25 + r() * 6},62%,${42 + r() * 7}%)`;
        g.fillRect(0, y + 3, s, ph - 6);
        grain(g, r, y, ph, s, 0.3);
        if (r() < 0.7) {
          g.fillStyle = "rgba(70,34,10,0.65)";
          g.beginPath();
          g.ellipse(r() * s, y + ph / 2, 11, 5, 0, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = "rgba(255,214,160,0.22)";
        g.fillRect(0, y + 3, s, 4);
        g.fillStyle = "rgba(40,18,4,0.3)";
        g.fillRect(0, y + ph - 8, s, 5);
        g.fillStyle = "#2b2620";
        for (const nx of [16, s - 16]) {
          g.beginPath();
          g.arc(nx, y + ph / 2, 4.5, 0, Math.PI * 2);
          g.fill();
        }
      }
      // An iron band so wood reads as "built", and hookable, at a glance.
      g.fillStyle = "#3b3833";
      g.fillRect(s * 0.47, 0, 14, s);
      g.fillStyle = "rgba(255,255,255,0.12)";
      g.fillRect(s * 0.47, 0, 3, s);
    },
    23,
  );

export const rottenTexture = () =>
  canvasTex(
    256,
    (g, r, s) => {
      const planks = 3;
      const ph = s / planks;
      g.fillStyle = "#1c1a12";
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < planks; i++) {
        const y = i * ph;
        g.fillStyle = `hsl(${48 + r() * 18},${16 + r() * 8}%,${27 + r() * 6}%)`;
        g.fillRect(0, y + 4, s, ph - 8);
        grain(g, r, y, ph, s, 0.5);
      }
      g.strokeStyle = "rgba(10,8,4,0.85)";
      g.lineWidth = 3;
      for (let i = 0; i < 7; i++) {
        g.beginPath();
        let x = r() * s;
        let y = r() * s;
        g.moveTo(x, y);
        for (let k = 0; k < 4; k++) {
          x += (r() - 0.3) * 40;
          y += (r() - 0.5) * 30;
          g.lineTo(x, y);
        }
        g.stroke();
      }
      for (let i = 0; i < 5; i++) {
        g.fillStyle = "rgba(8,6,3,0.9)";
        g.beginPath();
        g.ellipse(r() * s, r() * s, 4 + r() * 10, 3 + r() * 6, r() * 3, 0, Math.PI * 2);
        g.fill();
      }
      for (let i = 0; i < 14; i++) {
        g.fillStyle = `rgba(${200 + r() * 40},${210 + r() * 30},${170 + r() * 40},0.7)`;
        g.beginPath();
        g.arc(r() * s, r() * s, 2 + r() * 4, 0, Math.PI * 2);
        g.fill();
      }
    },
    41,
  );

export const crateTexture = () =>
  canvasTex(
    256,
    (g, r, s) => {
      g.fillStyle = "#2e1a0b";
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 4; i++) {
        g.fillStyle = `hsl(${26 + r() * 6},58%,${40 + r() * 8}%)`;
        g.fillRect((i * s) / 4 + 2, 0, s / 4 - 4, s);
      }
      g.save();
      g.translate(s / 2, s / 2);
      g.rotate(Math.PI / 2);
      g.translate(-s / 2, -s / 2);
      grain(g, r, 0, s, s, 0.2);
      g.restore();
      const b = 30;
      g.fillStyle = "hsl(24,48%,30%)";
      g.fillRect(0, 0, s, b);
      g.fillRect(0, s - b, s, b);
      g.fillRect(0, 0, b, s);
      g.fillRect(s - b, 0, b, s);
      g.save();
      g.translate(s / 2, s / 2);
      g.rotate(-Math.PI / 4);
      g.fillRect(-s * 0.62, -b / 2, s * 1.24, b);
      g.restore();
      g.fillStyle = "#34312c";
      for (const [x, y] of [
        [0, 0],
        [s - 34, 0],
        [0, s - 34],
        [s - 34, s - 34],
      ]) {
        g.fillRect(x!, y!, 34, 34);
        g.fillStyle = "#8a8378";
        g.beginPath();
        g.arc(x! + 17, y! + 17, 4, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#34312c";
      }
    },
    57,
  );

/** White-on-dark rune disc, used both as color and emissive map. */
export const runeTexture = () =>
  canvasTex(
    128,
    (g, _r, s) => {
      g.fillStyle = "#3a2716";
      g.fillRect(0, 0, s, s);
      const c = s / 2;
      g.strokeStyle = "#fff";
      g.lineCap = "round";
      g.lineWidth = 5;
      g.beginPath();
      g.arc(c, c, 52, 0, Math.PI * 2);
      g.stroke();
      g.lineWidth = 3;
      g.beginPath();
      g.arc(c, c, 36, 0, Math.PI * 2);
      g.stroke();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        g.beginPath();
        g.moveTo(c + Math.cos(a) * 40, c + Math.sin(a) * 40);
        g.lineTo(c + Math.cos(a) * 48, c + Math.sin(a) * 48);
        g.stroke();
      }
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(c, c - 24);
      g.lineTo(c + 20, c + 14);
      g.lineTo(c - 20, c + 14);
      g.closePath();
      g.moveTo(c, c - 24);
      g.lineTo(c, c + 24);
      g.stroke();
      g.fillStyle = "#fff";
      g.beginPath();
      g.arc(c, c + 2, 5, 0, Math.PI * 2);
      g.fill();
    },
    3,
  );

export const glowTexture = () =>
  canvasTex(
    128,
    (g, _r, s) => {
      const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      grd.addColorStop(0, "rgba(255,255,255,1)");
      grd.addColorStop(0.25, "rgba(255,255,255,0.55)");
      grd.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = grd;
      g.fillRect(0, 0, s, s);
    },
    1,
  );

export const rayTexture = () =>
  canvasTex(
    128,
    (g, _r, s) => {
      const h = g.createLinearGradient(0, 0, s, 0);
      h.addColorStop(0, "rgba(255,255,255,0)");
      h.addColorStop(0.5, "rgba(255,255,255,1)");
      h.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = h;
      g.fillRect(0, 0, s, s);
      g.globalCompositeOperation = "destination-in";
      const v = g.createLinearGradient(0, 0, 0, s);
      v.addColorStop(0, "rgba(0,0,0,0.9)");
      v.addColorStop(0.6, "rgba(0,0,0,0.4)");
      v.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = v;
      g.fillRect(0, 0, s, s);
    },
    1,
  );

export const leafTexture = () =>
  canvasTex(
    64,
    (g, _r, s) => {
      g.fillStyle = "#fff";
      g.beginPath();
      g.moveTo(4, s / 2);
      g.quadraticCurveTo(s / 2, 4, s - 4, s / 2);
      g.quadraticCurveTo(s / 2, s - 4, 4, s / 2);
      g.fill();
      g.strokeStyle = "rgba(0,0,0,0.35)";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(6, s / 2);
      g.lineTo(s - 8, s / 2);
      g.stroke();
    },
    1,
  );

export const blobTexture = () =>
  canvasTex(
    128,
    (g, r, s) => {
      for (let i = 0; i < 14; i++) {
        const x = s / 2 + (r() - 0.5) * s * 0.5;
        const y = s / 2 + (r() - 0.5) * s * 0.5;
        const rad = 12 + r() * 22;
        const grd = g.createRadialGradient(x, y, 0, x, y, rad);
        grd.addColorStop(0, "rgba(255,255,255,0.8)");
        grd.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = grd;
        g.fillRect(0, 0, s, s);
      }
    },
    9,
  );

export const skyTexture = () =>
  canvasTex(
    256,
    (g, _r, s) => {
      const grd = g.createLinearGradient(0, 0, 0, s);
      grd.addColorStop(0, "#7fb0c6");
      grd.addColorStop(0.45, "#cfe0d4");
      grd.addColorStop(0.8, "#f2ddb0");
      grd.addColorStop(1, "#efcf97");
      g.fillStyle = grd;
      g.fillRect(0, 0, s, s);
    },
    1,
  );
