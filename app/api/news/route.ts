import { buildNewsResponse, collectOfficialNews } from "./official-news.mjs";
import { checkedBriefing } from "./briefing.mjs";
import { verifiedNews } from "./verified-news.mjs";

const snapshotUrl = "https://raw.githubusercontent.com/wanshiwuwu-design/Global-Move-Studio/immigration-news/news.json";
const refreshMs = 15 * 60 * 1000;
type Snapshot = Awaited<ReturnType<typeof collectOfficialNews>>;

let cached: Snapshot | undefined;
let lastRead = 0;
let pending: Promise<Snapshot> | undefined;

async function refreshNews() {
  let snapshot = cached;
  try {
    const response = await fetch(snapshotUrl, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    if (response.ok) {
      const data = (await response.json()) as Snapshot;
      if (Array.isArray(data.sources) && Date.parse(data.checkedAt) > (Date.parse(snapshot?.checkedAt ?? "") || 0)) {
        snapshot = data;
      }
    }
  } catch (error) {
    console.warn("[immigration-news] Background snapshot unavailable", error);
  }
  if (snapshot && Date.now() - Date.parse(snapshot.checkedAt) < refreshMs) return snapshot;
  const fresh = await collectOfficialNews({ previous: snapshot });
  fresh.verified = checkedBriefing(fresh, [...verifiedNews, ...(snapshot?.verified ?? [])]);
  return fresh;
}

export async function GET(request: Request) {
  // Re-read the published file independently of the 15-minute crawl window.
  // A manual refresh bypasses the normal polling cache, with a short cooldown.
  const manual = new URL(request.url).searchParams.get("refresh") === "1";
  const readInterval = manual ? 10_000 : 60_000;
  if (!cached || Date.now() - lastRead >= readInterval) {
    pending ??= refreshNews().then((result) => {
      cached = result;
      lastRead = Date.now();
      return result;
    }).finally(() => {
      pending = undefined;
    });
  }
  const snapshot = (await pending) ?? cached;
  if (!snapshot) return new Response(null, { status: 503 });
  const result = buildNewsResponse(snapshot, Date.now(), verifiedNews);
  const usable = result.stories.length > 0 || snapshot.sources.some((source) => !source.error);
  return Response.json(result, {
    status: usable ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
