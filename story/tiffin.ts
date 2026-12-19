import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { composite, cloth, metalPool } from "./optics";
const PI = Math.PI,
  TAU = 2 * PI;
export const clamp = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (a: number, b: number, x: number) => {
  const k = clamp((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
// The 20H studio approach. Bake softboxes once instead of fetching a panorama.
function studio(renderer: T.WebGLRenderer) {
  const room = new T.Scene();
  room.background = new T.Color("#a8aba3");
  const boxes: [number, number, number, number, number, string, number][] = [
    [-4, 2, 5, 3, 10, "#fff7e6", 3.5],
    [4, 2, 3, 1.8, 8, "#fcfeff", 2.2],
    [1, 0, 6, 2, 9, "#2e3027", 0.24],
    [0, 7, 0, 10, 8, "#fffcfa", 2],
    [0, -6, 0, 11, 10, "#fff7e3", 0.68],
    [2, 1, -5, 6, 8, "#fbffd9", 3],
    [-6, -1, 1, 2, 10, "#101c13", 0.25],
    [6, -1, 0, 3, 9, "#2e201b", 0.28],
    [-3, 1, -5, 1, 7, "#462914", 0.3],
  ];
  for (const [x, y, z, w, h, color, power] of boxes) {
    const light = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({
        color: new T.Color(color).multiplyScalar(power),
        side: T.DoubleSide,
      }),
    );
    light.position.set(x, y, z);
    light.lookAt(0, 0, 0);
    room.add(light);
  }
  const gen = new T.PMREMGenerator(renderer);
  const env = gen.fromScene(room, 0, 0.1, 30, { size: 128 });
  gen.dispose();
  room.children.forEach((c) => {
    const obj = c as T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;
    obj.geometry.dispose();
    obj.material.dispose();
  });
  return env;
}
function brand() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 352;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#123e30";
  ctx.font = "600 225px Newsreader, Georgia";
  ctx.textAlign = "center";
  ctx.fillText("Relay", 576, 235);
  ctx.fillStyle = "#d34e24";
  ctx.save();
  ctx.translate(120, 84);
  ctx.scale(3.6, 3.6);
  ctx.fill(
    new Path2D(
      "M2 24Q2 3 24 3v21H2zm23 0Q25 3 46 3q0 21-21 21zM2 26h44Q44 45 24 45T2 26Z",
    ),
  );
  ctx.restore();
  const texture = new T.CanvasTexture(c);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function createTiffin(canvas: HTMLCanvasElement, redraw: () => void) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: false,
    powerPreference: "low-power",
  });
  renderer.setClearColor(0, 0);
  const env = studio(renderer),
    scene = new T.Scene(),
    camera = new T.OrthographicCamera(-3, 3, 3, -3, 0.1, 30);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.63;
  camera.position.z = 9;
  const target = new T.WebGLRenderTarget(1, 1, { samples: 2 });
  const model = new T.Group();
  scene.add(model);
  const key = new T.DirectionalLight(0xfff0da, 1.65);
  key.position.set(-4, 6, 3);
  scene.add(key);
  const rim = new T.DirectionalLight(0xe4f8ff, 0.7);
  rim.position.set(4, 2, -4);
  scene.add(rim);
  const steel = new T.MeshStandardMaterial({
    metalness: 0.98,
    roughness: 0.16,
    color: "#f4f4ee",
  });
  const dark = new T.MeshStandardMaterial({
    metalness: 0.62,
    roughness: 0.34,
    color: "#25312b",
  });
  const grip = new T.MeshStandardMaterial({
    metalness: 0.13,
    roughness: 0.42,
    color: "#20392e",
  });
  const enamel = ["#155847", "#fff0cf", "#e76532"].map(
    (color) =>
      new T.MeshPhysicalMaterial({
        color,
        metalness: 0.09,
        roughness: 0.33,
        clearcoat: 0.67,
        clearcoatRoughness: 0.21,
      }),
  );
  function mesh<G extends T.BufferGeometry, M extends T.Material>(
    parent: T.Object3D,
    geometry: G,
    mat: M,
    x = 0,
    y = 0,
    z = 0,
  ) {
    const m = new T.Mesh(geometry, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }
  const round = (
    parent: T.Object3D,
    mat: T.Material,
    w: number,
    h: number,
    d: number,
    r: number,
    x: number,
    y: number,
    z: number,
  ) => mesh(parent, new RoundedBoxGeometry(w, h, d, 4, r), mat, x, y, z);
  function lathe(parent: T.Object3D, mat: T.Material, points: number[][]) {
    return mesh(
      parent,
      new T.LatheGeometry(
        points.map(([x, y]) => new T.Vector2(x, y)),
        112,
      ),
      mat,
    );
  }
  const ring = (
    parent: T.Object3D,
    r: number,
    y: number,
    size: number,
    mat: T.Material = steel,
  ) => {
    const m = mesh(parent, new T.TorusGeometry(r, size, 12, 112), mat, 0, y);
    m.rotation.x = PI / 2;
    return m;
  };
  const atlas = new T.TextureLoader().load("/story/meal.webp", () => {
    for (const t of dishes) {
      t.image = atlas.image;
      t.needsUpdate = true;
    }
    redraw();
  });
  atlas.colorSpace = T.SRGBColorSpace;
  const dishes: T.Texture[] = [];
  const tiers = enamel.map((paint, i) => {
    const group = new T.Group();
    model.add(group);
    // Spun enamel shell, rolled lip, recessed base and inner steel liner
    lathe(group, paint, [
      [0, -0.47],
      [1.09, -0.47],
      [1.18, -0.459],
      [1.235, -0.425],
      [1.273, -0.37],
      [1.29, -0.28],
      [1.29, 0.29],
      [1.28, 0.35],
      [1.246, 0.375],
      [1.19, 0.38],
    ]);
    lathe(group, steel, [
      [1.22, 0.32],
      [1.32, 0.346],
      [1.335, 0.37],
      [1.335, 0.435],
      [1.326, 0.455],
      [1.304, 0.466],
      [1.252, 0.466],
      [1.23, 0.44],
      [1.22, 0.39],
      [1.21, -0.22],
      [1.15, -0.35],
      [0, -0.35],
    ]);
    ring(group, 1.314, 0.353, 0.02);
    ring(group, 1.308, 0.452, 0.022);
    ring(group, 1.225, -0.415, 0.026);
    ring(group, 1.239, 0.464, 0.017, dark);
    const food = new T.Texture();
    food.colorSpace = T.SRGBColorSpace;
    food.repeat.set(0.49, 0.49);
    food.offset.set(i === 1 ? 0.505 : 0.005, i === 0 ? 0.005 : 0.505);
    food.anisotropy = 4;
    dishes.push(food);
    const surface = mesh(
      group,
      new T.CircleGeometry(1.219, 96),
      new T.MeshBasicMaterial({ map: food }),
      0,
      0.34,
    );
    surface.rotation.x = -PI / 2;
    for (const side of [-1, 1]) {
      const lock = new T.Group();
      lock.rotation.y = side * 1.34;
      group.add(lock);
      round(lock, steel, 0.285, 0.26, 0.09, 0.041, 0, 0.19, 1.29);
      round(lock, dark, 0.15, 0.32, 0.09, 0.027, 0, 0.295, 1.342);
      round(lock, steel, 0.206, 0.355, 0.079, 0.03, 0, 0.297, 1.39);
      round(lock, steel, 0.31, 0.07, 0.12, 0.034, 0, 0.115, 1.403);
      for (const a of [-1, 1])
        mesh(
          lock,
          new T.SphereGeometry(0.03, 12, 10),
          steel,
          0.109 * a,
          0.21,
          1.34,
        );
    }
    return group;
  });
  const logo = brand();
  mesh(
    tiers[1],
    new T.CylinderGeometry(1.293, 1.293, 0.655, 84, 1, true, -0.8, 1.6),
    new T.MeshBasicMaterial({
      map: logo,
      transparent: true,
      depthWrite: false,
    }),
    0,
    -0.024,
  );
  const lid = new T.Group();
  model.add(lid);
  lathe(lid, steel, [
    [0, -0.06],
    [1.24, -0.06],
    [1.32, -0.04],
    [1.339, 0],
    [1.338, 0.079],
    [1.32, 0.095],
    [0, 0.095],
  ]);
  lathe(lid, enamel[2], [
    [1.31, 0.088],
    [1.295, 0.135],
    [1.25, 0.19],
    [1.17, 0.226],
    [1.11, 0.246],
    [0.98, 0.25],
    [0.95, 0.231],
    [0, 0.231],
  ]);
  ring(lid, 1.322, 0.08, 0.016);
  ring(lid, 1.01, 0.25, 0.012, enamel[2]);
  const handle = new T.Group();
  lid.add(handle);
  for (const s of [-1, 1]) {
    round(handle, steel, 0.3, 0.054, 0.31, 0.026, 0.643 * s, 0.249, 0);
    round(handle, steel, 0.105, 0.365, 0.183, 0.052, 0.647 * s, 0.435, 0);
    round(handle, steel, 0.31, 0.107, 0.18, 0.047, 0.544 * s, 0.609, 0);
    mesh(
      handle,
      new T.SphereGeometry(0.06, 20, 16),
      steel,
      0.647 * s,
      0.33,
      0.083,
    );
  }
  round(handle, grip, 0.99, 0.184, 0.246, 0.082, 0, 0.613, 0);
  for (const side of [-1, 1])
    round(handle, steel, 0.047, 0.166, 0.223, 0.023, 0.48 * side, 0.613, 0);
  const pool = metalPool();
  scene.add(pool);
  const napkin = cloth();
  scene.add(napkin);
  const pass = composite(target.texture, atlas);
  let aspect = 1,
    disposed = false;
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    aspect = w / h;
    const ratio = Math.min(devicePixelRatio, 1.6, Math.sqrt(1550000 / (w * h)));
    renderer.setSize(Math.round(w * ratio), Math.round(h * ratio), false);
    target.setSize(canvas.width, canvas.height);
    camera.left = -3 * aspect;
    camera.right = 3 * aspect;
    camera.updateProjectionMatrix();
    pass.material.uniforms.aspect.value = aspect;
  }
  const original = enamel.map((m) => m.color.clone()),
    chrome = new T.Color("#e3e5e5");
  let oldLook = -1;
  const finishes = [
    ["#165546", "#fff0cf", "#e7602b"],
    ["#25445d", "#eef2e8", "#85bccc"],
    ["#334324", "#fbefd4", "#94a465"],
    ["#721d27", "#f4dfc9", "#a43e45"],
  ];
  function render(
    p: number,
    time: number,
    turn: number,
    over: number,
    vertical: number,
    look: number,
    intro: number,
  ) {
    if (disposed || renderer.getContext().isContextLost()) return;
    if (look !== oldLook) {
      enamel.forEach((_, i) => original[i].set(finishes[look][i]));
      oldLook = look;
    }
    const open =
      smooth(0.145, 0.24, p) -
      smooth(0.263, 0.334, p) +
      smooth(0.635, 0.758, p) -
      smooth(0.846, 0.909, p);
    const inspect = smooth(0.69, 0.77, p) - smooth(0.83, 0.906, p);
    const melt = 1 - intro + intro * smooth(0.9, 0.99, p);
    const shine = smooth(0.242, 0.32, p) - smooth(0.42, 0.52, p);
    const size = Math.min(1, aspect * 1.34);
    const scale = size * (1.08 - 0.35 * open + 0.16 * inspect);
    model.scale.set(scale, scale * Math.max(0.012, 1 - melt), scale);
    model.rotation.order = "ZXY";
    model.rotation.x = 0.275 + 0.38 * open + 0.83 * inspect + vertical * 0.085;
    model.rotation.y =
      turn -
      0.18 +
      0.15 * over +
      0.5 * Math.sin(PI * clamp(p / 0.1)) +
      smooth(0.265, 0.405, p) * TAU +
      0.41 * Math.sin(PI * open);
    model.rotation.z =
      0.112 - 0.19 * open + 0.022 * Math.sin(time * 1.12) + 0.028 * over;
    model.position.y =
      0.02 + 0.048 * Math.sin(time * 1.27) - 1.95 * melt - 0.1 * open;
    model.visible = melt < 0.996;
    const lift = 0.92 + open * 1.005;
    tiers.forEach((g, i) => {
      g.position.y = (i - 1) * lift - 0.12 - 0.25 * open;
      g.position.x = (i - 1) * open * 0.18;
      g.rotation.y = (i - 1) * open * 0.23;
      const k = clamp(shine * 2.6 - i * 0.8);
      enamel[i].metalness = 0.08 + 0.89 * k;
      enamel[i].roughness = 0.32 - 0.197 * k;
      enamel[i].color.copy(original[i]).lerp(chrome, k);
    });
    lid.position.y = 1.27 + open * 1.9;
    lid.position.x = open * 0.4;
    lid.rotation.z = open * -0.28;
    pool.position.set(0, -2.12, -3);
    pool.scale.setScalar(size * (1.08 + 0.16 * melt));
    pool.material.uniforms.time.value = time;
    pool.material.uniforms.amplitude.value = melt + 0.32 * shine;
    napkin.visible = p > 0.082 && p < 0.18;
    napkin.material.uniforms.peel.value = clamp((p - 0.082) / 0.098);
    napkin.material.uniforms.clock.value = time;
    napkin.material.uniforms.cursor.value.set(
      over * 0.5 + 0.5,
      0.5 - vertical * 0.5,
    );
    const u = pass.material.uniforms;
    u.progress.value = p;
    u.time.value = time;
    u.pointer.value.set(over, vertical);
    u.shine.value = shine;
    u.turn.value = turn;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(pass, camera);
  }
  resize();
  return {
    resize,
    render,
    dispose() {
      disposed = true;
      const mats = new Set<T.Material>();
      [scene, pass].forEach((obj) =>
        obj.traverse((o) => {
          if (o instanceof T.Mesh) {
            o.geometry.dispose();
            mats.add(o.material);
          }
        }),
      );
      mats.forEach((m) => m.dispose());
      [atlas, ...dishes, logo, env, target].forEach((t) => t.dispose());
      renderer.dispose();
    },
  };
}
