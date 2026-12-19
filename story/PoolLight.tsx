import { useEffect, useRef } from "react";
// Orzoni Pool light, supplied GLSL. All coordinates are local to this canvas.
const fragment = `#version 300 es
precision highp float;
uniform vec2 uSize;     // canvas size in pixels
uniform float uTime;    // seconds
uniform vec2 uPointer;  // eased pointer, 0 to 1, y up
out vec4 color;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + 17.7)); }

// Distance to the edge between the two nearest drifting points: thin and bright where light gathers.
float net(vec2 p) {
  vec2 cell = floor(p), f = fract(p);
  float a = 8.0, b = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(x, y), h = hash2(cell + o);
    float d = length(o + 0.5 + 0.42 * sin(uTime * 0.55 + 6.283 * h) - f);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return pow(1.0 - clamp(b - a, 0.0, 1.0), 14.0);
}

float surface(vec2 p) {
  vec2 m = (uPointer - 0.5) * vec2(uSize.x / uSize.y, 1.0);
  float d = length(p - m);
  float ring = sin(d * 46.0 - uTime * 5.0) * exp(-d * 7.0) * 0.11;
  return noise(p * 3.2 + uTime * 0.25) + noise(p * 6.1 - uTime * 0.21) * 0.5 + ring;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec2 p = vec2((uv.x - 0.5) * uSize.x / uSize.y, uv.y - 0.5);
  float e = 0.01, h = surface(p);
  vec2 slope = vec2(surface(p + vec2(e, 0)) - h, surface(p + vec2(0, e)) - h) / e;
  vec2 q = p + slope * 0.012;

  vec2 tile = q * 9.0;
  vec2 inTile = abs(fract(tile) - 0.5);
  float grout = smoothstep(0.462, 0.490, max(inTile.x, inTile.y));
  float glaze = hash(floor(tile)) * 0.07 + noise(tile * 2.0) * 0.04;
  vec3 col = mix(vec3(0.04, 0.44, 0.60), vec3(0.12, 0.60, 0.70), uv.y) + glaze;
  col = mix(col, vec3(0.50, 0.82, 0.85), grout * 0.50);

  vec2 warp = vec2(noise(q * 4.0 + uTime * 0.2), noise(q * 4.0 + 9.0 - uTime * 0.17)) * 0.5;
  float light = net(q * 4.6 + warp) * 0.85 + net(q * 8.3 - warp + 4.0) * 0.35;
  col += vec3(0.90, 1.0, 0.84) * light * 0.52;
  col *= 0.96 + slope.y * 0.020;
  color = vec4(col, 1.0);
}`;
export default function PoolLight({
  className = "h-dvh w-full",
  speed = 1,
}: {
  className?: string;
  speed?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!,
      gl = canvas.getContext("webgl2", {
        antialias: false,
        alpha: true,
        preserveDrawingBuffer: true,
      });
    if (!gl) return;
    const program = gl.createProgram();
    if (!program) return;
    function compile(type: number, source: string) {
      const s = gl!.createShader(type);
      if (!s) return false;
      gl!.shaderSource(s, source);
      gl!.compileShader(s);
      const ok = gl!.getShaderParameter(s, gl!.COMPILE_STATUS);
      if (ok) gl!.attachShader(program!, s);
      gl!.deleteShader(s);
      return ok;
    }
    if (
      !compile(
        gl.VERTEX_SHADER,
        `#version 300 es
void main(){gl_Position=vec4(float((gl_VertexID<<1)&2)*2.-1.,float(gl_VertexID&2)*2.-1.,0.,1.);}`,
      ) ||
      !compile(gl.FRAGMENT_SHADER, fragment)
    ) {
      gl.deleteProgram(program);
      return;
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return;
    }
    gl.useProgram(program);
    const size = gl.getUniformLocation(program, "uSize"),
      time = gl.getUniformLocation(program, "uTime"),
      pointer = gl.getUniformLocation(program, "uPointer");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false,
      id = 0,
      t = 12,
      last = 0,
      x = 0.5,
      y = 0.5,
      tx = x,
      ty = y;
    function draw(now: number) {
      id = 0;
      if (!visible || document.hidden) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      if (reduced.matches || speed === 0) {
        t = 12;
        x = y = 0.5;
      } else {
        t += dt * speed;
        const a = 1 - Math.exp(-4 * dt);
        x += (tx - x) * a;
        y += (ty - y) * a;
      }
      gl!.viewport(0, 0, canvas.width, canvas.height);
      gl!.uniform2f(size, canvas.width, canvas.height);
      gl!.uniform1f(time, t);
      gl!.uniform2f(pointer, x, y);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
      if (!reduced.matches && speed !== 0) id = requestAnimationFrame(draw);
    }
    function sync() {
      cancelAnimationFrame(id);
      last = 0;
      if (visible && !document.hidden) id = requestAnimationFrame(draw);
    }
    const resize = new ResizeObserver(() => {
      const d = Math.min(devicePixelRatio, 1.5);
      canvas.width = Math.round(canvas.clientWidth * d);
      canvas.height = Math.round(canvas.clientHeight * d);
      sync();
    });
    const observer = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      sync();
    });
    const move = (e: PointerEvent) => {
      if (!visible || reduced.matches || speed === 0) return;
      const b = canvas.getBoundingClientRect(),
        c = (v: number) => Math.max(0, Math.min(1, v));
      tx = c((e.clientX - b.left) / b.width);
      ty = c(1 - (e.clientY - b.top) / b.height);
    };
    resize.observe(canvas);
    observer.observe(canvas);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("pointermove", move);
    reduced.addEventListener("change", sync);
    return () => {
      cancelAnimationFrame(id);
      resize.disconnect();
      observer.disconnect();
      window.removeEventListener("pointermove", move);
      document.removeEventListener("visibilitychange", sync);
      reduced.removeEventListener("change", sync);
      gl.deleteProgram(program);
    };
  }, [speed]);
  return (
    <div
      aria-hidden="true"
      className={className}
      style={{ background: "#3fb3c4", pointerEvents: "none" }}
    >
      <canvas
        ref={ref}
        style={{ display: "block", width: "100%", height: "100%" }}
      />
    </div>
  );
}
