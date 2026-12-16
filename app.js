const body = document.querySelector("#ranking-body");
const search = document.querySelector("#search-input");
const sort = document.querySelector("#sort-select");
const empty = document.querySelector("#empty-state");
const table = document.querySelector("#table-container");

// Use only the published table, including the full list in the model tooltip.
const rows = Array.from(body.rows, (row, rank) => {
  const text = (selector) => row.querySelector(selector).textContent.trim();
  const number = (selector, fallback) => {
    const value = Number.parseFloat(text(selector));
    return Number.isFinite(value) ? value : fallback;
  };
  const keywords = [
    text(".site-name"),
    row.querySelector(".site-link").hostname.replace(/^www\./, ""),
    row.querySelector(".model-tags").title.replaceAll("、", " "),
    ...Array.from(row.querySelectorAll(".payment-tag"), (tag) => tag.textContent),
  ].join(" ").toLowerCase();
  return {
    row, rank, keywords,
    uptime: number(".metric strong", -1),
    latency: number(".latency", Infinity),
    models: number(".model-count", 0),
    rating: number(".rating strong", -1),
  };
});

function filterRows() {
  const query = search.value.trim().toLowerCase();
  let visible = 0;
  for (const { row, keywords } of rows) {
    row.hidden = !keywords.includes(query);
    if (!row.hidden) visible++;
  }
  empty.hidden = visible !== 0;
  table.hidden = visible === 0;
}

function sortRows() {
  const key = sort.value;
  const direction = key === "rank" || key === "latency" ? 1 : -1;
  rows.sort((a, b) => direction * (a[key] - b[key]) || a.rank - b.rank);
  body.replaceChildren(...rows.map(({ row }) => row));
}

search.addEventListener("input", filterRows);
sort.addEventListener("change", sortRows);
if (search.value) filterRows();
if (sort.value !== "rank") sortRows();
