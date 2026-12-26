// 圖鑑卡片的卡圖：每張都有檔案、沒有多餘的檔案，撞號的卡不能直接拿自己的編號。
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { cardImage, officialCard } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/card-art.js";
const root = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
const data = JSON.parse(readFileSync(new URL("extensions/content/data/items-cards.json", root), "utf8")), cards = Array.isArray(data) ? data : Object.values(data)[0];

test("312 張卡都有卡圖，只有官方沒出過的 6 張用通用卡面", () => {
  assert.equal(cards.length, 312);
  for (const card of cards) assert.ok(existsSync(new URL("assets/" + cardImage(card), root)), card.name);
  assert.deepEqual(cards.filter(card => !officialCard(card.id)).map(card => card.id).sort(), [4642, 4669, 4670, 4671, 4996, 4998]);
  const used = new Set(cards.map(cardImage).filter(path => path.includes("/official/")).map(path => path.split("/").at(-1)));
  assert.deepEqual(readdirSync(new URL("assets/cards/official/", root)).sort(), [...used].sort());
});
test("遊戲自編的 ID 會和官方別張卡撞號，必須另外指定", () => {
  for (const { id, name } of cards) if (id >= 4640 && id <= 4692 || id >= 4968 && id <= 4998) assert.notEqual(officialCard(id), id, name);
});
