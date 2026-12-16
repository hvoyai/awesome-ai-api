import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { download } from "./build.mjs";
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

test("the checked-in ranking is static and matches the README", () => {
  const count = html.match(/class="site-link"/g)?.length;
  assert.ok(count > 0);
  assert.equal(count, readme.match(/^\| \d+ \|/gm)?.length);
  assert.equal(html.match(/hm\.baidu\.com\/hm\.js/g)?.length, 1);
  assert.doesNotMatch(read("app.js"), /fetch\(|XMLHttpRequest|EXPORT_DATA_API_KEY|\.json\b/);
});
