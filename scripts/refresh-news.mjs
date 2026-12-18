import { readFile, writeFile } from "node:fs/promises";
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

const snapshot = await collectOfficialNews({ previous });
// Older deployed clients only read checked cards from snapshot.verified.
// Limit the automatic path to the strictly validated IRCC dataset.
const rounds = snapshot.sources.find((source) => source.id === "ca-rounds")?.stories ?? [];
const checked = new Map([...rounds.filter((story) => story.verified), ...verifiedNews]
  .map((story) => [story.id, story]));
const verified = [...checked.values()].sort((a, b) => b.date.localeCompare(a.date));
await writeFile(file, JSON.stringify({ ...snapshot, verified }) + "\n");
for (const source of snapshot.sources) {
  const latest = source.stories[0]?.date ?? "none";
  console.log(`${source.id}: ${source.error ? "unavailable" : "ok"}, ${source.stories.length} records, latest ${latest}`);
  if (source.error && process.env.GITHUB_ACTIONS) console.log(`::warning::${source.id} unavailable. Keeping last good records.`);
}
const failed = snapshot.sources.filter((source) => source.error);
console.log(`Checked ${snapshot.sources.length} sources, ${failed.length} failed.`);
if (failed.length === snapshot.sources.length) process.exitCode = 1;
