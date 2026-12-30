// The menu on small screens. Without scripts it opens too (:target in site.css); this keeps the place on the page,
// the keyboard focus inside the menu, and lets Escape close it.
const menu = document.getElementById("menu");
const opener = document.getElementById("menu-open");
const rest = [document.querySelector(".skip"), document.querySelector(".wordmark"), document.querySelector(".main"), document.querySelector(".softkeys")];

function show(open) {
  menu.classList.toggle("shown", open);
  for (const part of rest) part.inert = open;
  if (open) menu.querySelector("a").focus();
  else opener.focus();
}

opener.addEventListener("click", (event) => {
  event.preventDefault();
  show(true);
});
document.getElementById("menu-close").addEventListener("click", (event) => {
  if (!menu.classList.contains("shown")) return;
  event.preventDefault();
  show(false);
});
addEventListener("keydown", (event) => {
  if (event.key === "Escape" && menu.classList.contains("shown")) show(false);
});
matchMedia("(max-width: 760px), (max-width: 960px) and (max-height: 480px)").addEventListener("change", (event) => {
  if (!event.matches && menu.classList.contains("shown")) show(false);
});
