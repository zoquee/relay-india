// A miniature, procedurally generated neighbourhood. Place positions use local
// projections of the given coordinates; streets and buildings are illustrative.
import * as T from "./vendor/three.js";
const TAU = 2 * Math.PI,
  sin = Math.sin,
  cos = Math.cos;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const shade = (rgb, f) =>
  ((clamp((rgb >> 16) * f, 0, 255) | 0) << 16) |
  ((clamp(((rgb >> 8) & 255) * f, 0, 255) | 0) << 8) |
  (clamp((rgb & 255) * f, 0, 255) | 0);
function city() {
  const vertices = [],
    colors = [];
  let seed = 71;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = (list) => list[Math.floor(random() * list.length)];
  function tri(a, b, c, color) {
    vertices.push(...a, ...b, ...c);
    colors.push(color);
  }
  function quad(a, b, c, d, color) {
    tri(a, b, c, color);
    tri(a, c, d, color);
  }
  function plane(x, z, w, d, y, c) {
    const l = x - w / 2,
      r = x + w / 2,
      t = z - d / 2,
      b = z + d / 2;
    quad([l, y, t], [l, y, b], [r, y, b], [r, y, t], c);
  }
  function box(x, z, w, d, y, h, c) {
    const l = x - w / 2,
      r = x + w / 2,
      t = z - d / 2,
      b = z + d / 2,
      u = y + h;
    const A = [l, y, t],
      B = [r, y, t],
      C = [r, y, b],
      D = [l, y, b];
    const a = [l, u, t],
      b0 = [r, u, t],
      c0 = [r, u, b],
      d0 = [l, u, b];
    quad(A, B, b0, a, shade(c, 0.74));
    quad(B, C, c0, b0, shade(c, 0.63));
    quad(C, D, d0, c0, shade(c, 0.88));
    quad(D, A, a, d0, shade(c, 0.85));
    quad(a, d0, c0, b0, c);
  }
  function taper(x, z, w, d, y, h, s, c) {
    let p, q;
    for (let i = 0; i <= 8; i++) {
      let t = (TAU * i) / 8,
        dx = (cos(t) * w) / 2,
        dz = (sin(t) * d) / 2;
      let a = [x + dx, y, z + dz],
        b = [x + dx * s, y + h, z + dz * s];
      if (i) {
        quad(p, a, b, q, shade(c, 0.8 + 0.21 * sin(t - 0.9)));
        tri([x, y + h, z], b, q, c);
      }
      p = a;
      q = b;
    }
  }
  function tree(x, z, s) {
    const c = pick([
      0x718955, 0x77935a, 0x9fa85e, 0x527855, 0x8ba35e, 0x538975,
    ]);
    taper(
      x + 0.2 * s,
      z - 0.18 * s,
      0.84 * s,
      0.57 * s,
      0.13,
      0.005,
      1,
      0x818d6d,
    );
    box(x, z, 0.082, 0.082, 0.12, s * 0.46, 0x896f49);
    taper(x, z, 0.21 * s, 0.21 * s, 0.37 * s + 0.12, s * 0.15, 3.2, c);
    taper(x, z, 0.672 * s, 0.672 * s, 0.52 * s + 0.12, 0.34 * s, 0.82, c);
    taper(
      x,
      z,
      0.55 * s,
      0.55 * s,
      0.86 * s + 0.12,
      0.23 * s,
      0.39,
      shade(c, 1.12),
    );
  }
  function shadow(x, z, w, d, h) {
    const y = 0.129,
      l = x - w / 2,
      r = x + w / 2,
      t = z - d / 2,
      b = z + d / 2;
    const dx = h * 0.43,
      dz = -h * 0.31;
    const a = [l, y, t],
      u = [l + dx, y, t + dz],
      v = [r + dx, y, t + dz],
      j = [r + dx, y, b + dz];
    quad(a, u, v, [r, y, t], 0xa49e89);
    quad([r, y, t], v, j, [r, y, b], 0xa49e89);
  }
  function building(x, z, w, d, h, style) {
    let wall = pick([
      0xf8eed4, 0xfff7e6, 0xf9e9d1, 0xf3dcb6, 0xf3d4ac, 0xf8edce, 0xe6ddbc,
      0xc1d8c5,
    ]);
    const red = pick([0xdd7453, 0xd46040, 0xe08352, 0xca623d]);
    const windowColor = pick([0x7d9695, 0x7f8b80, 0xa8abab, 0x638c89]);
    const floors = Math.max(1, Math.floor(h / 0.53)),
      rise = h / floors;
    const base = 0.13,
      top = base + h;
    shadow(x, z, w, d, h);
    box(x, z, w, d, base, h, wall);
    for (let i = 0; i < floors; i++) {
      const y = base + (i + 0.34) * rise;
      if (style === 2) {
        box(x, z, w + 0.02, d + 0.02, y, 0.36 * rise, 0x83a8a8);
        box(x, z, w + 0.1, d + 0.1, y + 0.32 * rise, 0.07, wall);
      } else {
        for (let j = -1; j <= 1; j++) {
          let lx = x + w * j * 0.28;
          box(lx, z, w * 0.16, d + 0.034, y, 0.4 * rise, windowColor);
          box(
            x,
            z + d * j * 0.28,
            w + 0.036,
            d * 0.15,
            y,
            0.4 * rise,
            windowColor,
          );
        }
        if (i > 0) box(x, z + d * 0.5, w + 0.04, 0.19, y - 0.1, 0.12, wall);
      }
    }
    if (style === 0) {
      const y = top + 0.07,
        r = y + 0.42,
        l = x - w / 2 - 0.12,
        b = x + w / 2 + 0.12,
        t = z - d / 2 - 0.11,
        k = z + d / 2 + 0.11;
      const a = [l, y, t],
        e = [b, y, t],
        f = [b, y, k],
        g = [l, y, k],
        j = [x - w * 0.25, r, z],
        p = [x + w * 0.25, r, z];
      box(x, z, w + 0.22, d + 0.22, top, 0.08, shade(red, 0.86));
      quad(a, e, p, j, shade(red, 0.82));
      quad(g, f, p, j, red);
      tri(g, j, a, shade(red, 1.07));
      tri(e, p, f, shade(red, 0.71));
      for (let i = 0; i < 4; i++) {
        const n = (i + 1) * 0.2,
          dx = (b - (x + w * 0.25)) * n;
        plane(
          x,
          z + (d / 2 + 0.11) * (1 - n),
          w + 0.22 - dx * 2,
          0.035,
          y + 0.42 * n + 0.013,
          shade(red, 0.91),
        );
      }
    } else {
      box(x, z, w + 0.12, d + 0.12, top, 0.09, 0xfff5dc);
      plane(x, z, w - 0.15, d - 0.15, top + 0.091, 0xddd2b8);
      box(
        x + w * 0.19,
        z - d * 0.18,
        w * 0.34,
        d * 0.29,
        top + 0.09,
        0.24,
        wall,
      );
      if (random() > 0.5)
        taper(
          x - w * 0.22,
          z - 0.17,
          0.26,
          0.26,
          top + 0.09,
          0.31,
          1,
          0x778d8c,
        );
      if (h < 1.5) {
        let c = pick([red, 0x42967c, 0xe6a64a]);
        for (let i = 0; i < 7; i++)
          box(
            x + (w * (i - 3)) / 8,
            z + d / 2 + 0.08,
            w / 8,
            0.3,
            0.61,
            0.07,
            i % 2 ? 0xfff2dc : c,
          );
      }
    }
  }
  function garden(x, z) {
    plane(x, z, 4.32, 4.32, 0.125, 0xc0ce85);
    plane(x, z, 0.3, 4.3, 0.127, 0xffeac5);
    plane(x, z, 4.3, 0.3, 0.127, 0xffeac5);
    taper(x, z, 2.58, 2.58, 0.13, 0.08, 1, 0xfbe6be);
    taper(x, z, 2.31, 2.31, 0.21, 0.02, 1, 0x7bbdb4);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        if (i && j) tree(x + 1.42 * i, z + 1.55 * j, 1.45);
  }
  function temple(x, z) {
    shadow(x, z, 3.2, 2.7, 2.5);
    box(x, z, 3.5, 2.84, 0.13, 0.26, 0xcb8862);
    box(x, z, 2.9, 2.2, 0.39, 0.98, 0xffedc9);
    for (let i = -3; i <= 3; i++)
      box(x + i * 0.43, z + 1.15, 0.16, 0.24, 0.4, 1.14, 0xffd89c);
    box(x, z, 3.4, 2.64, 1.34, 0.16, 0xeaa35f);
    for (let i = -1; i <= 1; i++) {
      let f = i === 0 ? 1.36 : 0.78;
      for (let j = 0; j < 6; j++) {
        let w = f * (1 - j * 0.125),
          y = 1.5 + j * 0.29 * f;
        box(x + i * 1.12, z, w, w, y, 0.2 * f, 0xffe4ae);
        box(
          x + i * 1.12,
          z,
          w + 0.1,
          w + 0.1,
          y + 0.2 * f,
          0.09 * f,
          j % 2 ? 0xea8755 : 0xf8bb6e,
        );
      }
      taper(
        x + i * 1.12,
        z,
        0.33 * f,
        0.33 * f,
        1.5 + 1.74 * f,
        0.44 * f,
        0.14,
        0xd58933,
      );
    }
  }
  function traffic(x, z, side) {
    let c = pick([0xe48f40, 0xf4f0d9, 0xc7563b, 0x72a499, 0xffebbb]);
    let l = random() > 0.81 ? 1.07 : 0.65;
    shadow(x, z, side ? l : 0.33, side ? 0.33 : l, 0.32);
    box(x, z, side ? l : 0.33, side ? 0.33 : l, 0.13, 0.19, c);
    box(
      x,
      z,
      side ? l - 0.21 : 0.29,
      side ? 0.29 : l - 0.21,
      0.32,
      0.1,
      0x5c7774,
    );
    plane(x, z, side ? l - 0.26 : 0.31, side ? 0.31 : l - 0.26, 0.421, c);
  }
  // Each tile is a separate batch for CPU frustum culling.
  const tiles = [];
  for (let i = -8; i <= 8; i++)
    for (let j = -8; j <= 8; j++) {
      const x = i * 6,
        z = j * 6,
        l = x + 3,
        t = z + 3,
        m = Math.max(Math.abs(i), Math.abs(j));
      const start = colors.length;
      if (m <= 6) {
        plane(l, z, 1.28, 6, 0.02, 0xbebcad);
        plane(x, t, 6, 1.28, 0.02, 0xbebcad);
        for (let n = -2; n <= 2; n++) {
          plane(x + n, t, 0.45, 0.042, 0.04, 0xfbf5da);
          plane(l, z + n, 0.042, 0.45, 0.04, 0xfbf5da);
        }
        box(x, z, 4.8, 4.8, 0, 0.12, 0xefe4cc);
        if ((i - j * 2) % 5 === 0)
          for (let a = 0; a < 5; a++)
            plane(l - 0.38 + a * 0.19, z + 2.03, 0.11, 0.39, 0.05, 0xfff6e0);
        if (random() > 0.44) traffic(x + random() * 3 - 1.5, t + 0.29, true);
        if (random() > 0.5) traffic(l - 0.28, z + random() * 3 - 1.5, false);
      } else box(x, z, 5.08, 5.08, 0, 0.12, 0xece1c6);
      let q = random();
      if ((i === -2 && j === 1) || (i === 3 && j === -3)) temple(x, z);
      else if ((i === 0 && j === 0) || q < 0.105) garden(x, z);
      else if ((i === -3 && j === 0) || (i === 2 && j === 2) || q < 0.21) {
        plane(x, z, 4.34, 4.34, 0.122, 0xaccb9d);
        taper(x, z, 4.52, 4.12, 0.123, 0.005, 1, 0xffe7b7);
        taper(x, z, 4.23, 3.91, 0.13, 0.005, 1, 0x72bcb1);
        for (let k = 0; k < 5; k++)
          plane(
            x + random() * 2 - 1,
            z + random() * 2 - 1,
            random() * 0.52 + 0.2,
            0.038,
            0.14,
            0xc1e3ce,
          );
      } else if (q > 0.82) {
        building(x - 0.53, z, 2.5, 2.96, 2 + random() * 2.44, 2);
        building(x + 1.38, z - 0.6, 1.1, 1.67, 1.6, 0);
      } else {
        for (let k of [-1, 1])
          for (let b of [-1, 1]) {
            if (random() > 0.15)
              building(
                x + k * 1.01,
                z + b * 1.01,
                1.42 + random() * 0.3,
                1.44 + random() * 0.29,
                (random() > 0.8 ? 1.7 : 0.78) + random() * 0.75,
                random() > 0.42 ? 1 : 0,
              );
            else tree(x + k, z + b, 1.35);
          }
      }
      for (let a of [-1, 1]) {
        tree(x + a * 2.07, z - a * 2.1, 1 + random() * 0.39);
        if (random() > 0.54) tree(x + a * 2.08, z + a * 1.61, 1.03);
      }
      tiles.push({ x, z, start, end: colors.length });
    }
  return {
    vertices: new Float32Array(vertices),
    colors: new Uint32Array(colors),
    tiles,
  };
}
// Software z-buffer for browsers without WebGL2. It uses the same model and
// orthographic view as the GPU path, including occlusion on orbit and zoom.
function software(canvas, model) {
  const { vertices, colors, tiles } = model,
    ctx = canvas.getContext("2d", { alpha: false });
  return {
    draw({ yaw, pitch, scale, width, height, cx, cz }, moving) {
      let dpr = moving
        ? 0.68
        : Math.min(2, Math.sqrt(2600000 / (width * height)));
      let w = (canvas.width = Math.round(width * dpr)),
        h = (canvas.height = Math.round(height * dpr));
      const frame = ctx.createImageData(w, h),
        pixels = new Uint32Array(frame.data.buffer),
        depths = new Float32Array(w * h);
      const r = scale * dpr,
        a = cos(yaw),
        b = sin(yaw),
        c = cos(pitch),
        d = sin(pitch);
      pixels.fill(0xffadbcbe);
      depths.fill(-Infinity);
      let v = vertices;
      for (let tile of tiles) {
        let tx = tile.x - cx,
          tz = tile.z - cz;
        let X = (tx * a - tz * b) * r + w / 2,
          Y = (tx * b + tz * a) * d * r + h / 2;
        if (X < -r * 6 || X > w + r * 6 || Y < -r * 6 || Y > h + r * 9)
          continue;
        for (let i = tile.start; i < tile.end; i++) {
          let k = i * 9;
          let x = v[k] - cx,
            z = v[k + 2] - cz,
            y = v[k + 1],
            q = x * b + z * a;
          let x0 = (x * a - z * b) * r + w / 2,
            y0 = (q * d - y * c) * r + h / 2,
            t0 = q * c + y * d;
          x = v[k + 3] - cx;
          z = v[k + 5] - cz;
          y = v[k + 4];
          q = x * b + z * a;
          let x1 = (x * a - z * b) * r + w / 2,
            y1 = (q * d - y * c) * r + h / 2,
            t1 = q * c + y * d;
          x = v[k + 6] - cx;
          z = v[k + 8] - cz;
          y = v[k + 7];
          q = x * b + z * a;
          let x2 = (x * a - z * b) * r + w / 2,
            y2 = (q * d - y * c) * r + h / 2,
            t2 = q * c + y * d;
          let L = Math.max(0, Math.ceil(Math.min(x0, x1, x2))),
            R = Math.min(w - 1, Math.max(x0, x1, x2));
          let T0 = Math.max(0, Math.ceil(Math.min(y0, y1, y2))),
            B = Math.min(h - 1, Math.max(y0, y1, y2));
          if (L > R || T0 > B) continue;
          let dx = x1 - x0,
            dy = y1 - y0,
            ex = x2 - x0,
            ey = y2 - y0,
            det = dx * ey - ex * dy;
          if (Math.abs(det) < 1e-6) continue;
          let col = colors[i],
            rgba =
              0xff000000 | ((col & 255) << 16) | (col & 0xff00) | (col >> 16);
          for (let sy = T0; sy <= B; sy++)
            for (let sx = L; sx <= R; sx++) {
              let u = ((sx - x0) * ey - (sy - y0) * ex) / det,
                f = ((sy - y0) * dx - (sx - x0) * dy) / det;
              if (u >= 0 && f >= 0 && u + f <= 1) {
                let idx = sx + sy * w,
                  depth = t0 + u * (t1 - t0) + f * (t2 - t0);
                if (depth >= depths[idx]) {
                  depths[idx] = depth;
                  pixels[idx] = rgba;
                }
              }
            }
        }
      }
      ctx.putImageData(frame, 0, 0);
    },
    dispose() {},
  };
}
function surface(canvas, model) {
  let context;
  try {
    context = canvas.getContext("webgl2", {
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    });
  } catch {}
  if (!context) return software(canvas, model);
  const renderer = new T.WebGLRenderer({
    canvas,
    context,
    antialias: true,
    alpha: false,
  });
  renderer.setClearColor(0xbebcad);
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 360);
  const g = new T.BufferGeometry(),
    material = new T.MeshBasicMaterial({
      side: T.DoubleSide,
      vertexColors: true,
    });
  const rgb = new Float32Array(model.vertices.length);
  const lut = Array.from({ length: 256 }, (_, k) =>
    Math.pow((k / 255 + 0.055) / 1.055, 2.4),
  );
  function recolor() {
    model.colors.forEach((col, i) => {
      for (let j = i * 9; j < i * 9 + 9; j += 3) {
        rgb[j] = lut[col >> 16];
        rgb[j + 1] = lut[(col >> 8) & 255];
        rgb[j + 2] = lut[col & 255];
      }
    });
  }
  recolor();
  g.setAttribute("position", new T.Float32BufferAttribute(model.vertices, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
  scene.add(new T.Mesh(g, material));
  return {
    refresh() {
      recolor();
      g.getAttribute("color").array.set(rgb);
      g.getAttribute("color").needsUpdate = true;
    },
    draw({ yaw, pitch, scale, width, height, cx, cz }) {
      let W = width / (2 * scale),
        H = height / (2 * scale);
      Object.assign(camera, { left: -W, right: W, top: H, bottom: -H });
      camera.position.set(
        cx + 160 * sin(yaw) * cos(pitch),
        160 * sin(pitch),
        cz + 160 * cos(yaw) * cos(pitch),
      );
      camera.lookAt(cx, 0, cz);
      camera.updateProjectionMatrix();
      if (
        !renderer.userData ||
        renderer.userData.width !== width ||
        renderer.userData.height !== height
      ) {
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
        renderer.setSize(width, height, false);
        renderer.userData = { width, height };
      }
      renderer.render(scene, camera);
    },
    dispose() {
      g.dispose();
      material.dispose();
      renderer.dispose();
    },
  };
}
const ORANGE = "#c94219",
  PINE = "#11634a";
const initial = { pitch: 0.79, yaw: 0.53, zoom: 1, cx: 0, cz: 0 };
export function createSpatial(container, onSelect = () => {}) {
  const root = document.createElement("div");
  root.className = "relay-spatial";
  root.style.cssText =
    "position:absolute;inset:0;overflow:hidden;isolation:isolate;touch-action:pan-y;user-select:none;cursor:grab;background:#e1d9c7";
  if (getComputedStyle(container).position === "static")
    container.style.position = "relative";
  container.append(root);
  root.innerHTML = `<canvas aria-label="Illustrative 3D district. Drag to orbit, shift-drag to pan, or double click to reset." style="display:block;width:100%;height:100%;position:absolute;inset:0"></canvas>
  <div style="position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 51%,#fff8e004 15%,#fff6e412 64%,#fffaeabb 110%),linear-gradient(#fff8e969,transparent 25%,transparent 78%,#fff8ec59)"></div>
  <svg style="position:absolute;inset:0;pointer-events:none;width:100%;height:100%;overflow:visible" aria-hidden="true"></svg>
  <div class="place-layer" style="position:absolute;inset:0;pointer-events:none"></div>`;
  let canvas = root.querySelector("canvas"),
    svg = root.querySelector("svg"),
    labels = root.querySelector(".place-layer");
  const model = city(),
    gpu = surface(canvas, model);
  let featured = -1,
    day,
    night = false;
  function lighting() {
    night = !night;
    day ??= model.colors.slice();
    const windows = new Set(
      [0x7d9695, 0x7f8b80, 0xa8abab, 0x638c89, 0x83a8a8].flatMap((v) =>
        [0.74, 0.63, 0.88, 0.85].map((f) => shade(v, f)),
      ),
    );
    for (let i = 0; i < day.length; i++) {
      const col = day[i],
        r = col >> 16,
        g = (col >> 8) & 255,
        b = col & 255;
      if (!night) model.colors[i] = col;
      else if (windows.has(col) && Math.floor(i / 2) % 5 < 3)
        model.colors[i] = i % 12 < 6 ? 0xffca74 : 0xffedb7;
      else if (col === 0x7bbdb4) model.colors[i] = 0x38898b;
      else
        model.colors[i] =
          (Math.floor(0.4 * r + 6) << 16) |
          (Math.floor(0.36 * g + 14) << 8) |
          Math.floor(0.46 * b + 35);
    }
    gpu.refresh?.();
    root.classList.toggle("evening", night);
    schedule();
  }
  let nodes = [],
    routes = [],
    selected,
    targets = new Map(),
    frame,
    debounce,
    drag,
    disposed = false;
  const view = { ...initial };
  const schedule = (moving = false) => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (!disposed) draw(moving);
    });
    if (moving) {
      clearTimeout(debounce);
      debounce = setTimeout(() => schedule(), 155);
    }
  };
  const reduce = matchMedia("(prefers-reduced-motion:reduce)");
  function project({ x, z }) {
    const { yaw, pitch, width, height, scale, cx, cz } = view;
    return [
      width / 2 + scale * ((x - cx) * cos(yaw) - (z - cz) * sin(yaw)),
      height / 2 +
        scale * sin(pitch) * ((x - cx) * sin(yaw) + (z - cz) * cos(yaw)),
    ];
  }
  function draw(moving) {
    const width = (view.width = root.clientWidth),
      height = (view.height = root.clientHeight);
    if (!width || !height) return;
    const small = width < 520;
    // Leave room for both lines of the route player on narrow screens.
    const playerHeight =
      featured < 0
        ? 0
        : (document.getElementById("tour")?.offsetHeight || 0) + 14;
    const lift = Math.max(0, playerHeight - (small ? 55 : 81));
    const scale = (view.scale = Math.max(width / 42, height / 33) * view.zoom);
    const xs = nodes.map((n) => Number(n.lon)),
      ys = nodes.map((n) => Number(n.lat));
    function normal(values) {
      const lo = Math.min(...values),
        hi = Math.max(...values);
      return values.map((v) => (hi === lo ? 0 : (v - lo) / (hi - lo) - 0.5));
    }
    const u = normal(xs),
      v = normal(ys),
      a = cos(initial.yaw),
      b = sin(initial.yaw);
    const positions = new Map();
    targets.clear();
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i],
        x = (u[i] * (width - (small ? 132 : 180)) * view.zoom) / scale;
      const z =
        ((-v[i] * Math.max(55, height - (small ? 180 : 202) - lift) +
          16 -
          lift / 2) *
          view.zoom) /
        (scale * sin(initial.pitch));
      const pt = { x: x * a + z * b, z: -x * b + z * a };
      let screen = project(pt);
      // Separate near-identical stops so every marker remains selectable.
      // Keep the offset in projected space and bound it to a short spiral.
      for (let attempt = 0; attempt < 70; attempt++) {
        let [X, Y] = screen;
        if (
          ![...positions.values()].some(
            ([px, py]) => Math.hypot(px - X, py - Y) < 25,
          )
        )
          break;
        let [ox, oy] = project(pt),
          t = attempt * 2.39996,
          r = 27 * Math.sqrt(1 + attempt * 0.32);
        screen = [ox + r * cos(t), oy + r * sin(t)];
      }
      positions.set(n.name, screen);
      targets.set(n.name, pt);
    }
    gpu.draw(view, moving);
    const paths = [];
    for (let [i, r] of routes.entries()) {
      const p = positions.get(r.from),
        q = positions.get(r.to);
      if (!p || !q) continue;
      const [x, y] = p,
        [X, Y] = q;
      const length = Math.hypot(x - X, y - Y);
      let lift = clamp(length * 0.34, 20, small ? 64 : 110);
      const active =
        featured >= 0
          ? featured === i
          : selected === r.from || selected === r.to;
      const opacity =
        featured >= 0 && !active ? 0.12 : selected && !active ? 0.29 : 1;
      let d =
        "M " +
        x +
        " " +
        y +
        " Q " +
        ((x + X) / 2 + (Y - y) * 0.09) +
        " " +
        ((y + Y) / 2 - lift) +
        " " +
        X +
        " " +
        Y;
      const color = night ? "#ffb34c" : active ? "#8c300b" : ORANGE;
      paths.push(`<g fill="none" stroke-linecap="round" opacity="${opacity}">
       <path d="${d}" stroke="${night ? "#342344" : "#fffcec"}" stroke-width="${active ? 7 : 5}" opacity=".88"/>
       <path d="${d}" stroke="${color}" stroke-dasharray="8 5" stroke-width="${active ? 4 : 2.9}"/>
       ${reduce.matches ? "" : '<circle r="4" stroke="' + color + '" fill="white" stroke-width="2"><animateMotion path="' + d + '" begin="-' + (i + 0.5) + 's" dur="' + (3 + length / 120) + 's" repeatCount="indefinite"/></circle>'}
       </g>`);
    }
    svg.innerHTML = paths.join("");
    const used = [...positions.values()].map(([x, y]) => ({
      x: x - 10,
      y: y - 10,
      w: 20,
      h: 20,
    }));
    const right = small ? 53 : 66;
    used.push({ x: width - right, y: 0, w: right, h: small ? 193 : 199 });
    used.push({ x: 0, y: 0, w: 227, h: small ? 73 : 78 });
    used.push({ x: 0, y: height - 54, w: 268, h: 65 });

    used.push({ x: width - 161, y: height - 63, w: 161, h: 63 });
    used.push({ x: 174, y: 0, w: 66, h: 74 });
    if (featured >= 0)
      used.push({ x: 0, y: height - playerHeight, w: width, h: playerHeight });
    const priority = (n) =>
      n.name === selected ||
      (featured >= 0 &&
        [routes[featured].from, routes[featured].to].includes(n.name));
    const sorted = [...nodes].sort(
      (a, b) =>
        Number(priority(b)) - Number(priority(a)) ||
        Number(b.hub) - Number(a.hub),
    );
    for (const n of sorted) {
      const [x, y] = positions.get(n.name),
        button = n.button;
      const active =
        featured >= 0
          ? [routes[featured].from, routes[featured].to].includes(n.name)
          : selected === n.name;
      const maxWidth = small ? 126 : 155;
      const text = button.querySelector("span");
      text.style.fontSize = (width < 340 ? 11 : small ? 12 : 13) + "px";
      text.style.padding = small ? "5px 6px" : "6px 9px";
      text.style.maxWidth = maxWidth + "px";
      const w = text.offsetWidth,
        h = text.offsetHeight;
      let left, top;
      for (let Y of [y - h - 20, y + 17, y - h - 45, y + 42, y - h - 72]) {
        if (Y < 2 || Y + h >= height) continue;
        for (let offset of [0, 8, -8, 16, -16, 24, -24, 32, -32]) {
          let L = clamp(x - w / 2 + offset, 5, width - w - 5);
          if (
            used.every(
              (box) =>
                box.x > L + w + 3 ||
                box.x + box.w < L - 3 ||
                box.y > Y + h + 2 ||
                box.y + box.h < Y - 2,
            )
          ) {
            left = L;
            top = Y;
            break;
          }
        }
        if (top != null) break;
      }
      left ??= clamp(x - w / 2, 5, width - w - 5);

      text.style.visibility = top == null && !active ? "hidden" : "visible";
      top ??= y - h - 20;
      if (text.style.visibility === "visible")
        used.push({ x: left, y: top, w, h });
      text.style.left = left - x + 15 + "px";
      text.style.top = top - y + 15 + "px";
      button.style.transform =
        "translate3d(" + (x - 15) + "px," + (y - 15) + "px,0)";
      button.style.zIndex = active ? 2 : 1;
      button.style.opacity =
        selected &&
        !active &&
        !routes.some(
          (r) =>
            (r.from === selected && r.to === n.name) ||
            (r.to === selected && r.from === n.name),
        )
          ? 0.65
          : 1;
      button.setAttribute("aria-pressed", String(active));
      text.style.background = active ? (n.hub ? ORANGE : PINE) : "#fffdf5";
      text.style.color = active ? "white" : "#242920";
      button.style.visibility =
        x < -8 || x > width + 8 || y < -8 || y > height + 8
          ? "hidden"
          : "visible";
      if (button.style.visibility === "hidden")
        text.style.visibility = "hidden";
    }
  }
  const listen = new AbortController();
  const on = (event, cb) =>
    root.addEventListener(event, cb, { signal: listen.signal });
  const reset = () => {
    Object.assign(view, initial);
    selected = undefined;
    schedule();
  };
  const zoom = (factor) => {
    view.zoom = clamp(view.zoom * factor, 0.8, 3);
    schedule(true);
  };
  const focus = (name) => {
    const p = targets.get(name);
    if (p) {
      view.cx = p.x;
      view.cz = p.z;
      view.zoom = Math.max(view.zoom, 1.4);
      selected = name;
      schedule();
    } else reset();
  };
  on("pointerdown", (e) => {
    if (e.target.closest("button") || !e.isPrimary) return;
    drag = {
      x: e.clientX,
      y: e.clientY,
      pan: e.shiftKey || e.button === 2,
      ...view,
    };
    root.setPointerCapture(e.pointerId);
    root.style.cursor = "grabbing";
  });
  on("pointermove", (e) => {
    if (!drag || !e.isPrimary) return;
    let dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (drag.pan) {
      dy /= sin(view.pitch);
      view.cx = clamp(
        drag.cx - (dx * cos(view.yaw) + dy * sin(view.yaw)) / view.scale,
        -17,
        17,
      );
      view.cz = clamp(
        drag.cz - (-dx * sin(view.yaw) + dy * cos(view.yaw)) / view.scale,
        -17,
        17,
      );
    } else {
      view.yaw = drag.yaw - dx * 0.006;
      view.pitch = clamp(drag.pitch + dy * 0.005, 0.56, 1.46);
    }
    schedule(true);
  });
  on("lostpointercapture", () => {
    drag = null;
    root.style.cursor = "grab";
  });
  on("contextmenu", (e) => e.preventDefault());
  on("dblclick", (e) => {
    if (!e.target.closest("button")) reset();
  });
  on("wheel", (e) => {
    if (e.ctrlKey || e.shiftKey) {
      e.preventDefault();
      zoom(Math.exp(-e.deltaY * 0.002));
    }
  });
  root.tabIndex = 0;
  root.setAttribute("role", "group");
  root.setAttribute(
    "aria-label",
    "3D district. Use arrow keys to rotate, plus and minus to zoom, Home to recenter.",
  );
  on("keydown", (e) => {
    if (e.target !== root) return;
    if (e.key === "Home") reset();
    else if (e.key === "ArrowLeft") view.yaw -= 0.15;
    else if (e.key === "ArrowRight") view.yaw += 0.15;
    else if (e.key === "ArrowDown")
      view.pitch = clamp(view.pitch - 0.1, 0.56, 1.46);
    else if (e.key === "ArrowUp")
      view.pitch = clamp(view.pitch + 0.1, 0.56, 1.46);
    else if (e.key === "+" || e.key === "=") zoom(1.2);
    else if (e.key === "-") zoom(1 / 1.2);
    else return;
    e.preventDefault();
    schedule(true);
  });
  const observer = new ResizeObserver(() => schedule());
  observer.observe(root);
  return {
    lighting,
    feature(i) {
      featured = i;
      selected = undefined;
      schedule();
    },
    update(points, lanes) {
      featured = -1;
      if (
        nodes.length &&
        (points.length !== nodes.length ||
          nodes.some(
            (n, i) =>
              n.name !== points[i].name ||
              n.lat !== points[i].lat ||
              n.lon !== points[i].lon,
          ))
      )
        reset();
      selected = undefined;
      labels.replaceChildren();
      routes = lanes;
      nodes = points.map((n) => {
        const button = document.createElement("button"),
          color = n.units === 0 ? "#777" : n.hub ? ORANGE : PINE;
        button.type = "button";
        button.title = n.name + " · " + n.units + " kg";
        button.style.cssText =
          "pointer-events:auto;position:absolute;left:0;top:0;width:30px;height:30px;min-width:0;min-height:0;display:grid;place-items:center;cursor:pointer;overflow:visible;background:none;padding:0;border:none;box-shadow:none;border-radius:50%;font-family:inherit;transition:none";
        button.innerHTML = `<i style="display:block;width:13px;height:13px;border-radius:100%;box-sizing:content-box;background:${color};border:3px solid #fffdf5;box-shadow:0 2px 7px #39220959,0 0 0 6px ${color}42"></i><span style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;position:absolute;box-sizing:border-box;padding:6px 9px;border-radius:7px;font-size:13px;text-transform:none;letter-spacing:0;font-weight:730;line-height:1.15;box-shadow:0 2px 6px #2515052b;border-left:4px solid ${color}"></span>`;
        button.querySelector("span").textContent =
          n.name + (n.units === 0 ? " · closed" : "");
        button.setAttribute(
          "aria-label",
          n.name +
            ", " +
            (n.hub ? "donor" : "recipient") +
            ", " +
            n.units +
            " kg",
        );
        button.onclick = () => {
          selected = selected === n.name ? undefined : n.name;
          schedule();
          onSelect(n.name);
        };
        labels.append(button);
        return { ...n, button };
      });
      schedule();
    },
    reset,
    zoom,
    focus,
    dispose() {
      disposed = true;
      observer.disconnect();
      listen.abort();
      clearTimeout(debounce);
      cancelAnimationFrame(frame);
      gpu.dispose();
      root.remove();
    },
  };
}
