// The TCL Flip 2 in the program: pictures of the 3D model (film/program.py) around the phone's real screens, which were recorded from the
// running system (docs/specs/desktop-screens.md). It is a picture: keys light up and are pressed by the page, not by hand.
import {BODY} from "./body.js?v=5972b5105c";
import {corners, prepareFold} from "./fold.js?v=5972b5105c";
import {CLOCK, clockTexts, paintClock} from "./clock.js?v=5972b5105c";
import {SCREENS} from "./screens.js?v=5972b5105c";

const here = (file) => new URL(file + "?v=5972b5105c", import.meta.url).href;
const OUTER = SCREENS.outerSize;
const FOLD_TIME = 900;
const MEET = [60, 120]; // how long the picture at rest and the drawn phone overlap, at the start and at the end

export {prepareFold};

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

const RING = new Set(["up", "down", "left", "right"]);
const ROOM = 12; // free space above and below what has to be seen
const LID = 30; // how much of the lid shows below its screen when only the lid is shown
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
const loaded = new Map(); // those that are here, to be painted from at once

function sheet(file) {
  if (!sheets.has(file)) sheets.set(file, new Promise((done) => {
    const image = new Image();
    image.addEventListener("load", () => {
      loaded.set(file, image);
      done(image);
    });
    image.addEventListener("error", () => {
      sheets.delete(file); // asked for again the next time
      done(null);
    });
    image.src = here(file);
  }));
  return sheets.get(file);
}

/**
 * Paints one picture of a sheet, at once if the sheet is here: a canvas that just got another size is empty, and the folding
 * phone would copy it empty, which shows as one black frame. `after` runs when it is painted.
 */
function paint(canvas, file, index, columns, size, after) {
  canvas.dataset.picture = file + index;
  const image = loaded.get(file);
  if (image) {
    stamp(canvas, image, index, columns, size);
    after();
    return Promise.resolve();
  }
  return sheet(file).then((late) => {
    if (!late || canvas.dataset.picture !== file + index) return; // another one was asked for meanwhile
    stamp(canvas, late, index, columns, size);
    after();
  });
}

function stamp(canvas, image, index, columns, [width, height]) {
  const pen = canvas.getContext("2d");
  pen.imageSmoothingEnabled = false;
  pen.drawImage(image, (index % columns) * width, Math.floor(index / columns) * height, width, height,
    0, 0, canvas.width, canvas.height);
}

const sheetOf = (picture) => `screens-${String(Math.floor(picture / SCREENS.sheet)).padStart(2, "0")}.webp`;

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

const mix = ([a, b], s) => a.map((v, i) => v + (b[i] - v) * s);

/** The calmest way from a place, at the speed it has there, to a stop at `goal`: no jolt at either end. Gives place and speed at t of 0 to 1. */
function glide(from, speed, goal) {
  const [d, v] = [goal - from, speed];
  const [a, b, c] = [10 * d - 6 * v, 8 * v - 15 * d, 6 * d - 3 * v];
  return (t) => [from + t * (v + t * t * (a + t * (b + t * c))), v + t * t * (3 * a + t * (4 * b + t * 5 * c))];
}

// The whole phone is over a thousand pixels tall. Where it fits, all of it shows, as large as there is room for. In a lower
// window it reaches past the edge, and moves to the keys that matter. One phone pixel is a whole number of the computer's
// pixels unless that would leave much of the room empty; with two and more to a pixel the difference cannot be seen.
// The website also puts this function into its pages, for the picture that is there before this script (site/build.py):
// it may use nothing from outside.
function resting(fit, [width, height], [from, to], moved, part) {
  const room = [fit.clientWidth, fit.clientHeight];
  if (!(room[0] > 0 && room[1] > 0)) return null;
  const screenDots = window.devicePixelRatio || 1;
  const dots = screenDots * (fit.currentCSSZoom || 1); // the computer's pixels to one of the page's
  const all = Math.min(room[0] / width, room[1] / height) * dots;
  const most = all >= 1 && !part ? all : Math.min(room[0] / width, room[1] / (to - from)) * dots;
  const whole = Math.floor(most);
  const sharp = all >= 1 && !part ? whole / all >= (whole === 1 ? 0.7 : 0.85) : whole / screenDots >= 0.75;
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

/** near: of the open phone only the lid with its screen matters, for a low place such as the top of a small window. */
export function createPhone({near = false} = {}) {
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
  const lid = {inner: canvas(SCREENS.size), outer: canvas(OUTER)};
  lid.inner.className = "lid-inner";
  lid.outer.className = "lid-outer";
  hinge.append(lid.inner, lid.outer);
  fit.append(phone, hinge);

  let closed = false;
  let begun = false; // the first screen is simply there: nothing folds for it
  let drawn = false; // and the phone appears together with it, never blank
  let pace = FOLD_TIME;
  let picture = SCREENS.names.home;
  let outside = "outer";
  let pointer = null;
  let wanted = []; // the keys that have to be in sight
  let moved = null; // where the wheel put the phone, if it did
  let bend = 0; // 0 is open, 1 is closed
  let turning = 0;
  let speed = 0; // of the bend, for each second
  let veil = 0; // how much of the drawn phone shows over the picture at rest
  let ends = null; // the middle of the screen when open and when closed: x, y and scale
  let here = null; // where the folding phone is drawn
  let away = [0, 0, 0]; // how far that is from its way, and since when; it gets back to it calmly
  let since = 0;
  let beat = 0; // when it was last drawn
  let gone = 0; // how much of the time to fold is over, from 0 to 1
  const stale = {inner: true, outer: true}; // a screen that changed since it was laid on the folding phone

  const node = (id) => open.querySelector(`.key[data-key="${id}"]`);

  function draw() {
    return paint(screen, sheetOf(picture), picture % SCREENS.sheet, SCREENS.columns, SCREENS.size, () => {
      const parts = [...CLOCK.bare.includes(picture) ? [] : ["bar"], ...CLOCK.large.includes(picture) ? ["home"] : [], ...CLOCK.inside[picture] || []];
      paintClock(screen, parts, SCREENS.size[0], clockTexts(new Date()));
      if (pointer) arrow();
      stale.inner = true;
    });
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
    return paint(outer, "screens-outer.webp", SCREENS.outer[outside], 99, OUTER, () => {
      paintClock(outer, {outer: ["outer"], "outer-music": ["music"]}[outside] || [], OUTER[0], clockTexts(new Date()));
      stale.outer = true;
    });
  }

  /** The clocks go on with every minute, for as long as the phone is on the page. */
  let ticking = 0;
  function tick() {
    ticking = setTimeout(() => {
      if (!fit.isConnected) {
        ticking = 0;
        return;
      }
      draw();
      paintOuter();
      tick();
    }, 60050 - Date.now() % 60000);
  }

  /** The part that has to be seen, from top to bottom: the screen, the upper keys and those that are talked about. */
  function needed(shut) {
    if (shut) return [0, BODY.closed.size[1]];
    if (near) return [0, BODY.open.screen[1] + BODY.open.screen[3] + LID];
    const last = Math.max(...["end", ...wanted].map((id) => BODY.keys[id][3]));
    return [BODY.open.screen[1] - ROOM, last + ROOM];
  }

  function spot(shut) {
    return resting(fit, shut ? BODY.closed.size : BODY.open.size, needed(shut), moved, near && !shut); // near: the part, even where all of it would fit
  }

  /** Where the phone reaches past the window it fades out. */
  function edges(at) {
    fit.classList.toggle("more-above", at.top > 1);
    fit.classList.toggle("more-below", at.top + at.seen < at.height - 1);
  }

  function place(glide = false) {
    const at = spot(closed);
    if (!at) return;
    grain(Math.max(1, Math.ceil(at.size)));
    phone.style.transform = `translate(${at.x}px, ${at.y}px) scale(${at.scale})`;
    phone.classList.toggle("sharp", at.sharp);
    phone.classList.toggle("glide", glide);
    edges(at);
    phone.classList.toggle("placed", drawn);
    view = {top: at.top, scale: at.scale, last: at.height - at.seen};
  }
  let view = {top: 0, scale: 1, last: 0};
  new ResizeObserver(() => {
    if (turning) aim(); // the text beside it changed with the screen: it folds on, to where it belongs now
    else place();
  }).observe(fit);
  fit.addEventListener("wheel", (event) => {
    const top = Math.min(view.last, Math.max(0, view.top + event.deltaY / view.scale));
    if (turning || view.last <= 0 || Math.abs(top - view.top) < 0.5) return;
    event.preventDefault();
    moved = top;
    place();
  }, {passive: false});

  function finish(glide = false) {
    cancelAnimationFrame(turning);
    turning = speed = veil = 0;
    here = null;
    bend = closed ? 1 : 0;
    fit.classList.remove("folding", "turning");
    phone.classList.toggle("closed", closed);
    place(glide);
  }

  /** The phone at `at` between open and closed. Both screens lie on the lid, each while it faces us. */
  function step(at, stage, [x, y, scale]) {
    const dots = (window.devicePixelRatio || 1) * (fit.currentCSSZoom || 1);
    const size = [fit.clientWidth, fit.clientHeight].map((v) => Math.max(1, Math.round(v * dots)));
    stage.draw(at, size, x * size[0] / fit.clientWidth, y * size[1] / fit.clientHeight, scale * dots);
    for (const [name, from, own] of [["inner", screen, SCREENS.size], ["outer", outer, OUTER]]) {
      const copy = lid[name];
      const four = corners(name, at);
      copy.hidden = !four;
      if (!four) continue;
      if (stale[name] || copy.width !== from.width) {
        stale[name] = false;
        [copy.width, copy.height] = [from.width, from.height];
        copy.getContext("2d").drawImage(from, 0, 0);
      }
      lay(copy, own, four.map(([a, b]) => [x + a * scale, y + b * scale]));
    }
  }

  /** The middle of the screen that faces us, which is where the steps are measured from. */
  function middle(at, body) {
    const [left, top, width, height] = body.screen;
    return [at.x + (left + width / 2) * at.scale, at.y + (top + height / 2) * at.scale, at.scale];
  }

  function goals() {
    const [flat, shut] = [spot(false), spot(true)];
    return flat && shut && [middle(flat, BODY.open), middle(shut, BODY.closed)];
  }

  /** Where it has to go may change on the way. It never leaps there: it goes on from where it is. */
  function aim() {
    if (gone >= 1) { // it has arrived already
      finish(true);
      return;
    }
    ends = goals() || ends;
    if (!here || !ends) return;
    away = mix(ends, bend).map((v, i) => here[i] - v);
    since = gone;
  }

  /** Where the picture at rest is at this moment, even while it still glides. */
  function now() {
    const at = new DOMMatrix(getComputedStyle(phone).transform);
    phone.classList.remove("glide");
    phone.style.transform = `translate(${at.e}px, ${at.f}px) scale(${at.a})`;
    return middle({x: at.e, y: at.f, scale: at.a}, phone.classList.contains("closed") ? BODY.closed : BODY.open);
  }

  async function fold() {
    cancelAnimationFrame(turning);
    const moving = turning > 0 && here; // turned round on its way
    turning = -1;
    const mine = {};
    fold.last = mine;
    const stage = await Promise.race([prepareFold(), new Promise((done) => setTimeout(done, 1200, null))]);
    if (fold.last !== mine) return; // it was turned round meanwhile
    ends = goals();
    if (!stage || !ends || !fit.isConnected) return finish();
    if (!closed) edges(spot(false)); // not only once it has arrived
    here = moving || now();
    gone = 0;
    aim();
    const from = bend;
    const goal = closed ? 1 : 0;
    const time = pace * (0.5 + 0.5 * Math.abs(goal - from));
    const way = glide(from, speed * time / 1000, goal);
    if (stage.element.parentNode !== hinge) {
      stage.element.dispatchEvent(new Event("taken")); // another phone was still folding: that one is done
      hinge.prepend(stage.element);
    }
    stage.element.addEventListener("taken", () => turning > 0 && finish(), {once: true});
    let [passed, last, left, there] = [0, moving ? beat : null, MEET[1], false];
    const frame = (clock) => {
      if (stage.lost() || !fit.isConnected || !fit.clientHeight) return finish();
      const ms = last === null ? 0 : Math.min(34, Math.max(0, clock - last)); // after a hitch it goes on, it does not leap
      last = beat = clock;
      passed += ms;
      const part = gone = Math.min(1, passed / time);
      if (part < 1) {
        const [at, pace] = way(part);
        bend = Math.min(1, Math.max(0, at));
        speed = pace * 1000 / time;
        veil = Math.min(1, veil + ms / MEET[0]);
      } else {
        if (!there) { // the picture at rest takes over under it
          there = true;
          [bend, speed, veil] = [goal, 0, 1];
          phone.classList.toggle("closed", closed);
          place();
          fit.classList.remove("folding");
        }
        left -= ms;
        veil = Math.max(0, left / MEET[1]);
        if (!veil) return finish();
      }
      const back = part < 1 ? (part - since) / (1 - since) : 1;
      const drift = (1 - back) ** 3 * (1 + 3 * back + 6 * back * back); // from 1 to 0, as calmly
      here = mix(ends, bend).map((v, i) => v + away[i] * drift);
      step(bend, stage, here);
      hinge.style.opacity = veil;
      fit.classList.add("turning");
      if (veil >= 1 && part < 1) fit.classList.add("folding");
      turning = requestAnimationFrame(frame);
    };
    turning = requestAnimationFrame(frame);
  }

  const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  return {
    element: fit,
    /** Shows a screen by its name or number; one of the outer screen closes the phone. It folds in `time` ms. */
    show(name, description, time = FOLD_TIME) {
      const shut = name in SCREENS.outer;
      const turns = shut !== closed;
      const first = !begun;
      if (!ticking) tick();
      begun = true;
      closed = shut;
      pace = time;
      pointer = null;
      if (closed) outside = name;
      else picture = SCREENS.names[name] ?? name;
      const painted = closed ? paintOuter() : draw();
      if (first) {
        // The screen and the phone around it, or neither: one of them alone looks broken.
        const shell = (closed ? cover : open).querySelector(".shell");
        Promise.allSettled([painted, shell.decode()]).then(() => {
          drawn = true;
          phone.classList.add("placed");
          fit.dispatchEvent(new Event("ready"));
        });
      }
      if (description) fit.setAttribute("aria-label", description);
      moved = null;
      if (turns && !first && fit.isConnected && fit.clientHeight && !still()) return fold();
      if (turns) finish();
      else if (!turning) place(true);
      return undefined;
    },
    get closed() {
      return closed;
    },
    /** The keys that have to be in sight, without lighting them. */
    need(ids) {
      wanted = [...ids];
      moved = null;
      if (turning > 0) aim();
      else if (!turning) place(true);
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
