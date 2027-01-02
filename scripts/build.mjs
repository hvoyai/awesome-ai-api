import { mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { render } from "./render.mjs";

export async function download(key, request = fetch) {
  key = key?.trim();
  if (!key) throw new Error("Missing EXPORT_DATA_API_KEY");
  let status;
  try {
    const response = await request("https://www.hvoyai.com/api/exports/v1/relay-sites", {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(60_000),
    });
    status = response.status;
    if (status !== 200 || !response.body) throw new Error();
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > 16_000_000) throw new Error();
      chunks.push(chunk);
    }
    const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (JSON.stringify(data).includes(key)) throw new Error();
    return data;
  } catch {
    // Parser and network errors may include private data.
    throw new Error(`Ranking export failed${status ? ` (HTTP ${status})` : ""}`);
  }
}

export async function build(data, root = new URL("../", import.meta.url)) {
  const page = new URL("index.html", root);
  const guide = new URL("README.md", root);
  const { html, readme, docs, sitemap } = render(data, await readFile(page, "utf8"), await readFile(guide, "utf8"));
  for (const [path, content] of Object.entries(docs)) {
    const file = new URL(path, root);
    await mkdir(new URL(".", file), { recursive: true });
    await writeFile(file, content);
  }
  await writeFile(new URL("sitemap.xml", root), sitemap);
  await writeFile(page, html);
  await writeFile(guide, readme);
  // Remove only generated numbered files when a newer ranking has fewer entries.
  const pages = new URL("page/", root);
  await mkdir(pages, { recursive: true });
  for (const entry of await readdir(pages, { withFileTypes: true })) {
    const path = `page/${entry.name}/index.html`;
    if (entry.isDirectory() && /^\d+$/.test(entry.name) && !docs[path]) {
      await unlink(new URL(path, root)).catch(error => {
        if (error.code !== "ENOENT") throw error;
      });
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await build(await download(process.env.EXPORT_DATA_API_KEY));
}
