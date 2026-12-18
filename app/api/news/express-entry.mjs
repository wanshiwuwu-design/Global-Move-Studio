// Only structured IRCC round results can produce these machine-checked cards.
// Never promote arbitrary scraped headlines or summaries to the checked list.
const invitationPage = "https://www.canada.ca/en/immigration-refugees-citizenship/corporate/mandate/policies-operational-instructions-agreements/ministerial-instructions/express-entry-rounds/invitations.html";
const programs = new Map([
  ["provincial nominee program", "省提名"],
  ["canadian experience class", "加拿大经验类"],
  ["federal skilled worker program", "联邦技术移民"],
  ["federal skilled trades program", "联邦技工"],
  ["french-language proficiency", "法语能力"],
  ["researchers with canadian work experience", "具有加拿大工作经验的研究人员"],
  ["skilled military recruits", "军队技术人才"],
  ["healthcare and social services occupations", "医疗及社会服务职业"],
  ["stem occupations", "科学、技术、工程和数学职业"],
  ["senior managers with canadian work experience", "具有加拿大工作经验的高级管理人员"],
  ["trades occupations", "技工职业"],
  ["trade occupations", "技工职业"],
  ["education occupations", "教育职业"],
  ["transport occupations", "运输职业"],
  ["general", "综合邀请"],
]);

/** @returns {Array<(typeof import("./verified-news.mjs").verifiedNews)[number]>} */
export function parseRounds(body, now) {
  const { rounds } = JSON.parse(body);
  if (!Array.isArray(rounds) || !rounds.length) throw new Error("Missing IRCC rounds");
  const results = [];
  for (const round of rounds) {
    const { drawNumber, drawNumberURL, drawDate, drawName, drawSize, drawCRS, drawDateFull } = round;
    const stamp = Date.parse(drawDate);
    if (stamp < now - 120 * 86400000) continue;
    const size = String(drawSize);
    const code = String(drawNumber);
    const crs = Number(drawCRS);
    const name = typeof drawName === "string" ? drawName.trim() : "";
    const link = drawNumberURL?.match(/href=['"]([^'"]+)['"]/i)?.[1];
    if (!/^[1-9]\d{0,5}$/.test(code) ||
        ![invitationPage, invitationPage.replace(".ca/en/", ".ca/content/canadasite/en/")]
          .some((base) => link === base.replace("https://www.canada.ca", "") + "?q=" + code || link === base + "?q=" + code) ||
        !/^\d{4}-\d\d-\d\d$/.test(drawDate) || !Number.isFinite(stamp) ||
        new Date(stamp).toISOString().slice(0, 10) !== drawDate || stamp > now ||
        Date.parse(drawDateFull + " UTC") !== stamp ||
        !/^(?:[1-9]\d{0,5}|[1-9]\d{0,2},\d{3})$/.test(size) ||
        !/^\d{1,4}$/.test(String(drawCRS)) || crs > 1200 ||
        !name || name.length > 140 || /[<>]/.test(name)) {
      if (!results.length) throw new Error("IRCC latest round did not pass validation");
      continue;
    }
    const key = name.replace(/,?\s+20\d\d[- ]version\s+\d+$/i, "").toLowerCase();
    const program = programs.get(key) ?? name;
    const count = Number(size.replace(",", "")).toLocaleString("en-US");
    const sourceUrl = invitationPage + "?q=" + code;
    results.push({
      id: sourceUrl, sourceUrl, country: "加拿大", flag: "🇨🇦", region: "北美", topic: "永居",
      title: `快速通道第 ${code} 轮｜${program}，最低 ${crs} 分`,
      summary: `加拿大移民部本轮共发出 ${count} 份永久居留申请邀请，获邀者最低综合排名系统（CRS）分数为 ${crs} 分。达到最低分的同分申请人还需核对本轮的入池时间分界。`,
      date: drawDate, dateKind: "published", source: "加拿大移民部 IRCC",
      verified: true, status: "官方数据自动校验", timing: `${drawDate} 发出邀请`,
    });
  }
  if (!results.length) throw new Error("No recent IRCC rounds");
  return results.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20);
}
