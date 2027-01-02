import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const base = "https://hvoyai.github.io/awesome-ai-api/";

export async function submit(request = fetch) {
  const read = file => readFile(new URL(`../${file}`, import.meta.url), "utf8");
  const key = (await read("indexnow.txt")).trim();
  const keyLocation = `${base}indexnow.txt`;
  const sitemap = await read("sitemap.xml");
  const urlList = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), match => match[1]);
  if (!/^[a-f0-9]{32}$/.test(key) || !urlList.includes(base) || urlList.some(url =>
    !url.startsWith(base) || new URL(url).href !== url || new URL(url).search || new URL(url).hash)) {
    throw new Error("Invalid IndexNow key or sitemap URL");
  }
  const options = { redirect: "error", signal: AbortSignal.timeout(30000) };
  const check = await request(keyLocation, options);
  if (!check.ok || (await check.text()).trim() !== key) throw new Error("Published IndexNow key not ready");
  const response = await request("https://api.indexnow.org/indexnow", {
    ...options, method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: new URL(base).host, key, keyLocation, urlList }),
  });
  if (![200, 202].includes(response.status)) throw new Error(`IndexNow HTTP ${response.status}`);
  console.log(`IndexNow: ${urlList.length} URLs, HTTP ${response.status}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await submit();
