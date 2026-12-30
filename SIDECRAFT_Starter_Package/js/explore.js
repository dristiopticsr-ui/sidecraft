(() => {
  "use strict";
  const search = document.getElementById("explore-search");
  const filters = [...document.querySelectorAll("[data-filter]")];
  const cards = [...document.querySelectorAll(".explore-card[data-category]")];
  const groups = [...document.querySelectorAll(".explore-group[data-group]")];
  const result = document.getElementById("explore-results");
  const empty = document.getElementById("explore-empty");
  if (!search || !cards.length) return;

  let activeFilter = "all";
  const normalise = value => String(value || "").toLocaleLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim();

  function update() {
    const query = normalise(search.value);
    let visible = 0;
    cards.forEach(card => {
      const categoryMatch = activeFilter === "all" || card.dataset.category === activeFilter;
      const searchText = normalise(card.innerText + " " + card.dataset.search + " " + card.getAttribute("href"));
      const searchMatch = !query || searchText.includes(query);
      const show = categoryMatch && searchMatch;
      card.hidden = !show;
      if (show) visible++;
    });
    groups.forEach(group => {
      const groupVisible = group.querySelectorAll(".explore-card:not([hidden])").length > 0;
      group.hidden = !groupVisible;
    });
    empty.hidden = visible !== 0;
    result.textContent = query || activeFilter !== "all"
      ? "Showing " + visible + " of " + cards.length + " destinations"
      : "Showing all " + cards.length + " destinations";
  }

  filters.forEach(button => {
    button.addEventListener("click", () => {
      activeFilter = button.dataset.filter || "all";
      filters.forEach(item => {
        const selected = item === button;
        item.classList.toggle("is-active", selected);
        item.setAttribute("aria-pressed", String(selected));
      });
      update();
    });
  });
  search.addEventListener("input", update);
  document.addEventListener("keydown", event => {
    const target = event.target;
    const typing = target && (target.isContentEditable || ["INPUT","TEXTAREA","SELECT"].includes(target.tagName));
    if (event.key === "/" && !typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      search.focus();
    }
    if (event.key === "Escape" && document.activeElement === search) {
      search.value = "";
      search.blur();
      update();
    }
  });
  update();
})();