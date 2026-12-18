// The published studio reads the checked list independently of raw search results.
// Check only facts present in the official structured data, URL and notice metadata.
// Never infer effective dates, eligibility or cutoffs from a headline.
const months = "january february march april may june july august september october november december".split(" ");
const automatic = "官方数据自动校验";

function checkedMetadata(id, story) {
  if (story.id !== story.sourceUrl) return;
  if (id === "ca-rounds" && story.verified && story.status === automatic) return story;

  if (id === "us-bulletin" && story.dateKind === "issue") {
    const [year, month, day] = story.date.split("-").map(Number);
    const fiscalYear = month >= 10 ? year + 1 : year;
    const expected = `https://travel.state.gov/content/travel/en/legal/visa-law0/visa-bulletin/${fiscalYear}/visa-bulletin-for-${months[month - 1]}-${year}.html`;
    if (day !== 1 || month < 1 || month > 12 || story.sourceUrl !== expected) return;
    return {
      ...story, verified: true, status: automatic,
      title: `美国国务院发布 ${year} 年 ${month} 月签证公告`,
      summary: "本期签证公告列出亲属及职业移民的最终裁定日（表 A）和递交申请日（表 B）。请按出生地和申请类别查看原表，境内调整身份还需核对 USCIS 当月选表。",
      timing: `适用 ${year} 年 ${month} 月，自动校验期号`,
    };
  }

  if (id === "uk-home-office") {
    const match = story.title.match(/^(?:Policy paper: )?Statement of changes to the Immigration Rules: HC (\d+), (\d{1,2}) ([a-z]+) (\d{4})$/i);
    if (!match) return;
    const [, number, day, name, year] = match;
    const month = months.indexOf(name.toLowerCase()) + 1;
    const release = `${year}-${String(month).padStart(2, "0")}-${day.padStart(2, "0")}`;
    const expected = `https://www.gov.uk/government/publications/statement-of-changes-to-the-immigration-rules-hc-${number}-${Number(day)}-${name.toLowerCase()}-${year}`;
    const stamp = Date.parse(release);
    if (story.sourceUrl !== expected || !Number.isFinite(stamp) ||
        new Date(stamp).toISOString().slice(0, 10) !== release || release > story.date) return;
    return {
      ...story, verified: true, status: automatic, topic: "政策",
      title: `英国内政部公布移民规则修订文件 HC ${number}`,
      summary: `英国内政部于 ${year} 年 ${month} 月 ${Number(day)} 日公布本次修订文件。具体变更、各条款生效日期及过渡安排请查阅原文。文件发布日期不代表所有条款在当天生效。`,
      timing: `${release} 首次公布，自动校验文件号及日期`,
    };
  }
}

/** @param {Awaited<ReturnType<typeof import("./official-news.mjs").collectOfficialNews>>} snapshot
 * @param {typeof import("./verified-news.mjs").verifiedNews} editorial
 */
export function checkedBriefing(snapshot, editorial) {
  const checked = new Map();
  const cutoff = Date.parse(snapshot.checkedAt) - 120 * 86400000;
  for (const source of snapshot.sources) {
    for (const story of source.stories) {
      const card = checkedMetadata(source.id, story);
      if (card) checked.set(card.id, card);
    }
  }
  // The latest official figures supersede prior machine extracts, while an
  // explicitly edited briefing for the same link always takes priority.
  for (const story of editorial) {
    if (story.status !== automatic || !checked.has(story.id)) checked.set(story.id, story);
  }
  return [...checked.values()].filter((story) => Date.parse(story.date) >= cutoff)
    .sort((a, b) => b.date.localeCompare(a.date));
}
