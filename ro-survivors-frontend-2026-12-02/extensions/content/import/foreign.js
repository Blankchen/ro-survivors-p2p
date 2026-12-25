// 把別的 RO Survivors 版本（漢斯版、其他分站）的存檔轉成這一版看得懂的資料，再併進目前的進度。
// 純資料，不碰畫面；遊戲的登錄表由主程式以 rules 傳入，見 save-transfer.js。
//
// 看得懂的外層格式：
//   { format: "ro-survivors-save", data: { "ro-survivors.characters.v1": [...] } }  匯出的 JSON（任何分站）
//   { rev, doc: { "characters.v1": "[...]" } }                                       漢斯版伺服器回傳的存檔
//   { "characters.v1": ... } 或 { "ro-survivors.characters.v1": ... }                直接從瀏覽器複製的內容
import { glastAdvancement } from "../../../standalone-glast-heim-story.js";
import { MAX_HOLES } from "../items/enhance.js";
import { thirdDefs } from "../jobs/state.js";

const PREFIX = "ro-survivors.", MARK = "import:", LAP_STEP = 1e6; // 漢斯版周目卡片：編號＋周目×1,000,000
const unsafe = new Set(["__proto__", "constructor", "prototype"]);
const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const whole = (value, min, max, fallback = min) => Number.isFinite(value) ? Math.max(min, Math.min(max, Math.floor(value))) : fallback;
const amount = value => whole(value, 0, 1e12, 0);
const safe = (key, value) => { if (unsafe.has(key)) throw Error("Invalid save key"); return value; };
const parse = text => JSON.parse(text, safe);

/** 讀出 { characters, account, pets }；不是 RO Survivors 的存檔就丟出錯誤。 */
export function readForeign(text) {
  const root = parse(text.replace(/^\uFEFF/, "").trim());
  const doc = [root?.data, root?.doc, root?.save?.doc, root].find(box => isRecord(box)
    && ("characters.v1" in box || PREFIX + "characters.v1" in box));
  if (!doc) throw Error("Not a RO Survivors save");
  const read = name => {
    const value = doc[name] ?? doc[PREFIX + name];
    return typeof value === "string" ? parse(value) : value;
  };
  const characters = read("characters.v1"), account = read("account.v1"), pets = read("pets.v1");
  if (!Array.isArray(characters)) throw Error("Invalid characters");
  return {
    characters: characters.filter(c => isRecord(c) && (typeof c.id === "string" || Number.isFinite(c.id)) && typeof c.job === "string" && c.id !== "dev" && !c.dev),
    account: isRecord(account) ? account : {}, pets: isRecord(pets?.pets) ? pets.pets : {},
  };
}

export const localId = id => ("x_" + String(id).replace(/[^\w-]/g, "")).slice(0, 40);
const localUid = uid => ("x_" + uid).slice(0, 96);
const plainId = (id, aliases) => { const base = id > LAP_STEP ? id % LAP_STEP : id; return aliases?.[base] ?? base; };

/** 職業：對方把二轉、三轉放在 promotion；這一版二轉直接寫在 job，三轉另存 thirdJob。 */
function career(from, rules) {
  const known = id => typeof id === "string" && rules.isJob(id);
  const top = String(from.thirdJob?.id ?? from.promotion ?? from.job).replace(/_rank3$/, "");
  const third = thirdDefs.get(top);
  let job = third ? third.from.includes(from.job) ? from.job : third.from[0] : known(top) ? top : from.job;
  if (job === "novice") job = "swordsman";
  if (!known(job)) return null;
  const rank = rules.rank(job), out = { job };
  const jobLevel = whole(from.jobLevel, 1, 999);
  if (rank === 2) {
    out.promotion = job;
    out.standalonePromotion = { version: 1, baseJob: rules.base(job), baseJobLevel: rules.jobCap(rules.base(job)), baseJobExp: 0 };
  }
  if (!third) {
    // 對方同一個欄位存的是目前職業的等級；自己這一版匯出的檔案則可能已經有進階二轉。
    if (from.advancedJob) out.advancedJob = from.advancedJob;
    out.jobLevel = Math.min(jobLevel, rules.jobCap(job, { ...from, ...out }));
    out.jobExp = amount(from.jobExp);
    if (Number.isInteger(from.spec)) out.spec = from.spec;
    if (Number.isInteger(from.secondarySpec)) out.secondarySpec = from.secondarySpec;
    return out;
  }
  // 三轉之前的階段視為已完成，職業等級給滿。
  const step = glastAdvancement({ ...from, job });
  if (step) out.advancedJob = step.id;
  out.jobLevel = rules.jobCap(job, { ...from, ...out });
  out.jobExp = 0;
  const own = isRecord(from.thirdJob), spec = own ? from.spec : from.specs?.[job];
  if (Number.isInteger(spec)) out.spec = spec;
  if (own && Number.isInteger(from.secondarySpec)) out.secondarySpec = from.secondarySpec;
  const talents = own ? from.thirdJob.talents : from.talents;
  out.thirdJob = {
    id: third.id, level: own ? whole(from.thirdJob.level, 1, 999) : jobLevel, exp: amount(own ? from.thirdJob.exp : from.jobExp),
    talents: Object.fromEntries(Object.entries(isRecord(talents) ? talents : {}).filter(([id, n]) => id.startsWith(third.id + ".") && Number.isInteger(n))),
  };
  return out;
}

export function gearPiece(item, rules) {
  if (!isRecord(item) || typeof item.uid !== "string" || !item.uid || !Number.isFinite(item.itemId)) return null;
  const itemId = plainId(item.itemId, rules.aliases);
  if (!rules.gear[itemId]) return null;
  const quality = whole(item.quality, 0, rules.maxQuality, 0), base = rules.sockets(itemId, quality);
  const cards = (Array.isArray(item.cards) ? item.cards : []).map(id => {
    const card = Number.isFinite(id) ? plainId(id) : null;
    return card && rules.cards[card] ? card : null;
  });
  const holes = whole(Math.max(item.holes ?? 0, cards.length - base), 0, MAX_HOLES, 0);
  const extra = cards.splice(base + holes).filter(Boolean);
  while (cards.length < base + holes) cards.push(null);
  const out = { uid: localUid(item.uid), itemId, cards };
  if (quality) out.quality = quality;
  if (holes) out.holes = holes;
  if (item.refine > 0) out.refine = whole(item.refine, 0, 10);
  if (item.star > 0) out.star = whole(item.star, 0, 10);
  if (Array.isArray(item.affixes)) {
    out.affixes = item.affixes.filter(a => isRecord(a) && typeof a.stat === "string" && Number.isFinite(a.value))
      .map(({ stat, value, skill }) => ({ stat, value, ...(typeof skill === "string" ? { skill } : {}) }));
  }
  if (Number.isFinite(item.ilvl)) out.ilvl = whole(item.ilvl, 1, 99);
  if (Number.isFinite(item.tier)) out.tier = whole(item.tier, 1, rules.maxTier);
  return { piece: out, extra, owner: item.owner };
}

function hero(from, rules, uids, inventory) {
  const job = career(from, rules);
  if (!job) return null;
  const look = isRecord(from.look) ? from.look : {}, record = isRecord(from.record) ? from.record : {};
  const index = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
  const name = String(from.name ?? "").replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 16);
  const equipped = {};
  for (const [slot, uid] of Object.entries(isRecord(from.equipped) ? from.equipped : {})) {
    const piece = typeof uid === "string" && inventory.get(uid);
    if (piece && !uids.has(uid) && rules.fits(job.job, piece.itemId, slot)) { equipped[slot] = piece.uid; uids.add(uid); }
  }
  const strings = list => Array.isArray(list) ? [...new Set(list.filter(id => typeof id === "string"))] : [];
  return {
    id: localId(from.id), name: name.length >= 2 ? name : `冒險者${name}`, ...job,
    level: whole(from.level, 1, rules.maxLevel), exp: amount(from.exp), levelRules: whole(from.levelRules, 1, 5, 1),
    stats: Object.fromEntries(Object.entries(isRecord(from.stats) ? from.stats : {}).filter(([, n]) => Number.isFinite(n))),
    talents: Object.fromEntries(Object.entries(isRecord(from.talents) ? from.talents : {}).filter(([id, n]) => rules.talent(id) && Number.isInteger(n) && n > 0)),
    look: rules.fixLook(job.job, { gender: look.gender === "f" ? "f" : "m", hair: index(look.hair), hairColor: index(look.hairColor), cloth: index(look.cloth) }),
    record: Object.fromEntries(["bestTime", "bestLevel", "bestKills", "totalKills", "runs", "wins"].map(key => [key, amount(record[key])])),
    equipped, starterGiven: true, createdAt: Number.isFinite(from.createdAt) ? from.createdAt : Date.now(),
    mvpsDefeated: strings(from.mvpsDefeated).map(id => rules.monsterAliases?.[id] ?? id),
    stagesCleared: strings(from.stagesCleared).filter(rules.isStage),
    ...(typeof from.pet === "string" && rules.isPet(from.pet) ? { pet: from.pet } : {}),
  };
}

/** 轉成這一版的資料。skipped 記下這一版沒有、所以沒帶過來的件數。 */
export function convert(foreign, rules) {
  const { account } = foreign, pieces = new Map(), cards = {}, skipped = { characters: 0, gear: 0, cards: 0 };
  const addCard = (id, count) => { cards[id] = (cards[id] ?? 0) + count; };
  const known = new Set(foreign.characters.map(c => String(c.id)));
  const bag = [...(Array.isArray(account.inventory) ? account.inventory : []),
    ...foreign.characters.flatMap(c => Array.isArray(c.inventory) ? c.inventory : [])];
  for (const item of bag) {
    const result = gearPiece(item, rules);
    if (!result || result.owner !== undefined && !known.has(String(result.owner))) { skipped.gear++; continue; }
    if (pieces.has(item.uid)) continue;
    if (result.owner !== undefined) result.piece.owner = localId(result.owner);
    result.extra.forEach(id => addCard(id, 1));
    pieces.set(item.uid, result.piece);
  }
  for (const [id, count] of [account.cards, ...foreign.characters.map(c => c.cards)].filter(isRecord).flatMap(Object.entries)) {
    if (!(amount(count) > 0)) continue;
    const card = plainId(Number(id));
    if (rules.cards[card]) addCard(card, amount(count)); else skipped.cards += amount(count);
  }
  const worn = new Set(), characters = [];
  for (const from of foreign.characters) {
    const made = hero(from, rules, worn, pieces);
    if (made && !characters.some(c => c.id === made.id)) characters.push(made); else skipped.characters++;
  }
  const materials = Object.fromEntries(Object.entries(isRecord(account.materials) ? account.materials : {})
    .filter(([id, count]) => rules.isMaterial(id) && amount(count) > 0).map(([id, count]) => [id, amount(count)]));
  const pets = Object.fromEntries(Object.entries(foreign.pets).filter(([id, pet]) => rules.isPet(id) && isRecord(pet))
    .map(([id, pet]) => [id, { intimacy: whole(pet.intimacy, 0, 1000, 250), at: Number.isFinite(pet.at) ? pet.at : Date.now() }]));
  return { characters, inventory: [...pieces.values()], cards, kafra: amount(account.kafra), materials, pets, skipped };
}

/** 卡片與材料只有數量、沒有編號。記下上次帶進來多少，同一份存檔再匯入一次只補差額。 */
function readMark(unlocks) {
  try { return parse(unlocks.find(key => typeof key === "string" && key.startsWith(MARK)).slice(MARK.length)); } catch { return {}; }
}
function topUp(target, incoming, before) {
  const next = { ...target }, mark = { ...before };
  for (const [id, count] of Object.entries(incoming)) {
    const more = count - (before?.[id] ?? 0);
    if (more > 0) { next[id] = (next[id] ?? 0) + more; mark[id] = count; }
  }
  return [next, mark];
}

/**
 * 併進目前的存檔內容（save.data 的格式），回傳新的一份，原本的不動。
 * chosen 是要帶入的角色 id；已經匯入過的角色會被對方的資料覆蓋，其他角色都保留。
 */
export function merge(data, incoming, chosen, maxCharacters) {
  const key = name => `${PREFIX}${name}.v1`;
  const characters = [...(data[key("characters")] ?? [])], account = { ...data[key("account")] };
  const names = new Set(characters.map(c => c.name.toLowerCase()));
  for (const made of incoming.characters.filter(c => chosen.has(c.id))) {
    const index = characters.findIndex(c => c.id === made.id);
    if (index >= 0) {
      const { name, slot, createdAt } = characters[index];
      characters[index] = { ...made, name, slot, createdAt };
      continue;
    }
    const used = new Set(characters.map(c => c.slot));
    let slot = 0;
    while (used.has(slot)) slot++;
    if (slot >= maxCharacters) throw Error("No free character slot");
    let name = made.name;
    for (let n = 2; names.has(name.toLowerCase()); n++) name = `${made.name.slice(0, 13)}_${n}`;
    names.add(name.toLowerCase());
    characters.push({ ...made, name, slot });
  }
  const ids = new Set(characters.map(c => c.id)), inventory = [...(account.inventory ?? [])];
  const have = new Set(inventory.map(item => item.uid));
  for (const piece of incoming.inventory) {
    if (!have.has(piece.uid) && (piece.owner === undefined || ids.has(piece.owner))) { inventory.push(piece); have.add(piece.uid); }
  }
  const mark = readMark(account.unlocks ?? []);
  const [cards, cardMark] = topUp(account.cards ?? {}, incoming.cards, mark.cards);
  const [materials, materialMark] = topUp(account.materials ?? {}, incoming.materials, mark.materials);
  const [{ kafra }, kafraMark] = topUp({ kafra: account.kafra ?? 0 }, { kafra: incoming.kafra }, { kafra: mark.kafra ?? 0 });
  const unlocks = (account.unlocks ?? []).filter(id => typeof id !== "string" || !id.startsWith(MARK));
  unlocks.push(MARK + JSON.stringify({ cards: cardMark, materials: materialMark, kafra: kafraMark.kafra }));
  const next = { ...data, [key("characters")]: characters, [key("account")]: { ...account, inventory, cards, materials, kafra, unlocks } };
  if (Object.keys(incoming.pets).length) {
    const saved = data[key("pets")] ?? {};
    next[key("pets")] = { ...saved, pets: { ...incoming.pets, ...saved.pets } };
  }
  return next;
}
