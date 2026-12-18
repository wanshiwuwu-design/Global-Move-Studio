import assert from "node:assert/strict";
import test from "node:test";
import { newestFirst, refreshBoard } from "../app/news-board.mjs";

const card = (id, day, verified = true) => ({ id, title: id, date: `2026-12-${day}`, verified });
const old = { ...card("old", 10), selected: true };
const incoming = [old, card("pending", 18, false), card("B", 16), card("A", 17), card("C", 15)];

test("incoming stories refresh a pristine poster, while the library shows all recent notices", () => {
  const board = refreshBoard([old], incoming, new Map(), false);
  assert.deepEqual(board.filter((item) => item.selected).map((item) => item.id), ["A", "B", "C"]);
  assert.equal(board.sort(newestFirst)[0].id, "pending");
  assert.equal(board[0].selected, false);
});

test("refresh preserves edits and the chosen order even if a record left the feed", () => {
  const stale = { ...card("stale", 11), selected: true };
  const edits = new Map([["old", { title: "draft" }]]);
  const board = refreshBoard([stale, old], incoming, edits, true);
  assert.deepEqual(board.filter((item) => item.selected).map((item) => item.title), ["stale", "draft"]);
  assert.equal(board.filter((item) => item.id === "old").length, 1);
  assert.equal(board.sort(newestFirst)[0].id, "pending");
  assert.equal(refreshBoard([], incoming, edits, true).some((item) => item.selected), false);
});
