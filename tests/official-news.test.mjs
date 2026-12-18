import assert from "node:assert/strict";
import test from "node:test";
import { buildNewsResponse, collectOfficialNews } from "../app/api/news/official-news.mjs";
import { sources } from "../app/api/news/sources.mjs";
import { verifiedNews } from "../app/api/news/verified-news.mjs";

const now = Date.UTC(2026, 10, 25, 12);
const source = (id) => sources.find((item) => item.id === id);
const mockFetch = (responses) => async (url) => new Response(responses[url], {
  status: Object.hasOwn(responses, url) ? 200 : 503,
});

test("uses official publication dates and summaries, and discards invalid or unrelated RSS links", async () => {
  const uk = source("uk-home-office");
  const results = await collectOfficialNews({
    config: [uk], now, fetcher: mockFetch({
      [uk.url]: `<feed>
        <entry><title>Update to work visas &amp; sponsorship</title>
          <link rel="alternate" href="https://www.gov.uk/guidance/work-visas?utm_source=feed"/>
          <published>2026-11-18T00:30:00+13:00</published><updated>2026-11-24T10:00:00Z</updated>
          <summary>&lt;p&gt;The application window opens on 1 December.&lt;/p&gt;</summary></entry>
        <entry><title>New visa programme</title><link href="https://notgov.uk/guidance/visa"/>
          <updated>2026-11-23</updated></entry>
        <entry><title>Police procurement</title><link href="https://www.gov.uk/procurement"/>
          <published>2026-11-23</published></entry>
        <entry><title>Green card update</title><link href="https://www.gov.uk/undated"/></entry>
      </feed>`,
    }),
  });
  const { stories } = buildNewsResponse(results, now);
  assert.equal(stories.length, 1);
  assert.equal(stories[0].id, "https://www.gov.uk/guidance/work-visas");
  assert.equal(stories[0].date, "2026-11-18");
  assert.equal(stories[0].dateKind, "published");
  assert.equal(stories[0].title, "Update to work visas & sponsorship");
  assert.equal(stories[0].summary, "The application window opens on 1 December.");
  assert.equal(stories[0].topic, "工作签");
});

test("retains each source's last good articles and distinguishes failures from a successful check", async () => {
  const hk = source("hk-immd");
  const uk = source("uk-home-office");
  const first = await collectOfficialNews({
    config: [hk], now, fetcher: mockFetch({
      [hk.url]: `<table><tr><td>2026年11月20日</td><td>
        <a href="/hks/press/press-releases/20261120a.html">人才入境计划申请更新</a>
        </td></tr></table>`,
    }),
  });
  const second = await collectOfficialNews({
    config: [hk, uk], now: now + 60_000, previous: first, fetcher: mockFetch({ [uk.url]: "<feed></feed>" }),
  });
  const response = buildNewsResponse(second, now + 60_000);
  assert.equal(response.stories[0].title, "人才入境计划申请更新");
  assert.equal(response.sources[0].error, true);
  assert.equal(response.sources[0].lastSuccess, first.checkedAt);
  assert.equal(response.sources[1].error, false);
});

test("distinguishes the visa bulletin issue month from announcement dates", async () => {
  const us = source("us-bulletin");
  const snapshot = await collectOfficialNews({
    config: [us], now, fetcher: mockFetch({
      [us.url]: `<main><a href="/content/travel/en/legal/visa-law0/visa-bulletin/2027/visa-bulletin-for-december-2026.html">
        Visa Bulletin For December 2026</a></main>`,
    }),
  });
  const story = buildNewsResponse(snapshot, now).stories[0];
  assert.equal(story.topic, "排期");
  assert.equal(story.dateKind, "issue");
  assert.equal(story.date, "2026-12-01");
});

test("reads the actual New Zealand publication date from the linked announcement", async () => {
  const nz = source("nz-inz");
  const url = "https://www.immigration.govt.nz/about-us/news-centre/graduate-visa-update/";
  const snapshot = await collectOfficialNews({
    config: [nz], now, fetcher: mockFetch({
      [nz.url]: `<urlset><url><loc>${url}</loc><lastmod>2026-11-24</lastmod></url></urlset>`,
      [url]: `<meta name="description" content="The work visa is available through enhanced Immigration Online.">
        <main><h1>Graduate Work Visa update</h1><p>Published 23 November 2026</p></main>`,
    }),
  });
  const story = buildNewsResponse(snapshot, now).stories[0];
  assert.equal(story.date, "2026-11-23");
  assert.match(story.summary, /Immigration Online/);
});

test("keeps the verified briefing usable on a source failure and takes precedence over the same raw link", () => {
  const [verified] = verifiedNews;
  const candidate = { ...verified, verified: false, summary: "Feed excerpt", date: "2026-11-24" };
  const snapshot = {
    checkedAt: new Date(now).toISOString(),
    sources: [{
      id: "nz-inz", country: verified.country, source: verified.source,
      lastSuccess: null, error: true, stories: [candidate],
    }],
  };
  const { stories, sources: checks } = buildNewsResponse(snapshot, now, verifiedNews);
  assert.equal(stories.length, verifiedNews.length);
  assert.deepEqual(stories[0], verified);
  assert.equal(stories.filter((story) => story.id === candidate.id).length, 1);
  assert.equal(checks[0].error, true);
  assert.ok(stories.some((story) => story.country === "英国" && story.status === "政府方案"));
});

test("takes new and corrected verified stories from the repository snapshot", async () => {
  const [first, ...rest] = verifiedNews;
  const corrected = { ...first, summary: "Corrected official summary" };
  const previous = { checkedAt: new Date(now - 60000).toISOString(), sources: [], verified: [corrected, ...rest] };
  const refreshed = await collectOfficialNews({ previous, now, config: [] });
  const { stories } = buildNewsResponse(refreshed, now, [first]);
  assert.equal(stories.length, verifiedNews.length);
  assert.deepEqual(stories[0], corrected);
});

test("validates IRCC round data before producing Chinese cards and keeps them if the source breaks", async () => {
  const ca = source("ca-rounds");
  const item = {
    drawNumber: "461", drawDate: "2026-12-17", drawDateFull: "December 17, 2026",
    drawName: "Researchers with Canadian Work Experience, 2026-Version 2",
    drawSize: "500", drawCRS: "518",
    drawNumberURL: "<a href='/content/canadasite/en/immigration-refugees-citizenship/corporate/mandate/policies-operational-instructions-agreements/ministerial-instructions/express-entry-rounds/invitations.html?q=461'>461</a>",
  };
  const check = (round, previous) => collectOfficialNews({
    config: [ca], now: Date.UTC(2026, 11, 18), previous,
    fetcher: mockFetch({ [ca.url]: JSON.stringify({ rounds: [round] }) }),
  });
  const first = await check(item);
  const [card] = first.sources[0].stories;
  assert.equal(card.verified, true);
  assert.match(card.title, /研究人员，最低 518 分/);
  assert.match(card.summary, /500 份/);
  assert.match(card.sourceUrl, /invitations\.html\?q=461$/);
  for (const patch of [{ drawNumber: "460" }, { drawCRS: "1201" }, { drawSize: "" }, { drawDate: "2026-12-16" }]) {
    const next = await check({ ...item, ...patch }, first);
    assert.equal(next.sources[0].error, true);
    assert.deepEqual(next.sources[0].stories, [card]);
  }
});

test("handles a sitemap index and dates outside a notice headline", async () => {
  const nz = source("nz-inz");
  const sg = source("sg-mom");
  const child = "https://www.immigration.govt.nz/articles.xml";
  const article = "https://www.immigration.govt.nz/about-us/news-centre/visa-change";
  const result = await collectOfficialNews({ now, config: [nz, sg], fetcher: mockFetch({
    [nz.url]: `<sitemapindex><sitemap><loc>${child}</loc></sitemap></sitemapindex>`,
    [child]: `<urlset><url><loc>${article}</loc></url></urlset>`,
    [article]: "<main><h1>Work visa update</h1>Published 21 November 2026</main>",
    [sg.url]: `<h3><a href="/newsroom/press-releases/2026/work-pass">Work pass updates</a></h3>${" ".repeat(500)}<div>20 November 2026</div>`,
  }) });
  assert.equal(result.sources[0].stories[0].date, "2026-11-21");
  assert.equal(result.sources[1].stories[0].date, "2026-11-20");
});

test("reads USCIS dates and accepts only State Department issues from the alternate index", async () => {
  const us = source("us-bulletin");
  const agency = source("us-uscis");
  const path = "/content/travel/en/legal/visa-law0/visa-bulletin/2027/visa-bulletin-for-december-2026.html";
  const snapshot = await collectOfficialNews({ now, config: [us, agency], fetcher: mockFetch({
    [us.alternate]: `<a href="https://travel.state.gov${path}">December</a><a href="https://example.org${path}">Spam</a>`,
    [agency.url]: '<rss><item><pubDate>Fri, 11/20/2026 - 10:00</pubDate><title>Visa update</title><link>https://www.uscis.gov/news/update</link></item></rss>',
  }) });
  assert.equal(snapshot.sources[0].stories.length, 1);
  assert.equal(snapshot.sources[0].stories[0].sourceUrl, "https://travel.state.gov" + path);
  assert.equal(snapshot.sources[1].stories[0].date, "2026-11-20");
});

test("parses two-digit RFC 822 years and dates inside government link text", async () => {
  const us = source("us-uscis");
  const nz = source("nz-iaa");
  const au = source("au-sa");
  const snapshot = await collectOfficialNews({ config: [us, nz, au], now: Date.UTC(2026, 11, 18), fetcher: mockFetch({
    [us.url]: "<rss><item><pubDate>Wed, 16 Dec 26 13:06:57 -0500</pubDate><title>Immigration update</title><link>https://www.uscis.gov/newsroom/update</link></item></rss>",
    [nz.url]: '<a href="/about-us/news/update-from-immigration-new-zealand-5/">Update from Immigration New Zealand <span>Date published: 7 December 2026</span><p>Student visas</p></a>',
    [au.url]: '<span>26th Oct 2026</span><h3>Invitations issued - October 2026</h3><a href="/news/invitations-issued-october-2026">Read More</a>',
  }) });
  assert.deepEqual(snapshot.sources.map((entry) => entry.stories[0]?.date), ["2026-12-16", "2026-12-07", "2026-10-26"]);
});

test("checks official metadata without promoting unrelated headlines or superseding editorial reviews", async () => {
  const { checkedBriefing } = await import("../app/api/news/briefing.mjs");
  const uk = source("uk-home-office");
  const us = source("us-bulletin");
  const snapshot = await collectOfficialNews({ config: [uk, us], now: Date.UTC(2026, 11, 18), fetcher: mockFetch({
    [uk.url]: `<feed><entry><title>Policy paper: Statement of changes to the Immigration Rules: HC 791, 10 December 2026</title>
      <link href="https://www.gov.uk/government/publications/statement-of-changes-to-the-immigration-rules-hc-791-10-december-2026"/>
      <updated>2026-12-15</updated></entry>
      <entry><title>Immigration guidance</title><link href="https://www.gov.uk/guidance/news"/><updated>2026-12-16</updated></entry></feed>`,
    [us.url]: '<a href="/content/travel/en/legal/visa-law0/visa-bulletin/2027/visa-bulletin-for-december-2026.html">December</a>',
  }) });
  const cards = checkedBriefing(snapshot, []);
  assert.equal(cards.length, 2);
  assert.match(cards[0].title, /HC 791/);
  assert.equal(cards[1].dateKind, "issue");
  const edited = { ...cards[1], title: "Edited", status: "已发布" };
  assert.equal(checkedBriefing(snapshot, [edited])[1].title, "Edited");
  snapshot.sources[0].stories.find((item) => item.title.includes("HC")).title = "Statement of changes to the Immigration Rules: HC 792, 10 December 2026";
  assert.equal(checkedBriefing(snapshot, []).length, 1);
});
