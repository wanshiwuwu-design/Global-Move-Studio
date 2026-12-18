import assert from "node:assert/strict";
import test from "node:test";
import worker from "../dist/server/index.js";

function request(path) {
  return worker.fetch(
    new Request("http://localhost" + path, { headers: { accept: path === "/" ? "text/html" : "application/json" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("renders the actual studio with the latest view selected and both verification filters", async () => {
  const response = await request("/");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  const html = await response.text();
  assert.match(html, /Global Move Studio/);
  assert.match(html, /aria-pressed="true"[^>]*>最新动态/);
  assert.match(html, /已核验政策/);
  assert.match(html, /官方待核验/);
  assert.match(html, /role="status"/);
});

test("the built API reads the live snapshot and manual refresh picks up new data before the crawl interval", async (t) => {
  const now = Date.now();
  const today = new Date(now).toISOString().slice(0, 10);
  let calls = 0;
  t.mock.method(Date, "now", () => now);
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.match(String(url), /immigration-news\/news.json$/);
    const id = `https://www.gov.uk/news/${++calls}`;
    const checkedAt = new Date(Date.now()).toISOString();
    return Response.json({ checkedAt, sources: [{
      id: "uk-home-office", source: "Home Office", country: "英国", error: false, lastSuccess: checkedAt,
      stories: [{ id, sourceUrl: id, title: "Visa news " + calls, date: today, dateKind: "published", summary: "" }],
    }] });
  });
  const res = await request("/api/news");
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.ok((await res.json()).stories.some((s) => s.title === "Visa news 1"));
  Date.now.mock.mockImplementation(() => now + 20_000);
  await request("/api/news");
  assert.equal(calls, 1);
  const refreshed = await (await request("/api/news?refresh=1")).json();
  assert.equal(calls, 2);
  assert.ok(refreshed.stories.some((s) => s.title === "Visa news 2"));
});
