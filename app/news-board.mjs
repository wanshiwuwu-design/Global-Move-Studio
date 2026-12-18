/** @typedef {import("./page").Story} Story */

/** @param {Pick<Story, "date" | "verified">} a
 *  @param {Pick<Story, "date" | "verified">} b */
export function newestFirst(a, b) {
  return b.date.localeCompare(a.date) || Number(!!b.verified) - Number(!!a.verified);
}

/** The poster has its own order. Polling must never overwrite an edited draft.
 * @param {Story[]} current
 * @param {Omit<Story, "selected">[]} incoming
 * @param {Map<string, Partial<Story>>} edits
 * @param {boolean} keepDraft
 * @returns {Story[]}
 */
export function refreshBoard(current, incoming, edits, keepDraft) {
  const latest = [...incoming].sort(newestFirst);
  const ids = new Set(keepDraft
    ? current.filter((item) => item.selected).map((item) => item.id)
    : latest.filter((item) => item.verified).slice(0, 3).map((item) => item.id));
  const items = new Map(latest.map((item) => [item.id, item]));
  for (const old of current) {
    if (!items.has(old.id) && (ids.has(old.id) || edits.has(old.id))) items.set(old.id, old);
  }
  const ordered = [...new Set([...ids, ...items.keys()])];
  return ordered.map((id) => ({
    ...items.get(id), ...edits.get(id), selected: ids.has(id),
  }));
}
