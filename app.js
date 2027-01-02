const body = document.querySelector("#ranking-body");
const search = document.querySelector("#search-input");
const sort = document.querySelector("#sort-select");
const empty = document.querySelector("#empty-state");
const table = document.querySelector("#table-container");
const more = document.querySelector("#more");
const progress = document.querySelector("#progress");
const retry = document.querySelector("#retry");
const pageCount = Number(more.dataset.pages);
const total = Number(document.querySelector("#provider-count").textContent.replaceAll(",", ""));

function describe(row) {
  const text = selector => row.querySelector(selector).textContent.trim();
  const number = (selector, fallback) => {
    const value = Number.parseFloat(text(selector));
    return Number.isFinite(value) ? value : fallback;
  };
  const keywords = [
    text(".site-name"),
    row.querySelector(".site-link").hostname.replace(/^www\./, ""),
    row.querySelector(".model-tags").title.replaceAll("、", " "),
    ...Array.from(row.querySelectorAll(".payment-tag"), tag => tag.textContent),
  ].join(" ").toLowerCase();
  return {
    row, rank: number(".rank-badge", 0), keywords,
    uptime: number(".metric strong", -1),
    latency: number(".latency", Infinity),
    models: number(".model-count", 0),
    rating: number(".rating strong", -1),
  };
}

const rows = Array.from(body.rows, describe);
let next = 2;
let limit = rows.length;
let loading = false;
const fullSearch = () => search.value.trim() !== "" || sort.value !== "rank";

function display() {
  const query = search.value.trim().toLowerCase();
  const key = sort.value;
  const direction = key === "rank" || key === "latency" ? 1 : -1;
  const matches = rows.filter(item => item.keywords.includes(query));
  matches.sort((a, b) => direction * (a[key] - b[key]) || a.rank - b.rank);
  const visible = matches.slice(0, limit);
  body.replaceChildren(...visible.map(item => item.row));
  empty.hidden = visible.length > 0 || next <= pageCount;
  table.hidden = !visible.length;
  const count = query && next > pageCount ? matches.length : total;
  progress.textContent = `已显示 ${visible.length} / ${count} 家`;
  more.hidden = visible.length >= count;
  more.href = next <= pageCount ? `./page/${next}/` : "#ranking";
}

async function loadPage(n) {
  const response = await fetch(`./page/${n}/`, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error("Page unavailable");
  const doc = new DOMParser().parseFromString(await response.text(), "text/html");
  const items = Array.from(doc.querySelectorAll("#ranking-body tr"), describe);
  const offset = 50 + (n - 2) * 100;
  if (items.length !== Math.min(100, total - offset) || items.some(({ rank }, i) => rank !== offset + i + 1)) {
    throw new Error("Inconsistent ranking");
  }
  return items;
}

// A single loader follows the latest controls, including edits during an in-flight request.
async function update() {
  if (loading) return;
  loading = true;
  retry.hidden = true;
  more.hidden = true;
  empty.hidden = true;
  try {
    while (next <= pageCount && (fullSearch() || rows.length < limit)) {
      progress.textContent = `正在加载榜单… ${rows.length} / ${total}`;
      // A normal click requests only the next page. Bound parallelism for global queries.
      const size = fullSearch() ? Math.min(3, pageCount - next + 1) : 1;
      const batch = await Promise.all(Array.from({ length: size }, (_, i) => loadPage(next + i)));
      for (const items of batch) rows.push(...items);
      next += size;
    }
    display();
  } catch {
    display();
    progress.textContent = `加载未完成，仅显示已加载的 ${rows.length} 家中的结果。`;
    more.hidden = true;
    retry.hidden = false;
  } finally {
    loading = false;
  }
}

more.addEventListener("click", event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  limit += 100;
  update();
});
retry.addEventListener("click", update);
function reset() {
  limit = 50;
  update();
}
search.addEventListener("input", reset);
sort.addEventListener("change", reset);
if (fullSearch()) reset();
