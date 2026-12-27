// Phone menu. Without JavaScript the links simply stay visible.
const button = document.querySelector(".menu-button");
const nav = document.getElementById("site-nav");
const setOpen = (open) => {
  button.setAttribute("aria-expanded", String(open));
  nav.classList.toggle("is-open", open);
};
document.documentElement.classList.add("js");
button.hidden = false;
button.addEventListener("click", () => setOpen(button.getAttribute("aria-expanded") !== "true"));
nav.addEventListener("click", (event) => event.target.closest("a") && setOpen(false));
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && button.getAttribute("aria-expanded") === "true") {
    setOpen(false);
    button.focus();
  }
});
