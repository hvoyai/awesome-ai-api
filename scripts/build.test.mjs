import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { submit } from "./indexnow.mjs";
import { build, download } from "./build.mjs";
import { render } from "./render.mjs";

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const html = read("index.html");
const readme = read("README.md");
const site = {
  rank: 1, name: "A&B | <script>", url: "https://www.hvoyai.com/sites/example/",
  modelCount: 4, models: ["One", "Two", "Three", "Four"], paymentMethods: ["Card"],
  uptime: null, latencyMs: null, userRating: null, ratingCount: 0,
  supportsInvoice: false, supportsRefund: null, description: "PRIVATE_DESCRIPTION",
  establishedDate: "PRIVATE_DATE", internal: "PRIVATE_FIELD",
};
const data = { updatedDate: "2026-12-15", note: "PRIVATE_NOTE", sites: [site] };

test("public output escapes text, omits private fields, and replaces rather than appends", () => {
  const result = render(data, html, readme);
  for (const doc of [result.html, result.readme]) {
    assert.ok(!doc.includes("PRIVATE_"));
    assert.ok(doc.includes("&lt;script&gt;"));
  }
  assert.ok(result.readme.includes("\\|"));
  assert.ok(result.html.includes('title="One、Two、Three、Four"'));
  assert.ok(result.html.includes('id="average-uptime">--<'));
  assert.equal(result.html.match(/class="site-link"/g).length, 1);
  assert.deepEqual(render(data, result.html, result.readme), result);
});

test("published and regenerated hvoyai links are nofollow and retain new-tab protections", () => {
  for (const page of [html, render(data, html, readme).html]) {
    const links = new Set();
    for (const [tag, href] of page.matchAll(/<a\b[^>]*\shref=["']([^"']+)["'][^>]*>/gi)) {
      const url = new URL(href, "https://example.org/");
      if (url.hostname !== "www.hvoyai.com") continue;
      assert.equal(url.searchParams.get("utm_source"), "awesome-ai-api");
      assert.ok(!tag.includes("noreferrer"));
      links.add(url.pathname);
      const rel = tag.match(/\srel=["']([^"']*)["']/i)?.[1].toLowerCase().split(/\s+/) ?? [];
      assert.ok(rel.includes("nofollow"), tag);
      if (tag.includes('class="site-link"')) {
        assert.ok(rel.includes("noopener"), tag);
      }
    }
    assert.ok(links.has("/"));
    assert.ok([...links].some((path) => path.startsWith("/sites/")));
  }
});

test("invalid snapshots and changed templates fail closed", () => {
  for (const override of [{ url: "javascript:alert(1)" }, { url: site.url + "?token=secret" },
    { models: [{}] }, { rank: "1" }, { modelCount: "<img>" }]) {
    assert.throws(() => render({ ...data, sites: [{ ...site, ...override }] }, html, readme), /Invalid/);
  }
  assert.throws(() => render({ ...data, sites: [] }, html, readme), /Invalid/);
  assert.throws(() => render(data, html, ""), /marker/);
});

test("only send the bearer token to the export endpoint and do not leak errors", async () => {
  const key = "dummy-test-credential";
  await assert.rejects(download(""), /Missing EXPORT_DATA_API_KEY/);
  const result = await download(key, async (url, options) => {
    assert.equal(url, "https://www.hvoyai.com/api/exports/v1/relay-sites");
    assert.equal(options.headers.Authorization, `Bearer ${key}`);
    assert.equal(options.redirect, "error");
    return Response.json(data);
  });
  assert.deepEqual(result, data);
  for (const response of [new Response(key, { status: 401 }), new Response(`bad ${key}`), Response.json({ ...data, key })]) {
    await assert.rejects(download(key, async () => response), /^Error: Ranking export failed \(HTTP \d+\)$/);
  }
});

const base = "https://hvoyai.github.io/awesome-ai-api/";
const slugs = ["claude", "gpt", "gemini", "deepseek", "codex"];
const countRows = doc => (doc.match(/class="site-link"/g) ?? []).length;
const many = n => ({ updatedDate: "2028-01-02", sites: Array.from({ length: n }, (_, i) =>
  ({ ...site, rank: i + 1, models: ["OpenAI", "Google", "Anthropic", "DeepSeek"] })) });

test("public pages, self-canonicals, sitemap, analytics and attribution stay in sync", () => {
  const sitemap = read("sitemap.xml");
  const urls = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), m => m[1]);
  assert.deepEqual(urls, [base, ...slugs.map(slug => `${base}${slug}/`)]);
  const total = readme.match(/^\| \d+ \|/gm).length;
  const pages = Number(html.match(/data-pages="(\d+)"/)[1]);
  assert.equal(countRows(html), Math.min(50, total));
  let ranking = html;
  const paths = ["", ...slugs.map(slug => `${slug}/`)];
  for (let i = 2; i <= pages; i++) paths.push(`page/${i}/`);
  for (const path of paths) {
    const doc = read(`${path}index.html`);
    assert.ok(doc.includes(`<link rel="canonical" href="${base}${path}"`));
    assert.ok(doc.includes(`property="og:url" content="${base}${path}"`));
    assert.equal(doc.match(/hm\.baidu\.com\/hm\.js/g)?.length, 1);
    assert.doesNotMatch(doc, /mackding|hvoy\.ai\//);
    for (const slug of slugs) assert.ok(doc.includes(`/${slug}/"`));
    for (const [tag] of doc.matchAll(/<a [^>]*href="https:\/\/www\.hvoyai\.com\/[^>]+>/g)) {
      assert.match(tag, /utm_source=awesome-ai-api/);
      assert.match(tag, /nofollow/);
      assert.doesNotMatch(tag, /noreferrer/);
      if (tag.includes('_blank')) assert.match(tag, /noopener/);
    }
    if (path.startsWith("page/")) {
      assert.match(doc, /noindex, follow/);
      assert.ok(countRows(doc) <= 100);
      ranking += doc;
    } else assert.match(doc, /content="index, follow"/);
  }
  assert.equal(countRows(ranking), total);
  const links = doc => Array.from(doc.matchAll(/https:\/\/www\.hvoyai\.com\/sites\/[\w-]+\//g), m => m[0]);
  assert.deepEqual(links(ranking), links(readme));
  assert.doesNotMatch(read("app.js"), /EXPORT_DATA_API_KEY|\.json\b/);
});

test("page boundaries, automatic year, and vendor vs model evidence", () => {
  for (const n of [1, 50, 51, 150, 151]) {
    const result = render(many(n), html, readme);
    assert.match(result.html, /<title>API中转站排行榜 2028/);
    assert.equal(countRows(result.html), Math.min(n, 50));
    assert.equal(countRows(result.docs["page/2/index.html"] ?? ""), Math.max(0, Math.min(n - 50, 100)));
    assert.equal(countRows(result.docs["page/3/index.html"] ?? ""), n > 150 ? 1 : 0);
    assert.equal(countRows(result.docs["codex/index.html"]), 0);
    assert.equal(countRows(result.docs["gpt/index.html"]), Math.min(n, 10));
    for (const doc of Object.values(result.docs)) assert.doesNotMatch(doc, /PRIVATE_|A&B \| <script>/);
  }
});

test("scheduled updates drop obsolete pagination", async () => {
  const root = pathToFileURL(mkdtempSync(`${tmpdir()}/awesome-ranking-`) + "/");
  try {
    writeFileSync(new URL("index.html", root), html);
    writeFileSync(new URL("README.md", root), readme);
    await build(many(151), root);
    const last = new URL("page/3/index.html", root);
    assert.ok(existsSync(last));
    await build(many(150), root);
    assert.ok(!existsSync(last));
    assert.ok(existsSync(new URL("page/2/index.html", root)));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("IndexNow checks the project-scoped public key and submits only sitemap URLs", async () => {
  await assert.rejects(submit(async () => new Response("different")), /key not ready/);
  let calls = 0;
  await submit(async (url, options) => {
    calls++;
    if (calls === 1) {
      assert.equal(url, base + "indexnow.txt");
      return new Response(read("indexnow.txt"));
    }
    assert.equal(url, "https://api.indexnow.org/indexnow");
    const payload = JSON.parse(options.body);
    assert.equal(payload.keyLocation, base + "indexnow.txt");
    assert.equal(payload.host, "hvoyai.github.io");
    assert.deepEqual(payload.urlList, [base, ...slugs.map(s => `${base}${s}/`)]);
    return new Response(null, { status: 202 });
  });
  assert.equal(calls, 2);
});
