import { readFile, writeFile } from "node:fs/promises";
import { checkedBriefing } from "../app/api/news/briefing.mjs";
import { collectOfficialNews } from "../app/api/news/official-news.mjs";
import { verifiedNews } from "../app/api/news/verified-news.mjs";

const [, , file] = process.argv;
if (!file) throw new Error("Pass the working tree's news.json path");

let previous;
try {
  previous = JSON.parse(await readFile(file, "utf8"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

// Slow government portals have a larger deadline in CI than in a page request.
const snapshot = await collectOfficialNews({
  previous,
  fetcher: (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(30_000) }),
});
const verified = checkedBriefing(snapshot, verifiedNews);
await writeFile(file, JSON.stringify({ ...snapshot, verified }) + "\n");
for (const source of snapshot.sources) {
  const latest = source.stories[0]?.date ?? "none";
  console.log(`${source.id}: ${source.error ? "unavailable" : "ok"}, ${source.stories.length} records, latest ${latest}`);
  if (source.error && process.env.GITHUB_ACTIONS) console.log(`::warning::${source.id} unavailable. Keeping last good records.`);
}
const failed = snapshot.sources.filter((source) => source.error);
console.log(`Checked ${snapshot.sources.length} sources, ${failed.length} failed.`);
if (failed.length === snapshot.sources.length) process.exitCode = 1;

// On code pushes check that the separately hosted reader has picked up the LAST
// published snapshot. The file just written here has not yet been pushed.
if (process.env.GITHUB_EVENT_NAME === "push" && previous?.verified?.length) {
  try {
    const res = await fetch("https://global-move-poster-studio.garfield-wu.chatgpt.site/api/news", {
      signal: AbortSignal.timeout(22000), redirect: "error",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const published = data.stories.filter((item) => item.verified);
    const latest = published.map((item) => item.date).sort().at(-1);
    const live = new Map(published.map((item) => [item.id, item]));
    const found = live.has(previous.verified[0].id);
    const matched = previous.verified.filter((item) => live.get(item.id)?.title === item.title).length;
    console.log(`[site-check] ${published.length} checked cards, latest: ${latest}, previous lead found: ${found}, matched: ${matched}/${previous.verified.length}`);
    if (!found || matched !== previous.verified.length) console.warn("::warning::Published site may still be serving an older snapshot.");
  } catch (error) {
    console.warn(`::warning::[site-check] Could not verify public news API: ${error.message}`);
  }
}
