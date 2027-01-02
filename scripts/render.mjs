import { topics, renderTopic } from "./topics.mjs";

const base = "https://hvoyai.github.io/awesome-ai-api/";
const firstPage = 50;
const pageSize = 100;
const numberFormatter = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 });

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatPercent(value) {
  return Number.isFinite(value) ? `${numberFormatter.format(value)}%` : "--";
}

function formatLatency(value) {
  return Number.isFinite(value) ? `${Math.round(value)} ms` : "--";
}

function qualityClass(type, value) {
  if (!Number.isFinite(value)) return "medium";
  if (type === "uptime") {
    if (value >= 99.5) return "good";
    if (value >= 98) return "medium";
    return "poor";
  }
  if (value <= 700) return "good";
  if (value <= 1500) return "medium";
  return "poor";
}

function supportBadge(value, label) {
  if (value === true) {
    return `<span class="support-badge support-badge--yes" title="支持${label}" aria-label="支持${label}">✓</span>`;
  }
  if (value === false) {
    return `<span class="support-badge support-badge--no" title="不支持${label}" aria-label="不支持${label}">—</span>`;
  }
  return `<span class="support-badge support-badge--unknown" title="${label}信息待确认" aria-label="${label}信息待确认">?</span>`;
}

function renderSite(site, source = "table") {
  const rankClass = site.rank <= 3 ? ` rank-badge--${site.rank}` : "";
  const uptimeClass = qualityClass("uptime", site.uptime);
  const latencyClass = qualityClass("latency", site.latencyMs);
  const modelTags = site.models
    .slice(0, 3)
    .map((model) => `<span class="model-tag">${escapeHtml(model)}</span>`)
    .join("");
  const payments = site.paymentMethods.length
    ? site.paymentMethods
        .map((method) => `<span class="payment-tag">${escapeHtml(method)}</span>`)
        .join("")
    : '<span class="payment-tag">未注明</span>';
  const url = tracked(site.url, source);
  const initial = Array.from(site.name.trim())[0] || "A";

  return `
    <tr>
      <td class="rank-cell" data-label="排名">
        <span class="rank-badge${rankClass}">${site.rank}</span>
      </td>
      <td class="site-cell" data-label="站点">
        <a class="site-link" href="${escapeHtml(url)}" target="_blank" rel="noopener nofollow">
          <span class="site-avatar">${escapeHtml(initial)}</span>
          <span class="site-info">
            <span class="site-name">
              ${escapeHtml(site.name)}
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3h7v7M13 3 6 10M11 9v4H3V5h4" /></svg>
            </span>
          </span>
        </a>
      </td>
      <td class="models-cell" data-label="模型覆盖">
        <div class="model-summary"><span class="model-count">${site.modelCount}</span><span>个模型</span></div>
        <div class="model-tags" title="${escapeHtml(site.models.join("、"))}">${modelTags || '<span class="model-tag">暂无明细</span>'}</div>
      </td>
      <td class="uptime-cell" data-label="平均在线率">
        <div class="metric">
          <strong class="${uptimeClass}">${formatPercent(site.uptime)}</strong>
          <span class="metric-bar" aria-hidden="true"><span style="width:${Math.max(0, Math.min(100, site.uptime || 0))}%"></span></span>
        </div>
      </td>
      <td class="latency-cell" data-label="平均延迟">
        <span class="latency ${latencyClass}">${formatLatency(site.latencyMs)}</span>
      </td>
      <td class="rating-cell" data-label="用户评分">
        <span class="rating"><strong>${Number.isFinite(site.userRating) ? site.userRating.toFixed(1) : "--"}</strong><span>/ 5</span></span>
        ${site.ratingCount > 0 ? `<small>${numberFormatter.format(site.ratingCount)} 人评分</small>` : ""}
      </td>
      <td class="payment-cell" data-label="支付方式"><div class="payments">${payments}</div></td>
      <td class="support-cell refund-cell" data-label="支持退款">${supportBadge(site.supportsRefund, "退款")}</td>
      <td class="support-cell invoice-cell" data-label="支持发票">${supportBadge(site.supportsInvoice, "发票")}</td>
    </tr>
  `.trim().replace(/\n +/g, "");
}

function validate({ sites, updatedDate }) {
  const text = (v) => typeof v === "string" && v.trim() && !/[\x00-\x1f]/.test(v);
  const list = (v) => Array.isArray(v) && v.every(text);
  const count = (v) => Number.isSafeInteger(v) && v >= 0;
  const metric = (v, max) => v === null || (Number.isFinite(v) && v >= 0 && v <= max);
  const flag = (v) => v === null || typeof v === "boolean";
  if (!text(updatedDate) || !/^\d{4}-\d{2}-\d{2}$/.test(updatedDate) || !Array.isArray(sites) || !sites.length) {
    throw new Error("Invalid ranking snapshot");
  }
  for (const [i, s] of sites.entries()) {
    if (s?.rank !== i + 1 || !text(s.name) || !text(s.url) ||
        !/^https:\/\/www\.hvoyai\.com\/sites\/[\w-]+\/$/.test(s.url) ||
        !count(s.modelCount) || !list(s.models) || !list(s.paymentMethods) ||
        !metric(s.uptime, 100) || !metric(s.latencyMs, Infinity) || !metric(s.userRating, 5) ||
        !count(s.ratingCount) || !flag(s.supportsRefund) || !flag(s.supportsInvoice)) {
      throw new Error(`Invalid public fields at rank ${i + 1}`);
    }
  }
}

function markdown(value) {
  return escapeHtml(value).replace(/[\\`*_{}[\]()|~!]/g, "\\$&");
}

function tracked(url, source) {
  return `${url}?utm_source=awesome-ai-api&utm_medium=referral&utm_content=${source}`;
}

function renderMarkdown(s) {
  const support = (v) => v === null ? "暂无信息" : v ? "支持" : "不支持";
  const tags = (values) => values.map(markdown).join("、") || "暂无信息";
  const rating = s.userRating === null ? "暂无评分" : `${s.userRating.toFixed(1)}（${s.ratingCount} 条）`;
  return "| " + [
    s.rank, `[${markdown(s.name)}](<${tracked(s.url, "readme")}>)`, formatPercent(s.uptime), formatLatency(s.latencyMs),
    s.modelCount, tags(s.models), rating, tags(s.paymentMethods), support(s.supportsRefund), support(s.supportsInvoice),
  ].join(" | ") + " |";
}

// Only replace generated regions. The rest of each document remains hand-editable.
function replaceSection(source, start, end, value) {
  const first = source.indexOf(start);
  const from = first + start.length;
  const to = source.indexOf(end, from);
  if (first < 0 || first !== source.lastIndexOf(start) || to < 0) {
    throw new Error(`Missing or ambiguous template marker: ${start}`);
  }
  return source.slice(0, from) + value + source.slice(to);
}

export function render(snapshot, html, readme) {
  validate(snapshot);
  const { sites, updatedDate } = snapshot;
  const year = updatedDate.slice(0, 4);
  const title = `API中转站排行榜 ${year}｜Claude、GPT、Gemini、DeepSeek 覆盖与站点实测`;
  html = replaceSection(html, "<title>", "</title>", title);
  html = replaceSection(html, '<meta property="og:title" content="', '"', title);
  html = replaceSection(html, '<span class="hero__title-line">', '</span>', `${year} API 中转站排行榜`);
  html = html.replace(/\d{4} API中转站排行榜，/, `${year} API中转站排行榜，`);
  const mean = (field) => {
    const values = sites.map((s) => s[field]).filter(Number.isFinite);
    return values.reduce((sum, n) => sum + n, 0) / values.length;
  };
  html = replaceSection(html, '<strong id="provider-count">', '</strong>', numberFormatter.format(sites.length));
  html = replaceSection(html, '<strong id="average-uptime">', '</strong>', formatPercent(mean("uptime")));
  html = replaceSection(html, '<strong id="average-latency">', '</strong>', formatLatency(mean("latencyMs")));
  html = replaceSection(html, '<span id="updated-at">', '</span>', `更新于 ${updatedDate}`);
  const pageCount = 1 + Math.ceil(Math.max(0, sites.length - firstPage) / pageSize);
  html = replaceSection(html, '<nav class="model-nav" aria-label="模型专题">', '</nav>', modelNav());
  html = replaceSection(html, '<nav class="pagination" aria-label="榜单分页">', '</nav>', `
          <span id="progress" role="status">已显示 ${Math.min(firstPage, sites.length)} / ${sites.length} 家</span>
          <a id="more" data-pages="${pageCount}" href="${pageCount === 1 ? "#ranking" : "./page/2/"}"${pageCount === 1 ? " hidden" : ""}>加载更多站点</a>
          <button id="retry" type="button" hidden>重试</button>
        `);
  html = replaceSection(html, '<tbody id="ranking-body">', '</tbody>', `\n${sites.slice(0, firstPage).map(s => renderSite(s)).join("\n")}\n              `);
  readme = replaceSection(readme, '<!-- HVOY_RANKING_START -->', '<!-- HVOY_RANKING_END -->', `
## AI API 中转站实时排行榜

> 数据更新于 ${updatedDate}，当前共收录 ${sites.length} 个站点。数据来自 [禾维 AI](${tracked("https://www.hvoyai.com/", "readme")})，会随站点探测结果和公开信息定期更新。

| 排名 | 站点 | 在线率 | 平均延迟 | 模型数量 | 主要模型厂商 | 用户评分 | 支付方式 | 退款 | 发票 |
| ---: | --- | ---: | ---: | ---: | --- | --- | --- | --- | --- |
${sites.map(renderMarkdown).join("\n")}

> 排名和数据仅供参考。正式使用前请先小额充值并自行测试，不要在任何中转站长期存放大额余额。
`);
  // Use the same public table, brand and analytics code on every static page.
  const part = (start, end) => {
    const from = html.indexOf(start);
    const to = html.indexOf(end, from);
    if (from < 0 || to < 0) throw new Error(`Missing template marker: ${start}`);
    return html.slice(from, to + end.length);
  };
  const analytics = part('<script>', '</script>');
  const brand = part('<a class="brand"', '</a>');
  const stylesheet = part('<link rel="stylesheet"', '/>');
  const tableHead = part('<thead>', '</thead>');
  const docs = {};
  function page(path, pageTitle, description, main, isTopic) {
    const root = isTopic ? "../" : "../../";
    docs[`${path}/index.html`] = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${pageTitle}</title>
  <meta name="description" content="${description}" />
  <meta name="robots" content="${isTopic ? "index" : "noindex"}, follow" />
  <link rel="canonical" href="${base}${path}/" />
  <meta property="og:url" content="${base}${path}/" />
  <meta property="og:title" content="${pageTitle}" />
  <meta property="og:description" content="${description}" />
  ${stylesheet.replace('href="./', `href="${root}`)}
  ${analytics}
</head>
<body>
  <header class="site-header"><div class="header-inner">
    ${brand.replace('href="./"', `href="${root}"`)}
    <a href="${root}#ranking">返回总榜 →</a>
  </div></header>
  <main class="page-container">
    <nav class="model-nav" aria-label="模型专题">${modelNav(root, path)}</nav>
    ${main.trim()}
    <p class="data-note">更新于 ${updatedDate} · 数据来自 <a href="${escapeHtml(tracked("https://www.hvoyai.com/", isTopic ? path : "pagination"))}" rel="noopener nofollow">禾维 AI</a></p>
  </main>
</body>
</html>
`;
  }
  const table = (list, source) => `<div class="table-scroll"><table>${tableHead}
    <tbody id="ranking-body">${list.map(s => renderSite(s, source)).join("\n")}</tbody>
  </table></div>`;
  for (let n = 2; n <= pageCount; n++) {
    const offset = firstPage + (n - 2) * pageSize;
    const rows = sites.slice(offset, offset + pageSize);
    const heading = `API 中转站排行榜 · 第 ${offset + 1}–${offset + rows.length} 名`;
    page(`page/${n}`, heading, `${heading}，按综合排名查看公开探测数据。`, `
    <h1>${heading}</h1>
    ${table(rows, "table")}
    <nav class="pagination" aria-label="榜单分页">
      <a href="${n === 2 ? "../../#ranking" : `../${n - 1}/`}">上一页</a>
${n < pageCount ? `      <a href="../${n + 1}/">下一页</a>` : ""}
    </nav>`, false);
  }
  for (const topic of topics) {
    const { title, description, content } = renderTopic(topic, sites, table, year);
    page(topic.slug, title, description, content, true);
  }
  const urls = [base, ...topics.map(t => `${base}${t.slug}/`)];
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(url => `  <url><loc>${url}</loc><lastmod>${updatedDate}</lastmod></url>`).join("\n")}
</urlset>
`;
  return { html, readme, docs, sitemap };
}

function modelNav(root = "./", active = "") {
  return topics.map(({ slug, name }) =>
    `<a href="${root}${slug}/"${slug === active ? ' aria-current="page"' : ""}>${name}</a>`
  ).join("\n");
}
