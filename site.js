// The phone on the start page and the learn page. Everything on this site can be read without scripts.
import {createPhone, prepareFold} from "./phone.js?v=74f240f6e9";
import {CLOCK} from "./clock.js?v=74f240f6e9";
import {INSIDE, PICTURES} from "./pictures.js?v=74f240f6e9";
import {SCREENS} from "./screens.js?v=74f240f6e9";

Object.assign(SCREENS.names, PICTURES);
Object.assign(CLOCK.inside, INSIDE); // the times inside the site's own pictures
const quiet = matchMedia("(prefers-reduced-motion: reduce)");
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
// A small window has the phone at its top while the text goes by below; in a low one each part has its own picture (site.css).
const small = matchMedia("(max-width: 760px), (max-width: 960px) and (max-height: 480px)");
const low = matchMedia("(max-width: 760px) and (max-height: 519px), (max-width: 960px) and (max-height: 480px)");

function el(tag, cls, ...inside) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  node.append(...inside);
  return node;
}

/** Nothing moves while the page is not looked at. */
const seen = () => document.hidden ? new Promise((done) => {
  const look = () => {
    if (document.hidden) return;
    document.removeEventListener("visibilitychange", look);
    done();
  };
  document.addEventListener("visibilitychange", look);
}) : undefined;

/** The picture that came with the page lies over the phone until that is complete and has been drawn once. */
function takeOver(stage, phone) {
  const still = stage.querySelector(".still");
  stage.append(phone.element);
  if (!still) return;
  phone.element.addEventListener("ready", () => requestAnimationFrame(() => requestAnimationFrame(() => still.remove())), {once: true});
  phone.element.addEventListener("click", () => still.remove(), {once: true});
}

// ---- start: the phone shows what the part in the middle of the window talks about

function startPage(stage) {
  // The arrow that says there is more below goes away as soon as somebody scrolls.
  const more = document.getElementById("more");
  const scrolled = () => more.classList.toggle("away", scrollY > 60);
  addEventListener("scroll", scrolled, {passive: true});
  scrolled();
  const phone = createPhone({near: small.matches});
  takeOver(stage, phone);
  const parts = [...document.querySelectorAll("[data-show]")];
  let run = null;
  const last = {outer: "outer", inner: "home"}; // what each screen showed last

  // A click closes or opens it; from then on it is the visitor's, until another part of the page is in the middle.
  const turn = () => {
    run = {};
    phone.show(phone.closed ? last.inner : last.outer);
  };
  phone.element.setAttribute("role", "button");
  phone.element.setAttribute("aria-description", "opens or closes the phone");
  phone.element.tabIndex = 0;
  phone.element.addEventListener("click", turn);
  phone.element.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    turn();
  });

  /** In a small window the phone is below the first lines: it opens only when it can be seen. */
  const inSight = () => new Promise((done) => {
    const look = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio < 0.9) return;
      look.disconnect();
      done();
    }, {threshold: 0.9, rootMargin: "0px 0px -60px"}); // without the keys at the bottom
    look.observe(stage);
  });

  async function play(part) {
    const mine = run = {};
    const names = part.dataset.show.split(" ");
    for (const [i, name] of names.entries()) {
      if (i === 1 && small.matches && part === parts[0]) {
        await inSight();
        await sleep(700);
      }
      if (run !== mine) return;
      last[name.startsWith("outer") ? "outer" : "inner"] = name;
      await phone.show(name, part.dataset.about, Number(part.dataset.fold) || undefined);
      if (quiet.matches) return;
      if (i < names.length - 1 && !(small.matches && part === parts[0])) await sleep(Number(part.dataset.hold) || 2600);
      await seen();
    }
  }

  let current = null;
  const go = (part) => {
    if (part === current) return;
    current = part;
    play(part);
  };
  go(parts[0]);
  if (!low.matches) prepareFold();
  // What is read is in the middle of the window, or in the middle of what the phone and the keys leave of a small one.
  const watch = new IntersectionObserver((entries) => {
    if (low.matches) return; // there each part has its own picture
    for (const entry of entries) if (entry.isIntersecting && !(small.matches && entry.target === parts[0] && !current)) go(entry.target);
  }, {rootMargin: small.matches ? "-70% 0px -26% 0px" : "-48% 0px -48% 0px"});
  for (const part of parts) watch.observe(part);
  small.addEventListener("change", () => location.reload()); // a tablet turned round: the other layout is built from the start
}

// ---- learn: the lessons of the computer program, played by the same phone

function learnPage(stage, text) {
  const topics = [...document.querySelectorAll(".topic-text")].map((node) => ({
    id: node.id,
    title: node.querySelector("h2").textContent,
    lines: [...node.querySelectorAll("li")].map((line) => line.textContent),
    note: node.querySelector(".note")?.textContent,
  }));
  const phone = createPhone();
  const done = new Set();
  let index = Math.max(0, topics.findIndex((topic) => topic.id === location.hash.slice(1)));
  let run = null;
  let items = [];

  const reading = (words) => 1100 + words.length * 32; // how long a line stays after the phone has shown it

  async function play(from) {
    const mine = run = {};
    const topic = topics[index];
    const lessons = SCREENS.lessons[topic.id];
    const stopped = () => run !== mine;
    for (let at = from; at < lessons.length; at++) { // once through; a click on a line shows it again
      const line = lessons[at];
      items.forEach((item, i) => {
        item.classList.toggle("current", i === at);
        if (i === at) item.setAttribute("aria-current", "step");
        else item.removeAttribute("aria-current");
      });
      phone.light([]);
      phone.point(null);
      // A line that goes on from the one before begins where that one ended, also when it was clicked.
      const first = line.outer ?? line.show ?? lessons.slice(0, at).reduce((last, l) => [l.show, ...l.moves.map((m) => m.show)]
        .reduce((a, b) => b ?? a, last), 0);
      await phone.show(first, topic.title + ", on the phone");
      if (stopped()) return;
      if (quiet.matches) {
        const last = line.moves.reduce((a, move) => move.show ?? a, null);
        if (last !== null) phone.show(last);
        phone.light(line.moves.flatMap((move) => move.light || (move.press ? [move.press] : [])));
        return;
      }
      await sleep(at === from ? 900 : 650);
      for (const [i, move] of line.moves.entries()) {
        await seen();
        if (stopped()) return;
        if (move.press) {
          phone.light([move.press]);
          await sleep(move.press === (line.moves[i - 1] || {}).press ? 160 : 420);
          if (stopped()) return;
          phone.press(move.press);
          await sleep(110);
          if (stopped()) return;
        } else if (move.light) {
          phone.light(move.light);
        }
        if (move.show !== undefined) await phone.show(move.show);
        if (move.pointer !== undefined) phone.point(move.pointer);
        const next = line.moves[i + 1];
        const typed = /^d\d$/;
        await sleep(!next ? 0 : typed.test(move.press) && typed.test(next.press) ? 160 : move.press ? 750 : 250);
        if (move.press && !stopped()) phone.light([]);
      }
      if (stopped()) return;
      await sleep(reading(topic.lines[at]));
      await seen();
      if (stopped()) return;
    }
    done.add(topic.id);
    list.children[index].classList.add("done");
  }

  const lineList = (topic, press) => el("ol", "lines", ...topic.lines.map((words, i) => {
    const button = el(press ? "button" : "div", "line", el("b", "", String(i + 1)), el("span", "", words));
    if (press) button.type = "button";
    if (press) button.addEventListener("click", () => play(i));
    return el("li", "", button);
  }));
  // Every topic laid out but not seen: the text is as high as the longest one, so the list below never moves.
  const rooms = topics.map((topic) => {
    const room = el("div", "room", el("h2", "", topic.title), lineList(topic, false), ...(topic.note ? [el("p", "note", topic.note)] : []));
    room.setAttribute("aria-hidden", "true");
    return room;
  });
  const shown = el("div");
  const count = el("p", "kicker");
  count.setAttribute("aria-live", "polite");
  const list = el("nav", "topics", ...topics.map((topic, i) => {
    const button = el("button", "topic", el("span", "tick"), topic.title);
    button.type = "button";
    button.addEventListener("click", () => choose(i));
    return button;
  }));
  list.setAttribute("aria-label", "topics");
  const player = el("div", "player", count, el("div", "lesson", ...rooms, shown), list);
  if (small.matches) player.prepend(list); // read in the order in which it is seen
  const action = document.getElementById("action");

  function choose(next, quietly) {
    if (next !== index) done.add(topics[index].id);
    index = next;
    const topic = topics[index];
    count.replaceChildren(`${index + 1} of ${topics.length}`, el("span", "heard", `: ${topic.title}`));
    const lines = lineList(topic, true);
    items = [...lines.children];
    shown.replaceChildren(el("h2", "", topic.title), lines, ...(topic.note ? [el("p", "note", topic.note)] : []));
    [...list.children].forEach((button, i) => {
      button.classList.toggle("current", i === index);
      button.classList.toggle("done", done.has(topics[i].id));
      if (i === index) button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
    });
    // In a small window the topics are one row to swipe: the current one stays in sight.
    const chosen = list.children[index];
    list.scrollTo({left: chosen.offsetLeft - (list.clientWidth - chosen.offsetWidth) / 2, behavior: quiet.matches || quietly ? "auto" : "smooth"});
    phone.need([...new Set(SCREENS.lessons[topic.id].flatMap((l) => l.moves.flatMap((m) => m.light || (m.press ? [m.press] : []))))]);
    if (!quietly) history.replaceState(null, "", "#" + topic.id);
    if (!quietly && small.matches) player.scrollIntoView({block: "start", behavior: quiet.matches ? "auto" : "smooth"}); // a new topic starts at its first line
    play(0);
  }
  action.addEventListener("click", (event) => {
    event.preventDefault();
    choose((index + 1) % topics.length);
  });
  text.replaceChildren(player);
  if (index) stage.querySelector(".still")?.remove(); // it shows the first topic
  takeOver(stage, phone);
  choose(index, true);
  prepareFold();
}

const stage = document.getElementById("stage");
if (stage && document.body.classList.contains("learn")) learnPage(stage, document.getElementById("lessons"));
else if (stage) startPage(stage);
