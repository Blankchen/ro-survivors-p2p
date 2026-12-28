// 一鍵裝備：從共用背包與卡冊挑出這個角色能用、裝備分數最高的一套。只算出計畫，不改動傳入的角色。
//
// kit（由主程式提供）：
//   slots                    部位代號，依處理順序
//   define(itemId)           裝備定義 { slot, wtype }
//   usable(item)             職業、性別、歸屬都符合，而且沒有被其他角色或傭兵穿著
//   fits(slot, def)          這件能不能放進這個部位
//   twoHanded(def)           是否為雙手武器
//   score(item)              裝備分數（含 item.cards）
//   cardFits(card, def)      卡片能不能插進這類裝備
//   cardScore(card)          卡片分數
//   unique(card)             同一角色只有一張有效
//   group(card)              一起算「只有一張」的群組；沒給就是同名卡自己一組

/** 回傳 { equipped: { 部位: uid }, cards: { uid: [卡片或 null] } }。 */
export function planEquipment(character, kit) {
  const items = new Map(character.inventory.map(item => [item.uid, item]));
  const worn = new Set(Object.values(character.equipped).filter(uid => items.has(uid)));
  const current = slot => items.get(character.equipped[slot]);
  // 能動用的卡片：卡冊裡的，加上自己身上的。沒穿的裝備上的卡片只有選中那件時才算。
  const pool = new Map(Object.entries(character.cards ?? {}).map(([id, count]) => [Number(id), count]));
  const add = (cards, step) => { for (const id of cards) if (id) pool.set(id, (pool.get(id) ?? 0) + step); };
  for (const uid of worn) add(items.get(uid).cards, 1);

  const used = new Set(), unique = new Set(), key = id => kit.group?.(id) ?? id, plan = { equipped: {}, cards: {} };

  function bestCards(item, def) {
    const own = worn.has(item.uid) ? [] : item.cards.filter(Boolean);
    const left = new Map(pool), once = new Set(unique), chosen = [];
    for (const id of own) left.set(id, (left.get(id) ?? 0) + 1);
    const ranked = [...left.keys()].filter(id => left.get(id) > 0 && kit.cardFits(id, def))
      .map(id => ({ id, score: kit.cardScore(id), kept: item.cards.includes(id) }))
      .filter(card => card.score > 0 || card.kept)
      .sort((a, b) => b.score - a.score || b.kept - a.kept || a.id - b.id);
    for (const { id } of ranked) while (chosen.length < item.cards.length && left.get(id) > 0 && !once.has(key(id))) {
      chosen.push(id);
      left.set(id, left.get(id) - 1);
      if (kit.unique(id)) once.add(key(id));
    }
    return item.cards.map((_, i) => chosen[i] ?? null);
  }

  function choose(slot, accept) {
    let best = null;
    for (const item of items.values()) {
      const def = kit.define(item.itemId);
      if (!def || used.has(item.uid) || !kit.fits(slot, def) || !kit.usable(item) || !accept(def)) continue;
      const cards = bestCards(item, def), score = kit.score({ ...item, cards }), kept = character.equipped[slot] === item.uid;
      if (!best || score > best.score || score === best.score && kept) best = { item, def, cards, score };
    }
    if (!best) return null;
    if (!worn.has(best.item.uid)) add(best.item.cards, 1);
    add(best.cards, -1);
    for (const id of best.cards) if (id && kit.unique(id)) unique.add(key(id));
    used.add(best.item.uid);
    plan.equipped[slot] = best.item.uid;
    plan.cards[best.item.uid] = best.cards;
    return best.def;
  }

  // 天賦與技能跟著武器類型走，所以已經拿著的武器只換同類型、同樣單手或雙手的。
  const definition = item => item && kit.define(item.itemId);
  const like = held => def => !held || def.slot === held.slot && def.wtype === held.wtype && kit.twoHanded(def) === kit.twoHanded(held);
  const weapon = kit.slots.includes("weapon") ? choose("weapon", like(definition(current("weapon")))) : null;
  for (const slot of kit.slots) {
    if (slot === "weapon" || slot === "shield" && weapon && kit.twoHanded(weapon)) continue;
    choose(slot, slot === "shield" ? like(definition(current("shield"))) : () => true);
  }
  return plan;
}

/** 計畫與現況的差別：換幾件、幾件的卡片有變。 */
export function planChanges(character, plan) {
  const items = new Map(character.inventory.map(item => [item.uid, item]));
  const before = new Set(Object.values(character.equipped)), sorted = cards => cards.filter(Boolean).sort((a, b) => a - b).join();
  const uids = Object.values(plan.equipped);
  return { gear: uids.filter(uid => !before.has(uid)).length, cards: uids.filter(uid => sorted(items.get(uid).cards) !== sorted(plan.cards[uid])).length };
}

/** 把計畫套到角色上。卡片先全部收回卡冊再插，張數不會多也不會少。 */
export function applyPlan(character, plan) {
  const items = new Map(character.inventory.map(item => [item.uid, item])), album = character.cards;
  for (const uid of new Set([...Object.values(character.equipped), ...Object.values(plan.equipped)])) {
    const item = items.get(uid);
    if (item) item.cards = item.cards.map(id => { if (id) album[id] = (album[id] ?? 0) + 1; return null; });
  }
  for (const slot of Object.keys(character.equipped)) delete character.equipped[slot];
  Object.assign(character.equipped, plan.equipped);
  for (const [uid, cards] of Object.entries(plan.cards)) items.get(uid).cards = cards.map(id => {
    if (!id || !(album[id] > 0)) return null;
    if (!--album[id]) delete album[id];
    return id;
  });
}

/** 套卡一鍵裝上：裝備不換，只重排身上的卡。tags 依序是主流派（湊 6 張）與副流派（湊 4 張），剩下的洞放分數最高的卡。kit 另外要 tagsOf(card)；kit.first 是要先放的卡 [{ match, goal }]，各放到 goal 種為止（副官、群聚用）。 */
export function planTagCards(character, tags, kit) {
  const items = new Map(character.inventory.map(item => [item.uid, item])), pool = new Map(Object.entries(character.cards ?? {}).map(([id, n]) => [Number(id), n]));
  const worn = kit.slots.map(slot => items.get(character.equipped[slot])).filter((item, i, all) => item && all.indexOf(item) === i), holes = [], once = new Set(), key = id => kit.group?.(id) ?? id;
  for (const item of worn) item.cards.forEach((id, i) => { holes.push({ uid: item.uid, i, def: kit.define(item.itemId), card: null }); if (id) pool.set(id, (pool.get(id) ?? 0) + 1); });
  const put = id => {
    if (!(pool.get(id) > 0) || kit.unique(id) && once.has(key(id))) return false;
    const hole = holes.find(h => !h.card && kit.cardFits(id, h.def));
    if (!hole) return false;
    hole.card = id; pool.set(id, pool.get(id) - 1);
    if (kit.unique(id)) once.add(key(id));
    return true;
  };
  const ranked = [...pool.keys()].sort((a, b) => kit.cardScore(b) - kit.cardScore(a) || a - b), count = tag => new Set(holes.map(h => h.card).filter(id => id && kit.tagsOf(id).includes(tag))).size;
  for (const { match, goal } of kit.first ?? []) { let n = 0; for (const id of ranked) if (n < goal && match(id) && !holes.some(h => h.card === id) && put(id)) n++; }
  [[tags[0], 6], [tags[1], 4]].forEach(([tag, goal]) => { if (tag) for (const id of ranked) if (count(tag) < goal && kit.tagsOf(id).includes(tag) && !holes.some(h => h.card === id)) put(id); });
  for (const id of ranked) if (kit.cardScore(id) > 0) while (put(id));
  const cards = Object.fromEntries(worn.map(item => [item.uid, item.cards.map(() => null)]));
  for (const h of holes) cards[h.uid][h.i] = h.card;
  return { equipped: { ...character.equipped }, cards };
}
