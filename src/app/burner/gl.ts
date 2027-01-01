import baseUrl from "./base.webp";
import glowUrl from "./glow.webp";

type Row = readonly number[];
/** From the burner's own space, in centimetres, to the picture. Written by the program that rendered it. */
const CAMERA: [Row, Row, Row] = [
  [4.22222, 0, 0, 0],
  [0, 3.91034, 4.04993, -4.07789],
  [0, 0.719395, -0.694601, 62.6946],
];
export const ASPECT = 1600 / 1200;

const at = (row: Row, x: number, y: number, z: number): number =>
  (row[0] ?? 0) * x + (row[1] ?? 0) * y + (row[2] ?? 0) * z + (row[3] ?? 0);

/** Where a point around the burner falls in the picture, from 0 to 1, left to right and top to bottom. */
export function place(angle: number, radius: number, height: number): { x: number; y: number } {
  const [px, py, pw] = CAMERA;
  const [x, y] = [radius * Math.cos(angle), radius * Math.sin(angle)];
  const w = at(pw, x, y, height);
  return { x: (at(px, x, y, height) / w + 1) / 2, y: 1 - (at(py, x, y, height) / w + 1) / 2 };
}

/** The picture back to a flat level of the burner: the inverse of the camera for one height, by columns for WebGL. */
function toPlane(z: number): number[] {
  const m = CAMERA.map((r) => [r[0] ?? 0, r[1] ?? 0, (r[2] ?? 0) * z + (r[3] ?? 0)]);
  const [a, b, c, d, e, f, g, h, i] = m.flat() as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  const rows = [
    e * i - f * h,
    c * h - b * i,
    b * f - c * e,
    f * g - d * i,
    a * i - c * g,
    c * d - a * f,
    d * h - e * g,
    b * g - a * h,
    a * e - b * d,
  ];
  return [0, 3, 6, 1, 4, 7, 2, 5, 8].map((k) => (rows[k] ?? 0) / det);
}

const SCENE_V = `#version 300 es
in vec2 corner; out vec2 uv;
void main() { uv = corner * .5 + .5; gl_Position = vec4(corner, 0, 1); }`;
const SCENE_F = `#version 300 es
precision highp float;
in vec2 uv; out vec4 color;
uniform sampler2D base, glow, lit; uniform mat3 plane; uniform float time;
void main() {
  vec3 p = plane * vec3(uv * 2. - 1., 1.); p.xy /= p.z;
  float around = atan(p.y, p.x) / 6.2831853 + .5;
  float flames = texture(lit, vec2(around, .5)).r;
  vec2 t = vec2(uv.x, 1. - uv.y);
  vec3 light = texture(glow, t).rgb * flames * (.62 + .04 * sin(time * 9.) * sin(time * 5.3));
  vec3 c = texture(base, t).rgb * .8; c += light * (1. - c * .75);
  // The edges melt into the page.
  vec2 e = abs(uv - .5) * 2.;
  float mask = smoothstep(1., .62, e.x) * smoothstep(1., .7, e.y);
  color = vec4(c * mask, mask);
}`;
const FLAME_V = `#version 300 es
in vec2 strip; in vec3 flame; // along, side; angle, lit, seed
uniform mat4x3 camera; uniform float time, wide, tall; out vec2 at; out float lit, seed, back;
vec2 project(vec3 p) { vec3 h = camera * vec4(p, 1.); return h.xy / h.z; }
vec3 path(float t) {
  float sway = sin(time * 3.1 + flame.z * 40.) * .05 + sin(time * 7.7 + flame.z * 90.) * .03;
  float a = flame.x + sway * t * t * .5, h = (.2 + .8 * flame.y) * tall * (.93 + .07 * sin(time * 11. + flame.z * 70.));
  float r = 4.78 + 1.15 * (1. - pow(1. - t, 1.5));
  return vec3(cos(a) * r, sin(a) * r, 1.3 + 3.5 * h * t);
}
void main() {
  // The width is laid across the whole flame as much as across this part of it, so that one seen from its end doesn't fold.
  float t = strip.x; vec2 p = project(path(t)), n = (project(path(t + .02)) - p) * 50. + (project(path(1.)) - project(path(0.))) * 1.5;
  n.y /= ${ASPECT.toFixed(6)}; n = normalize(vec2(-n.y, n.x)); n.y *= ${ASPECT.toFixed(6)};
  at = strip; lit = flame.y; seed = flame.z; back = smoothstep(-.05, .1, sin(flame.x));
  gl_Position = vec4(p + n * strip.y * wide * (.55 + .45 * flame.y), 0, 1);
}`;
const FLAME_F = `#version 300 es
precision highp float;
in vec2 at; in float lit, seed, back; out vec4 color;
uniform mat3 cap; uniform vec2 size; uniform float time;
void main() {
  // A flame behind the cap is hidden by it.
  vec3 q = cap * vec3(gl_FragCoord.xy / size * 2. - 1., 1.); q.xy /= q.z;
  float seen = mix(1., smoothstep(4.9, 5.03, length(q.xy)), back);
  float t = at.x, s = at.y + sin(t * 9. - time * 8. + seed * 50.) * .1 * t * t;
  float w = 1.42 * pow(t + .02, .42) * pow(max(1. - t, 0.), .8), d = abs(s) / max(w, .001);
  float mantle = smoothstep(1., .72, d) * (.34 + .66 * smoothstep(.25, .9, d)) * pow(max(1. - t, 0.), .55);
  float k = .46, wi = .62 * pow(max(1. - t / k, 0.), .7) * (.55 + .45 * smoothstep(0., .12, t)), di = abs(s) / max(wi, .001);
  float cone = t < k ? smoothstep(1., .55, di) * (.55 + .45 * smoothstep(.1, .85, di)) : 0.;
  vec3 c = mantle * mix(vec3(.05, .24, 1.), vec3(.3, .2, .85), smoothstep(.45, 1., t)) * .95;
  c += cone * vec3(.42, .86, 1.) * 1.15;
  c += vec3(.95, .45, .2) * mantle * smoothstep(.72, 1., t) * .12;
  color = vec4(c * seen * smoothstep(0., .3, lit) * smoothstep(0., .03, t), 0.);
}`;

export interface Flame {
  /** In radians, from the right, against the clock. */
  angle: number;
  /** From 0, out, to 1, full. */
  lit: number;
}
export interface Burner {
  show(flames: Flame[], wide: number): void;
  stop(): void;
}

function program(gl: WebGL2RenderingContext, v: string, f: string): WebGLProgram {
  const p = gl.createProgram();
  for (const [type, text] of [
    [gl.VERTEX_SHADER, v],
    [gl.FRAGMENT_SHADER, f],
  ] as const) {
    const s = gl.createShader(type);
    if (!s) throw new Error("No shader");
    gl.shaderSource(s, text);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("The flames don't link");
  return p;
}
async function picture(url: string): Promise<HTMLImageElement> {
  const i = new Image();
  i.src = url;
  await i.decode();
  return i;
}

const AROUND = 90;
const PARTS = 14;

/** Draws the burner on a canvas. Without WebGL it throws, and the page keeps the still picture. */
export async function burner(canvas: HTMLCanvasElement, calm: boolean): Promise<Burner> {
  const gl = canvas.getContext("webgl2", { premultipliedAlpha: true, antialias: true });
  if (!gl) throw new Error("No WebGL");
  const [scene, fire, ...pictures] = [
    program(gl, SCENE_V, SCENE_F),
    program(gl, FLAME_V, FLAME_F),
    await picture(baseUrl),
    await picture(glowUrl),
  ];
  const texture = (unit: number) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };
  pictures.forEach((p, unit) => {
    texture(unit);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, p);
  });
  texture(2);

  const attribute = (p: WebGLProgram, name: string, size: number, data: Float32Array | null, each = 0) => {
    const where = gl.getAttribLocation(p, name);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(where);
    gl.vertexAttribPointer(where, size, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(where, each);
    return buffer;
  };
  const [sceneShape, fireShape] = [gl.createVertexArray(), gl.createVertexArray()];
  gl.bindVertexArray(sceneShape);
  attribute(scene, "corner", 2, new Float32Array([-1, -1, 3, -1, -1, 3]));
  gl.bindVertexArray(fireShape);
  const strip = Array.from({ length: PARTS * 2 }, (_, i) => [(i >> 1) / (PARTS - 1), i % 2 ? 1 : -1]).flat();
  attribute(fire, "strip", 2, new Float32Array(strip));
  const instances = attribute(fire, "flame", 3, null, 1);
  const set = (p: WebGLProgram, name: string) => gl.getUniformLocation(p, name);

  gl.useProgram(scene);
  ["base", "glow", "lit"].forEach((n, i) => gl.uniform1i(set(scene, n), i));
  gl.uniformMatrix3fv(set(scene, "plane"), false, toPlane(0.3));
  gl.useProgram(fire);
  gl.uniformMatrix3fv(set(fire, "cap"), false, toPlane(1.95));
  gl.uniformMatrix4x3fv(
    set(fire, "camera"),
    false,
    [0, 1, 2, 3].flatMap((c) => CAMERA.map((r) => r[c] ?? 0)),
  );
  const [sceneTime, fireTime, size, width, height] = [
    set(scene, "time"),
    set(fire, "time"),
    set(fire, "size"),
    set(fire, "wide"),
    set(fire, "tall"),
  ];

  let flames: (Flame & { now: number; after: number })[] = [];
  let wide = 0.05;
  let wideNow = 0;
  let frame = 0;
  let last = 0;
  let dirty = true;

  const draw = (ms: number) => {
    frame = 0;
    const dt = Math.min(0.05, (ms - last) / 1000);
    last = ms;
    const time = calm ? 1.7 : ms / 1000;
    const scale = Math.min(2, devicePixelRatio);
    const [w, h] = [Math.round(canvas.clientWidth * scale), Math.round(canvas.clientHeight * scale)];
    if (w === 0) return;
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    let moving = false;
    for (const f of flames) {
      const to = f.lit;
      if (f.now === to) continue;
      if ((f.after -= dt) > 0 && !calm) moving = true;
      else {
        f.now = calm ? to : to > f.now ? Math.min(to, f.now + dt * 5) : Math.max(to, f.now - dt * 4);
        if (f.now !== to) moving = true;
        dirty = true;
      }
    }
    if (wideNow === 0 || calm) wideNow = wide;
    else if (Math.abs(wide - wideNow) > 0.0002) {
      wideNow += (wide - wideNow) * Math.min(1, dt * 4);
      moving = true;
    }
    if (dirty) {
      const light = new Uint8Array(AROUND);
      for (let i = 0; i < AROUND; i++) {
        const a = ((i + 0.5) / AROUND - 0.5) * 2 * Math.PI;
        const sum = flames.reduce((n, f) => {
          const far = Math.abs(Math.atan2(Math.sin(f.angle - a), Math.cos(f.angle - a)));
          return n + f.now * Math.exp(-((far / 0.2) ** 2));
        }, 0);
        light[i] = Math.round(255 * Math.min(1, sum / Math.max(2.2, (flames.length / (2 * Math.PI)) * 0.3)));
      }
      gl.activeTexture(gl.TEXTURE2);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, AROUND, 1, 0, gl.RED, gl.UNSIGNED_BYTE, light);
      gl.bindBuffer(gl.ARRAY_BUFFER, instances);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array(flames.flatMap((f) => [f.angle, f.now, (f.angle * 7.13) % 1])),
        gl.DYNAMIC_DRAW,
      );
      dirty = false;
    }
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    gl.useProgram(scene);
    gl.uniform1f(sceneTime, time);
    gl.bindVertexArray(sceneShape);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(fire);
    gl.uniform1f(fireTime, time);
    gl.uniform2f(size, w, h);
    gl.uniform1f(width, wideNow);
    gl.uniform1f(height, 1);
    gl.bindVertexArray(fireShape);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, PARTS * 2, flames.length);
    if (!calm || moving) next();
  };
  // Out of sight, the flames cost nothing.
  let visible = true;
  const next = () => {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(draw);
  };
  const sight = new IntersectionObserver(([e]) => {
    visible = !!e?.isIntersecting;
    next();
  });
  sight.observe(canvas);
  const resized = new ResizeObserver(next);
  resized.observe(canvas);
  document.addEventListener("visibilitychange", next);

  return {
    show(list, w) {
      const before = new Map(flames.map((f) => [f.angle.toFixed(4), f.now]));
      const same = list.length === flames.length;
      flames = list.map((f, i) => ({
        ...f,
        now: same ? (flames[i]?.now ?? 0) : (before.get(f.angle.toFixed(4)) ?? 0),
        after: ((i * 37) % 23) / 60,
      }));
      wide = w;
      dirty = true;
      next();
    },
    stop() {
      cancelAnimationFrame(frame);
      sight.disconnect();
      resized.disconnect();
      document.removeEventListener("visibilitychange", next);
    },
  };
}
