// 燈籠節已結束：不能再進場，但沒開的扭蛋、碎片與香都還能用完。主持人只在還有東西可以處理時出現。
// 碎片原本只能做香，香只能在燈籠節裡點；收掉之後改成照原本的價格做回扭蛋。純邏輯，不匯入主程式。
export const LANTERN_STAGE = "louyang";
export const LANTERN_BALLS = Object.freeze([
  Object.freeze({ ball: 25761, fragment: 22682, cost: 20 }), // 節慶扭蛋
  Object.freeze({ ball: 25764, fragment: 6481, cost: 10 }), // 白素貞扭蛋
  Object.freeze({ ball: 25759, fragment: 11723, cost: 5 }), // 蛇王扭蛋
]);
export const INCENSE = 7555;
/** 香原本保證遇到蛇王，所以 1 支換 1 顆蛇王扭蛋。 */
export const INCENSE_ROW = -1;
const have = (materials, id) => Math.max(0, Math.floor(materials?.[id] ?? 0));
/** 這一列最多可以換幾顆。row：0～2 是碎片，INCENSE_ROW 是香。 */
export const canMake = (materials, row) => row === INCENSE_ROW ? have(materials, INCENSE) : LANTERN_BALLS[row] ? Math.floor(have(materials, LANTERN_BALLS[row].fragment) / LANTERN_BALLS[row].cost) : 0;
/** 還有沒有東西可以處理：沒開的扭蛋、香，或湊得滿一顆的碎片。 */
export const lanternLeft = materials => [INCENSE_ROW, 0, 1, 2].some(row => canMake(materials, row) > 0) || LANTERN_BALLS.some(({ ball }) => have(materials, ball) > 0);
/** 換完之後的素材；不夠就回傳 null，原本的不動。 */
export function makeBalls(materials, row, count) {
  if (!Number.isSafeInteger(count) || count < 1 || count > canMake(materials, row)) return null;
  const [from, paid, to] = row === INCENSE_ROW ? [INCENSE, count, LANTERN_BALLS[2].ball] : [LANTERN_BALLS[row].fragment, LANTERN_BALLS[row].cost * count, LANTERN_BALLS[row].ball];
  return { ...materials, [from]: materials[from] - paid, [to]: have(materials, to) + count };
}

// 燈籠節結束後，限定品改在一般關卡取得，沒有絕版品。只用現有的管道：
//   裝備、卡片、寵物蛋 → 由同階（第 2 階）一般關卡的怪物掉落，太強的一件放第 3 階；造型 → 擊殺小王 200 次、主王 30 次的成就；Shadow 染色 → 高塔樓層。
// 掉落率沿用原本那幾列，不另外訂。純資料與登錄，不匯入主程式。

/** 燈籠節怪物 → 接手牠掉落的怪物（柏伊亞嵐島、斐揚森林、斐揚洞穴）。小怪對小怪、小王對小王、主王對主王。 */
export const HOSTS = Object.freeze({
  leaf_cat: "smokie", the_paper: "sohee", kapha: "merman", chung_e: "bon_gun", stone_shooter: "elder_willow", iron_fist: "horong",
  dancing_dragon: "hyegun", live_peach_tree: "angeling", wanderer: "vagabond_wolf", wooden_golem: "skeleton_general",
  rice_cake_boy: "deviling", spring_rabbit: "cat_o_nine_tail",
  bacsojin: "moonlight", dark_snake_lord: "eddga",
});
/** 頭目卡原本從扭蛋開出，不在怪物身上。 */
export const BOSS_CARDS = Object.freeze({ live_peach_tree: 4217, wanderer: 4210, wooden_golem: 4259, spring_rabbit: 4227, bacsojin: 4372, dark_snake_lord: 4330 });
/** 寵物 → 掉蛋的怪物。一隻怪只能掉一種蛋，所以挑本來沒有寵物的。 */
export const EGG_HOSTS = Object.freeze({ green_maiden: "snake", wanderer: "vagabond_wolf", dark_snake_lord: "eddga" });
/** 數值明顯高過第 2 階的裝備改放第 3 階小王：20813 生存斗篷固定多 40 HP 與每秒 0.3 回血，評分是同階披肩的 1.5 倍。掉落率比照雪熊的伯爵斗篷。 */
export const LATE = Object.freeze({ 20813: { host: "sasquatch", rate: 120 } });
/** 造型 → 要擊殺的頭目。節慶扭蛋的給小王（200 次），白素貞與蛇王扭蛋的給主王（30 次）；5464 素貞娃娃頭飾本來就能靠打白素貞取得。 */
export const HATS = Object.freeze({
  2270: "leib_olmai", 5062: "gef_argiope", 5064: "kobold_axe", 5126: "kobold_hammer", 5177: "kobold_mace", 5213: "orc_village_kobold_leader",
  5360: "sealed_cat_o_nine_tails", 5370: "evil_nymph_queen", 5451: "executioner", 5452: "mysteltainn", 5453: "ogretooth", 5531: "nightmare_lord",
  5867: "mao_guai_lord", 5870: "labyrinth_deviling", 18691: "abysmal_knight", 18703: "tengu", 18707: "rybio_boss", 18718: "loli_ruri",
  19040: "taoist_hermit", 19465: "tao_gunka", 19998: "high_orc", 20033: "fallen_bishop_hibram", 20081: "golem_king", 20450: "succubus_duchess",
  31766: "medusa_queen", 31798: "sasquatch", 31799: "angry_clock", 400633: "lady_solace", 400745: "byorgue", 400919: "dark_priest", 410212: "salamander",
  2206: "goblin_king", 5092: "zealotus", 5149: "kobold_leader", 5285: "timeholder", 5504: "dark_illusion", 20490: "lab_hunter", 31865: "c5f_lady_tanee", 400965: "valkyrie_b1",
  5312: "bungisngis_king", 5364: "dark_lord", 5366: "amon_ra", 5411: "phreeoni", 5911: "memory_of_thanatos", 19103: "morocc_incarnation_true",
  20110: "bakonawa", 400374: "c5f_hardrock_mammoth", 410229: "ungoliant_b1",
});
const KILLS = 200;
/** 主王一場只有一隻，給主王的那 17 件只要 30 次。 */
export const MVP_KILLS = 30;

/** 關卡與掉落都登錄後呼叫一次。gearDrops、cardDrops、extraCards、cosmetics、equipment、achievements 都是遊戲現有的表。 */
export function installLanternDrops({ gearDrops, cardDrops, extraCards, cosmetics, equipment, monsters, achievements, kills }) {
  for (const [from, host] of Object.entries(HOSTS)) {
    const has = new Set((gearDrops[host] ?? []).map(row => row.id));
    // 頭目用 extra：另外判定一次，不會稀釋牠原本的掉落。小怪每件本來就各自判定。moved：沒記階級的舊裝備推算階級時不看這幾列，數值才不會變。
    const added = (gearDrops[from] ?? []).filter(row => !row.extra && !LATE[row.id] && equipment[row.id]?.season && !has.has(row.id))
      .map(({ id, rate }) => ({ id, rate, moved: true, ...monsters[host].boss ? { extra: true } : {} }));
    gearDrops[host] = [...gearDrops[host] ?? [], ...added];
    for (const { id } of added) if (cosmetics[id]?.drop && !cosmetics[id].drop.includes(host)) cosmetics[id].drop.push(host);
    const card = BOSS_CARDS[from] ?? cardDrops[from], cards = extraCards.get(host) ?? [];
    if (card && !cards.some(row => row.id === card)) extraCards.set(host, [...cards, { id: card }]);
  }
  for (const [id, { host, rate }] of Object.entries(LATE)) {
    if (gearDrops[host].some(row => row.id === Number(id))) continue;
    gearDrops[host] = [...gearDrops[host], { id: Number(id), rate, moved: true, extra: true }];
  }
  for (const [id, host] of Object.entries(HATS)) {
    if (cosmetics[id].kills) continue;
    const goal = cosmetics[id].ball === 0 ? KILLS : MVP_KILLS;
    cosmetics[id].kills = [host];
    if (goal !== KILLS) cosmetics[id].killGoal = goal;
    achievements.push({ id: `cos_${id}`, cat: "bosses", name: "{m} ×{n}", desc: "Mata {n} veces a {m}. Premio: un cosmético para todos tus personajes.",
      vars: { m: monsters[host].name, n: goal }, points: 1, goal, progress: kills(host), reward: Number(id) });
  }
}

/** 這隻怪現在會掉的燈籠節卡片，給圖鑑列來源用。 */
export const lanternCards = (host, cardDrops) => Object.entries(HOSTS).filter(([, to]) => to === host).map(([from]) => BOSS_CARDS[from] ?? cardDrops[from]).filter(Boolean);
