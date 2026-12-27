// "PDF of this chapter" and the booklet button open the browser's print window (Save as PDF).
for (const button of document.querySelectorAll(".print-button")) {
  button.hidden = false;
  button.addEventListener("click", async () => {
    // Pictures further down the page load late; fetch them before printing.
    const images = [...document.images];
    for (const image of images) image.loading = "eager";
    await Promise.allSettled(images.map((image) => image.decode()));
    window.print();
  });
}

// Where there is no margin column, a note number opens its note in place.
// Without JavaScript it links to the notes list instead.
const marginColumn = window.matchMedia("(min-width: 1160px)");
const refs = [...document.querySelectorAll(".body .footnote-ref a")];

const noteFor = (ref) => {
  let next = ref.parentElement.nextElementSibling;
  return next?.classList.contains("sidenote") ? next : null;
};
const setNote = (ref, open) => {
  const note = noteFor(ref);
  note?.classList.toggle("is-open", open);
  note?.setAttribute("aria-hidden", String(!open));
  ref.setAttribute("aria-expanded", String(open));
};
const syncRefs = () => {
  for (const ref of refs) {
    if (!noteFor(ref)) continue;
    setNote(ref, false);
    if (marginColumn.matches) {
      ref.removeAttribute("role");
      ref.removeAttribute("aria-expanded");
    } else {
      ref.setAttribute("role", "button");
    }
  }
};
syncRefs();
marginColumn.addEventListener("change", syncRefs);

for (const ref of refs) {
  const toggle = (event) => {
    if (marginColumn.matches || !noteFor(ref)) return;
    event.preventDefault();
    setNote(ref, ref.getAttribute("aria-expanded") !== "true");
  };
  ref.addEventListener("click", toggle);
  ref.addEventListener("keydown", (event) => event.key === " " && toggle(event));
}

// Essays: mark the section being read in the "In this essay" list.
const sectionLinks = [...document.querySelectorAll(".essay .rail a")];
if (sectionLinks.length) {
  const targets = sectionLinks.map((link) => document.getElementById(link.hash.slice(1)));
  const markCurrent = () => {
    const passed = targets.filter((target) => target.getBoundingClientRect().top < window.innerHeight / 3).length;
    sectionLinks.forEach((link, i) => {
      if (i === Math.max(0, passed - 1)) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
  };
  markCurrent();
  document.addEventListener("scroll", markCurrent, { passive: true });
}
