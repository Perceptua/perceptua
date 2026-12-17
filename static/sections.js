// Sectioned posts (_layouts/sectioned.html). The sections are <details>, so they
// open and close without this script; it adds the conveniences around them.
const sections = [...document.querySelectorAll(".section")];
const toggleAll = document.querySelector(".sections-toggle");

// "Open all" button: its label says what pressing it will do.
const syncToggleAll = () => {
  toggleAll.textContent = sections.every((s) => s.open) ? "Close all sections" : "Open all sections";
};

toggleAll.addEventListener("click", () => {
  const open = !sections.every((s) => s.open);
  for (const section of sections) section.open = open;
});

for (const section of sections) {
  section.addEventListener("toggle", syncToggleAll);

  // An open section's heading sticks to the top of the screen. Closing it from
  // partway down would leave the reader somewhere further on, so return to it.
  section.querySelector("summary").addEventListener("click", () => {
    if (!section.open || section.getBoundingClientRect().top >= 0) return;
    section.addEventListener("toggle", () => section.scrollIntoView(), { once: true });
  });
}

// A link to /verse/pantoumology.html#winter opens that section.
const openLinked = () => {
  const section = sections.find((s) => s.id === decodeURIComponent(location.hash.slice(1)));
  if (!section) return;
  section.open = true;
  section.scrollIntoView();
};

addEventListener("hashchange", openLinked);
openLinked();
