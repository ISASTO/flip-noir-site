// The TCL Flip 2 in the program: pictures of the 3D model (film/program.py) around the phone's real screens, which were recorded from the
// running system (docs/specs/desktop-screens.md). It is a picture: keys light up and are pressed by the page, not by hand.
import {BODY} from "./body.js";
import {SCREENS} from "./screens.js";

const here = (file) => new URL(file, import.meta.url).href;
const OUTER = SCREENS.outerSize;
const STEPS = BODY.fold.length + 1; // from open to closed
const FOLD_TIME = 750;

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

const RING = new Set(["up", "down", "left", "right"]);
const ROOM = 12; // free space above and below what has to be seen
const EDGE = 5; // a lit key shines a little past its edge

/** The light of a key: a piece of the picture with all keys lit, over the same piece of the dark one, and a ring that says "this one". */
function key(id) {
  const [x0, y0, x1, y1] = BODY.keys[id];
  const node = el("div", "key k-" + id);
  node.dataset.key = id;
  const left = Math.round(x0 - EDGE);
  const top = Math.round(y0 - EDGE);
  node.style.left = left + "px";
  node.style.top = top + "px";
  node.style.width = Math.round(x1 + EDGE) - left + "px";
  node.style.height = Math.round(y1 + EDGE) - top + "px";
  const light = el("span", "key-light");
  light.style.backgroundSize = `${BODY.open.size[0]}px ${BODY.open.size[1]}px`;
  light.style.backgroundPosition = `${-left}px ${-top}px`;
  node.append(light);
  if (!RING.has(id)) node.append(el("span", "key-ring"));
  return node;
}

// ---- the pictures ----

const sheets = new Map(); // two for the inner screen and one for the outer

function sheet(file) {
  if (!sheets.has(file)) sheets.set(file, new Promise((done) => {
    const image = new Image();
    image.addEventListener("load", () => done(image));
    image.addEventListener("error", () => {
      sheets.delete(file); // asked for again the next time
      done(null);
    });
    image.src = here(file);
  }));
  return sheets.get(file);
}

async function paint(canvas, file, index, columns, [width, height]) {
  canvas.dataset.picture = file + index;
  const image = await sheet(file);
  if (!image || canvas.dataset.picture !== file + index) return; // another one was asked for meanwhile
  const pen = canvas.getContext("2d");
  pen.imageSmoothingEnabled = false;
  pen.drawImage(image, (index % columns) * width, Math.floor(index / columns) * height, width, height,
    0, 0, canvas.width, canvas.height);
}

const sheetOf = (picture) => `screens-${String(Math.floor(picture / SCREENS.sheet)).padStart(2, "0")}.webp`;

let steps = null; // the pictures between open and closed, once a page needs them

/** Fetches the steps between open and closed ahead of the first time the phone folds. */
export function prepareFold() {
  steps ||= Promise.all(BODY.fold.map(async (_, i) => {
    const image = new Image();
    image.src = here(`fold-${String(i + 1).padStart(2, "0")}.webp`);
    await image.decode();
    return image;
  })).catch(() => {
    steps = null;
    return null;
  });
  return steps;
}

function canvas([width, height]) {
  const node = document.createElement("canvas");
  node.width = width;
  node.height = height;
  return node;
}

function put(node, [left, top, width, height]) {
  node.style.left = left + "px";
  node.style.top = top + "px";
  node.style.width = width + "px";
  node.style.height = height + "px";
}

/** One side of the phone: its picture with the screen in its place. */
function side(cls, file, body, screen) {
  const node = el("div", "face " + cls);
  const picture = el("img", "shell");
  picture.src = here(file);
  picture.alt = "";
  picture.decoding = "sync"; // or the phone is missing for a moment when a page opens
  picture.draggable = false;
  put(node, [0, 0, ...body.size]);
  put(picture, [0, 0, ...body.size]);
  put(screen, body.screen);
  screen.className = "screen";
  node.append(picture, screen);
  return node;
}

/** Lays a node of [width, height] over four corners (top left, then clockwise). */
function lay(node, [width, height], [[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const [ax, ay, bx, by] = [x1 - x2, y1 - y2, x3 - x2, y3 - y2];
  const [cx, cy] = [x0 - x1 + x2 - x3, y0 - y1 + y2 - y3];
  const all = ax * by - bx * ay;
  const g = (cx * by - bx * cy) / all;
  const h = (ax * cy - cx * ay) / all;
  node.style.transform = `matrix3d(${[(x1 - x0 + g * x1) / width, (y1 - y0 + g * y1) / width, 0, g / width,
    (x3 - x0 + h * x3) / height, (y3 - y0 + h * y3) / height, 0, h / height, 0, 0, 1, 0, x0, y0, 0, 1].join(",")})`;
}

const between = (a, b, s) => a + (b - a) * s;
const ease = (t) => (1 - Math.cos(Math.PI * t)) / 2;

export function createPhone() {
  const fit = el("div", "phone-fit");
  fit.setAttribute("role", "img");
  const phone = el("div", "phone");
  const screen = canvas(SCREENS.size);
  const outer = canvas(OUTER);
  const open = side("face-open", "phone-open.webp", BODY.open, screen);
  const cover = side("face-closed", "phone-closed.webp", BODY.closed, outer);
  // The ring comes first, so that OK lies on top of it.
  for (const id of ["up", "down", "left", "right", ...Object.keys(BODY.keys).filter((id) => !RING.has(id))]) open.append(key(id));
  phone.append(open, cover);
  const hinge = el("div", "hinge"); // the phone while it folds
  const lid = {shell: canvas([1, 1]), inner: canvas(SCREENS.size), outer: canvas(OUTER)};
  hinge.append(lid.shell, lid.inner, lid.outer);
  fit.append(phone, hinge);

  let closed = false;
  let picture = SCREENS.names.home;
  let outside = "outer";
  let pointer = null;
  let wanted = []; // the keys that have to be in sight
  let moved = null; // where the wheel put the phone, if it did
  let bend = 0; // 0 is open, 1 is closed
  let turning = 0;

  const node = (id) => open.querySelector(`.key[data-key="${id}"]`);

  async function draw() {
    await paint(screen, sheetOf(picture), picture % SCREENS.sheet, SCREENS.columns, SCREENS.size);
    if (pointer) arrow();
  }

  /** The mouse pointer, as the phone draws it: black with a white edge. */
  function arrow() {
    const pen = screen.getContext("2d");
    const dot = screen.width / SCREENS.size[0];
    pen.save();
    pen.setTransform(dot, 0, 0, dot, pointer[0] * dot, pointer[1] * dot);
    pen.beginPath();
    for (const [x, y] of [[0, 0], [0, 15], [3.6, 11.8], [6.2, 17.4], [8.6, 16.3], [6.1, 10.9], [10.8, 10.6]]) pen.lineTo(x, y);
    pen.closePath();
    pen.fillStyle = "#000";
    pen.strokeStyle = "#fff";
    pen.lineWidth = 1.6;
    pen.lineJoin = "round";
    pen.fill();
    pen.stroke();
    pen.restore();
  }

  /** The pictures at so many dots for each dot of the phone: whole ones, which the browser then only has to make a little smaller. */
  function grain(dots) {
    if (screen.width === SCREENS.size[0] * dots) return;
    [screen.width, screen.height] = SCREENS.size.map((n) => n * dots);
    [outer.width, outer.height] = OUTER.map((n) => n * dots);
    draw();
    paintOuter();
  }

  function paintOuter() {
    paint(outer, "screens-outer.webp", SCREENS.outer[outside], 99, OUTER);
  }

  /** The part that has to be seen, from top to bottom: the screen, the upper keys and those that are talked about. */
  function needed(shut) {
    if (shut) return [0, BODY.closed.size[1]];
    const last = Math.max(...["end", ...wanted].map((id) => BODY.keys[id][3]));
    return [BODY.open.screen[1] - ROOM, last + ROOM];
  }

  // The whole phone is over a thousand pixels tall. Where it fits, all of it shows, as large as there is room for. In a lower
  // window it reaches past the edge, and moves to the keys that matter. One phone pixel is a whole number of the computer's
  // pixels unless that would leave much of the room empty; with two and more to a pixel the difference cannot be seen.
  function spot(shut) {
    const [width, height] = shut ? BODY.closed.size : BODY.open.size;
    const [from, to] = needed(shut);
    const room = [fit.clientWidth, fit.clientHeight];
    if (!(room[0] > 0 && room[1] > 0)) return null;
    const screenDots = window.devicePixelRatio || 1;
    const dots = screenDots * (fit.currentCSSZoom || 1); // the computer's pixels to one of the page's
    const all = Math.min(room[0] / width, room[1] / height) * dots;
    const most = all >= 1 ? all : Math.min(room[0] / width, room[1] / (to - from)) * dots;
    const whole = Math.floor(most);
    const sharp = all >= 1 ? whole / all >= (whole === 1 ? 0.7 : 0.85) : whole / screenDots >= 0.75;
    const size = sharp ? whole : most;
    const scale = size / dots;
    const seen = room[1] / scale;
    let top = (height - seen) / 2; // the whole phone, in the middle
    if (seen < height) {
      top = Math.min(from, Math.max(to - seen, (from + to - seen) / 2));
      top = Math.min(height - seen, Math.max(0, moved ?? top));
    }
    const even = (value) => Math.round(value * dots) / dots;
    return {x: even((room[0] - width * scale) / 2), y: even(-top * scale), scale, sharp, size, dots, top, seen, height};
  }

  function place(glide = false) {
    const at = spot(closed);
    if (!at) return;
    grain(Math.max(1, Math.ceil(at.size)));
    phone.style.transform = `translate(${at.x}px, ${at.y}px) scale(${at.scale})`;
    phone.classList.toggle("sharp", at.sharp);
    phone.classList.toggle("glide", glide);
    fit.classList.toggle("more-above", at.top > 1);
    fit.classList.toggle("more-below", at.top + at.seen < at.height - 1);
    phone.classList.add("placed");
    view = {top: at.top, scale: at.scale, last: at.height - at.seen};
  }
  let view = {top: 0, scale: 1, last: 0};
  new ResizeObserver(() => {
    if (turning) finish();
    else place();
  }).observe(fit);
  fit.addEventListener("wheel", (event) => {
    const top = Math.min(view.last, Math.max(0, view.top + event.deltaY / view.scale));
    if (turning || view.last <= 0 || Math.abs(top - view.top) < 0.5) return;
    event.preventDefault();
    moved = top;
    place();
  }, {passive: false});

  function finish() {
    cancelAnimationFrame(turning);
    turning = 0;
    bend = closed ? 1 : 0;
    fit.classList.remove("folding");
    phone.classList.toggle("closed", closed);
    place();
  }

  /** One step of the way between open and closed. The lid is a picture; both screens lie on it, each while it faces us. */
  function step(at, pictures, ends) {
    const n = Math.min(STEPS - 1, Math.max(1, Math.round(at * STEPS)));
    const [x, y, scale] = [0, 1, 2].map((i) => between(ends[0][i], ends[1][i], at));
    const {box: [left, top, width, height], inner, outer: outerCorners} = BODY.fold[n - 1];
    const dots = (window.devicePixelRatio || 1) * (fit.currentCSSZoom || 1);
    const size = [fit.clientWidth, fit.clientHeight].map((v) => Math.round(v * dots));
    if (lid.shell.width !== size[0]) lid.shell.width = size[0];
    if (lid.shell.height !== size[1]) lid.shell.height = size[1];
    const pen = lid.shell.getContext("2d");
    pen.clearRect(0, 0, ...size);
    pen.drawImage(pictures[n - 1], (x + left * scale) * dots, (y + top * scale) * dots, width * scale * dots, height * scale * dots);
    for (const [copy, from, corners, own] of [[lid.inner, screen, inner, SCREENS.size], [lid.outer, outer, outerCorners, OUTER]]) {
      copy.hidden = !corners;
      if (!corners) continue;
      if (copy.width !== from.width) [copy.width, copy.height] = [from.width, from.height];
      copy.getContext("2d").drawImage(from, 0, 0);
      lay(copy, own, corners.map(([a, b]) => [x + a * scale, y + b * scale]));
    }
  }

  /** The middle of the screen that faces us, which is where the steps are measured from. */
  function middle(at, body) {
    const [left, top, width, height] = body.screen;
    return [at.x + (left + width / 2) * at.scale, at.y + (top + height / 2) * at.scale, at.scale];
  }

  async function fold() {
    cancelAnimationFrame(turning);
    const before = bend === (closed ? 0 : 1) ? spot(!closed) : null; // where it stands now: the keys in sight may be others afterwards
    turning = -1;
    const mine = {};
    fold.last = mine;
    const pictures = await Promise.race([prepareFold(), new Promise((done) => setTimeout(done, 1200, null))]);
    if (fold.last !== mine) return; // it was turned round meanwhile
    const now = {[closed ? "from" : "to"]: spot(false), [closed ? "to" : "from"]: spot(true)};
    if (before) now.from = before;
    if (!pictures || !now.from || !now.to || !fit.isConnected) return finish();
    const ends = closed ? [middle(now.from, BODY.open), middle(now.to, BODY.closed)] : [middle(now.to, BODY.open), middle(now.from, BODY.closed)];
    const start = bend;
    const goal = closed ? 1 : 0;
    const time = FOLD_TIME * Math.abs(goal - start);
    let began = null;
    const frame = (clock) => {
      began ??= clock;
      const part = time ? Math.min(1, (clock - began) / time) : 1;
      if (part >= 1) return finish();
      bend = between(start, goal, ease(part));
      step(bend, pictures, ends);
      fit.classList.add("folding");
      turning = requestAnimationFrame(frame);
    };
    turning = requestAnimationFrame(frame);
  }

  const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  return {
    element: fit,
    /** Shows a screen by its name or number; one of the outer screen closes the phone. */
    show(name, description) {
      const shut = name in SCREENS.outer;
      const turns = shut !== closed;
      closed = shut;
      pointer = null;
      if (closed) {
        outside = name;
        paintOuter();
      } else {
        picture = SCREENS.names[name] ?? name;
        draw();
      }
      if (description) fit.setAttribute("aria-label", description);
      moved = null;
      if (turns && fit.isConnected && fit.clientHeight && !still()) return fold();
      if (turns) finish();
      else if (!turning) place(true);
      return undefined;
    },
    /** The keys that have to be in sight, without lighting them. */
    need(ids) {
      wanted = [...ids];
      moved = null;
      if (!turning) place(true);
    },
    light(ids) {
      for (const item of open.querySelectorAll(".key")) item.classList.toggle("lit", ids.includes(item.dataset.key));
    },
    press(id) {
      const item = node(id);
      if (!item) return;
      item.classList.remove("pressed");
      void item.offsetWidth;
      item.classList.add("pressed");
    },
    point(at) {
      pointer = at;
      draw();
    },
  };
}
