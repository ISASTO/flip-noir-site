// The phone between open and closed, drawn anew for every picture of the display, whatever its rate: 60, 120, 160 a second. film/program.py made
// pictures of the lid and of the lower half at even steps; each is put on a tight hull of its part, stood at the exact angle, and shown through
// the two nearest steps. So nothing jumps from step to step, and only a few hundred triangles are drawn.
import {FOLD} from "./fold-parts.js?v=5972b5105c";

const PARTS = ["base", "lid"]; // the lid lies in front

/* Points and turns: [x, y, z], and rotations as three rows. */
const mix = (a, b, s) => a.map((v, i) => v + (b[i] - v) * s);

/** Between two quaternions (w, x, y, z), as three columns: right, up and towards the viewer. */
function turn(a, b, s) {
  let dot = a.reduce((sum, v, i) => sum + v * b[i], 0);
  const sign = dot < 0 ? -1 : 1;
  dot = Math.min(1, dot * sign);
  const angle = Math.acos(dot);
  const [p, q] = angle < 1e-6 ? [1 - s, s] : [Math.sin((1 - s) * angle) / Math.sin(angle), Math.sin(s * angle) / Math.sin(angle)];
  const [w, x, y, z] = a.map((v, i) => v * p + b[i] * q * sign);
  return [[1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
    [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
    [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]];
}
const along = (axis, p) => axis[0] * p[0] + axis[1] * p[1] + axis[2] * p[2];

/**
 * How a part is seen at s (0 open, 1 closed). `rows` give x, y and depth of a point of the part, all times the depth; x and y are in
 * pixels of the page from the middle of the screen that faces us. `eye` is where we stand, measured from the part.
 */
function view(part, s) {
  const [right, up, near] = turn(FOLD.from[1], FOLD.to[1], s);
  const middle = mix(FOLD.from[0], FOLD.to[0], s);
  const k = FOLD.from[2] + (FOLD.to[2] - FOLD.from[2]) * s;
  const {away} = FOLD;
  const below = FOLD.below * (1 - s);
  const row = (axis) => [...axis, -along(axis, middle)];
  const [x, y, z] = [row(right), row(up), row(near)];
  let rows = [
    x.map((v) => v * away * k),
    y.map((v, i) => -(v * away + z[i] * below) * k), // (y + below) * away - below * (away - z)
    z.map((v, i) => (i === 3 ? away : 0) - v),
  ];
  let eye = middle.map((v, i) => v - up[i] * below + near[i] * away);
  if (part === "lid") { // turned about the hinge, which lies along x
    const angle = -FOLD.open * (1 - s) * Math.PI / 180;
    const [c, n] = [Math.cos(angle), Math.sin(angle)];
    const [hx, hy, hz] = FOLD.hinge;
    rows = rows.map(([a, b, d, e]) => [a, b * c + d * n, d * c - b * n, a * hx + b * hy + d * hz + e]);
    const [ex, ey, ez] = [eye[0] - hx, eye[1] - hy, eye[2] - hz];
    eye = [ex, ey * c + ez * n, ez * c - ey * n];
  }
  return {rows, eye};
}

/** The corners of a screen at s in pixels of the page, or null while it faces away. */
export function corners(name, s) {
  const {rows} = view("lid", s);
  const at = FOLD.screens[name].map((p) => {
    const [x, y, w] = rows.map((row) => along(row, p) + row[3]);
    return [x / w, y / w];
  });
  const [a, b, , d] = at;
  return (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) > 40 ? at : null;
}

const VERTEX = `#version 300 es
in vec3 p; in vec3 n;
uniform vec4 now[3], first[3], second[3];
uniform vec3 eyeFirst, eyeSecond;
uniform vec4 place; // where the middle of the screen is, and how large a pixel of the page
uniform vec4 boxFirst, boxSecond;
out vec3 a, b; out vec2 facing;
vec3 seen(vec4 m[3]) { vec4 q = vec4(p, 1.0); return vec3(dot(m[0], q), dot(m[1], q), dot(m[2], q)); }
vec3 on(vec3 v, vec4 box) { return vec3((v.xy - box.xy * v.z) / box.zw, v.z); }
void main() {
  vec3 v = seen(now);
  gl_Position = vec4(v.x * place.z + place.x * v.z, -(v.y * place.w) + place.y * v.z, 0.0, v.z);
  a = on(seen(first), boxFirst); b = on(seen(second), boxSecond);
  facing = vec2(dot(n, normalize(eyeFirst - p)), dot(n, normalize(eyeSecond - p)));
}`;
const FRAGMENT = `#version 300 es
precision highp float;
in vec3 a, b; in vec2 facing;
uniform sampler2D from, to; uniform float part;
out vec4 color;
void main() {
  // A side that a step did not show yet comes from the other step.
  vec2 w = vec2(1.0 - part, part) * (smoothstep(0.0, 0.06, facing) + 0.0001);
  color = (textureProj(from, a) * w.x + textureProj(to, b) * w.y) / (w.x + w.y);
}`;

/** Triangles with the direction each one faces: x, y, z and nx, ny, nz for every corner. */
function shell([points, faces]) {
  const all = [];
  for (const face of faces) {
    const [p, q, r] = face.map((i) => points[i]);
    const [u, v] = [q, r].map((o) => o.map((c, i) => c - p[i]));
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const size = Math.hypot(...n) || 1;
    for (const o of [p, q, r]) all.push(...o, ...n.map((c) => c / size));
  }
  return new Float32Array(all);
}

function start() {
  const element = document.createElement("canvas");
  const gl = element.getContext("webgl2", {alpha: true, antialias: false, depth: false, premultipliedAlpha: true, powerPreference: "high-performance",
    failIfMajorPerformanceCaveat: true});
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const spot = (name) => gl.getUniformLocation(program, name);
  const names = Object.fromEntries(["now", "first", "second", "eyeFirst", "eyeSecond", "place", "boxFirst", "boxSecond", "from", "to", "part"].map((n) => [n, spot(n)]));
  const sides = {};
  for (const part of PARTS) {
    const data = shell(FOLD.hull[part]);
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (const [name, at] of [["p", 0], ["n", 12]]) {
      const slot = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, 3, gl.FLOAT, false, 24, at);
    }
    sides[part] = {array, count: data.length / 6, steps: []};
  }
  gl.enable(gl.CULL_FACE); // of a convex hull the sides that face us show each place exactly once
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform1i(names.from, 0);
  gl.uniform1i(names.to, 1);
  const finer = gl.getExtension("EXT_texture_filter_anisotropic");

  /** Puts one step on the graphics card: once, long before it is needed. */
  function keep(part, step, bitmap) {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (finer) gl.texParameterf(gl.TEXTURE_2D, finer.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    sides[part].steps.push({at: step / FOLD.steps, texture, box: FOLD[part][step], ...view(part, step / FOLD.steps)});
    bitmap.close?.();
  }

  const flat = (rows) => new Float32Array(rows.flat());
  /** Draws the phone at s, with the middle of the screen at x, y (dots of the canvas) and so many dots to a pixel of the page. */
  function draw(s, [width, height], x, y, scale) {
    if (element.width !== width || element.height !== height) [element.width, element.height] = [width, height];
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform4f(names.place, 2 * x / width - 1, 1 - 2 * y / height, 2 * scale / width, 2 * scale / height);
    for (const part of PARTS) {
      const {array, count, steps} = sides[part];
      const place = Math.min(steps.length - 2, Math.floor(s * (steps.length - 1)));
      const [one, two] = [steps[place], steps[place + 1]];
      gl.bindVertexArray(array);
      gl.uniform4fv(names.now, flat(view(part, s).rows));
      for (const [step, rows, eye, box, unit] of [[one, names.first, names.eyeFirst, names.boxFirst, gl.TEXTURE0], [two, names.second, names.eyeSecond, names.boxSecond, gl.TEXTURE1]]) {
        gl.uniform4fv(rows, flat(step.rows));
        gl.uniform3fv(eye, step.eye);
        gl.uniform4fv(box, step.box);
        gl.activeTexture(unit);
        gl.bindTexture(gl.TEXTURE_2D, step.texture);
      }
      gl.uniform1f(names.part, (s - one.at) / (two.at - one.at));
      gl.drawArrays(gl.TRIANGLES, 0, count);
    }
  }
  return {element, draw, keep, lost: () => gl.isContextLost()};
}

const list = PARTS.flatMap((part) => Object.keys(FOLD[part]).map(Number).sort((a, b) => a - b).map((step) => [part, step]));
let ready = null;

/** Fetches the pictures and puts them on the graphics card, a little at a time. Gives null where that cannot work; the phone then changes at once. */
export function prepareFold() {
  ready ||= (async () => {
    const stage = start();
    if (!stage) return null;
    const pictures = list.map(async ([part, step]) => {
      const answer = await fetch(new URL(`fold-${part}-${String(step).padStart(2, "0")}.webp?v=5972b5105c`, import.meta.url));
      if (!answer.ok) throw new Error("fold");
      return createImageBitmap(await answer.blob(), {premultiplyAlpha: "premultiply", colorSpaceConversion: "none"});
    });
    for (const [i, [part, step]] of list.entries()) {
      stage.keep(part, step, await pictures[i]);
      if (i % 3 === 2) await new Promise((done) => setTimeout(done, 0));
    }
    for (let s = 0; s <= 1; s += 1 / FOLD.steps) stage.draw(s, [16, 16], 8, 8, 0.02); // or the first time would be the slow one
    return stage;
  })().catch(() => null).then((stage) => {
    if (!stage) setTimeout(() => { ready = null; }, 5000); // the next time may do better
    return stage;
  });
  return ready.then((stage) => {
    if (!stage?.lost()) return stage;
    ready = null;
    return null;
  });
}
