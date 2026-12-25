// 把 wiki 的關卡與怪物換算成本遊戲用的精簡資料。
//   HANS_DATA=<資料夾> node scripts/wiki/stages.mjs
// 讀取：HANS_DATA/catalog.json、stages-art.txt（外觀對照）、stages-game.json（本遊戲既有數值）
// 輸出：extensions/content/data/{stages-monsters,stages-maps,aliases-stages}.json
//
// 換算公式（只取第一周目的關卡名單；wiki 沒有逐隻血量，所以由關卡位置、階級與體型推得）
//   n        = 關卡在難度階梯的位置。古城監獄 9、深淵之湖 10，新關卡從 11 起每關加 1
//   小怪      hp = 4200 × 體型係數，damage = 43 × 體型係數；實際強度由關卡的 curve 決定
//             體型係數：速度越慢血越厚（≤90 1.25、≤110 1.1、≤130 .95、其餘 .85），傷害相反
//   curve     mult = 1.3×1.15×1.1×1.12^n（n≤12），之後每關乘 GROWTH[章].mob
//             hpMult = 1.1^(n-6)（n≤12），之後每關乘 1.02
//   MVP       hp = 7,800,000 × 1.08^(n-10)（n≤12），之後每關乘 GROWTH[章].boss
//             damage = 181 × 1.04^(n-10)（n≤12），之後每關乘 GROWTH[章].hit
//   小頭目    一關 k 隻合計約為 MVP 的 0.95 倍血量，越後面越厚；傷害為 MVP 的 .74～.86 倍
//   出場時間  wiki 秒數 × 540 ÷ wiki 最後一隻的秒數，取整到 5 秒（本遊戲 T4 起一場 720 秒，MVP 在 540 秒）
import { readFile, writeFile } from "node:fs/promises";

const here = new URL("./", import.meta.url);
const out = new URL("../../ro-survivors-frontend-2026-12-02/extensions/content/data/", here);
const source = process.env.HANS_DATA;
if (!source) throw Error("請設定 HANS_DATA");
const wiki = JSON.parse(await readFile(`${source}/catalog.json`, "utf8"));
const game = JSON.parse(await readFile(new URL("stages-game.json", here), "utf8"));
const wikiMonsters = new Map(Object.values(wiki.monsters).map(m => [m.id, m]));
const wikiStages = Object.values(wiki.stages);

// 同一隻怪物、兩邊 ID 不同。
const ALIASES = {
  skeleton_prisoner: "skel_prisoner", clock_tower_manager: "c_tower_manager", giant_whisper: "whisper_boss",
  stormy_knight: "knight_of_windstorm", myst_case: "mystcase", christmas_goblin: "xmas_goblin", christmas_cookie: "cookie_xmas",
  baby_hatii: "garm_baby", hatii: "garm", evil_snake_lord: "dark_snake_lord", zhu_po_long: "dancing_dragon",
  green_maiden: "chung_e", white_lady: "bacsojin", enchanted_peach_tree: "live_peach_tree", dumpling_child: "rice_cake_boy",
  novus_novus: "novus_yellow", ferus_ferus: "ferus_green", acidus_acidus: "acidus_silver", detardeurus: "detale", maya_purple: "maya",
  egnigem_cenia: "ygnizem", wickebine_tres: "whikebain", armeyer_dinze: "armaia", laurell_weinder: "rawrel",
  errende_ebecee: "erend", kavach_icarus: "kavac",
};
// wiki 關卡在本遊戲已有對應者，只補怪物，不新增關卡。
const EXISTING = {
  prontera: "prontera", sewer: "sewer", sunken: "sunken", byalan: "byalan", payon: "payon", payon_cave: "payon_cave",
  prt_castle: "prt_castle", orcs: "orc_village", pyramid: "pyramid", maze: "labyrinth", xmas: "xmas", louyang: "louyang",
  c2_gef: "geffen_dungeon", c2_clock: "clock_tower", c2_abyss: "abyss_03",
};
// 新關卡：[英文名, 地圖, 色調, 音樂, 選關圖, 額外]。順序就是難度順序。
const STAGES = {
  c2_glast: ["Glast Heim Monastery", "gl_chyard", "dusk", "glast_heim", "glast_heim"],
  c2_nif: ["Niflheim Fields", "payon_field", "nether", "glast", "payon"],
  c3_amatsu: ["Amatsu Night Parade", "festival", "violet", "louyang", "louyang"],
  c3_gefenia: ["Gefenia Masquerade", "gef_fild08", "rose", "geffen", "geffen"],
  c3_thor: ["Thor Volcano", "payon_cave", "ember", "ant_hell", "payon_cave"],
  c3_thanatos: ["Thanatos Tower", "c_tower2", "moon", "clock_tower", "clock_tower"],
  c4_juperos: ["Juperos Ruins", "gl_knt01", "cyan", "biolab_b1", "gl_knt01"],
  c4_kiel: ["Kiel's Robot Factory", "c_tower2", "amber", "clock_tower", "clock_tower"],
  c4_biolab: ["Biolaboratory", "lhz_dun01", null, "biolab_b1", "biolab_b1"],
  c4_biolab3: ["Biolaboratory Depths", "lhz_dun01_arena", "crimson", "biolab_b1", "biolab_b1"],
  c4f_dongzhi: ["Winter Solstice", "xmas_fild01", null, "xmas", "xmas", { side: true }],
  c4f_newyear: ["New Year Festival", "festival", "lantern", "louyang", "louyang", { side: true }],
  c5_sograt: ["Sograt Sandstorm", "byalan_field", "sand", "field", "byalan"],
  c5_anthell: ["Ant Queen's Nest", "anthell02", null, "ant_hell", "ant_hell"],
  c5_sphinx: ["Sphinx Trial", "pyramid", "gold", "labyrinth", "pyramid"],
  c5_rift: ["Dimensional Rift", "gl_chyard", "abyss", "glast", "glast_heim"],
  c5f_frost: ["Long Night of the Icefield", "xmas_fild01", null, "xmas", "xmas", { side: true }],
  c5f_lunar: ["Lunar Gathering", "prontera_field", "lantern", "louyang", "prontera", { side: true }],
  bd1_ma_fild: ["Malaya Wilds", "pay_fild08", "jungle", "payon", "payon"],
  bd1_ma_buwaya: ["Buwaya Cave", "payon_cave", "jungle", "payon_cave", "payon_cave"],
  bd1_ma_turtle: ["Turtle Island", "byalan_field", "lagoon", "byalan", "byalan"],
  bd1_ma_hosp: ["Bangungot Hospital", "gl_prison1", "sick", "biolab_b1", "gl_prison1"],
  bd1_ma_lake: ["Lake Bakonawa", "gef_fild09_sur", "moon", "sunken", "goblin_camp"],
  bd1_lava_f1: ["Scorched Sograt", "gef_fild10", "ember", "field", "orc_village"],
  bd1_lava_b: ["Lava Cavern", "payon_cave", "ember", "ant_hell", "payon_cave"],
  bd1_marsh_f1: ["Webbed Marsh", "geffen_field", "storm", "geffen", "geffen"],
  bd1_marsh_b: ["Thunder Hive", "anthell02", "storm", "ant_hell", "ant_hell"],
  bd1_relic_f1: ["Abbey of the Dead", "gl_chyard", "dusk", "glast_heim", "glast_heim"],
  bd1_relic_b: ["Fallen Valkyrie's Sanctum", "gl_knt01", "gold", "glast", "gl_knt01"],
  bd1_phant_f1: ["Stopped Clock Tower", "c_tower2", "violet", "clock_tower", "clock_tower"],
  bd1_phant_b: ["Corridor of Time", "pyramid", "violet", "labyrinth", "pyramid"],
};
// 起點取自各地圖既有關卡的起點；沒有的用地圖預設起點或中心，引擎會再移到最近的可走格。
const STARTS = {
  gl_chyard: [150, 240], payon_field: [140, 140], festival: [136, 164], gef_fild08: [190, 119], payon_cave: [172, 260],
  c_tower2: [107, 68], gl_knt01: [74, 102], lhz_dun01: [92, 147], lhz_dun01_arena: [64, 68], xmas_fild01: [103, 169],
  byalan_field: [140, 140], anthell02: [234, 241], pyramid: [102, 163], prontera_field: [140, 140], pay_fild08: [144, 244],
  gl_prison1: [52, 92], gef_fild09_sur: [200, 186], gef_fild10: [200, 320], geffen_field: [136, 136],
};
const CHAPTERS = {
  2: { tier: 4, levels: [80, 88] }, 3: { tier: 5, levels: [88, 96] }, 4: { tier: 6, levels: [95, 99] },
  5: { tier: 7, levels: [97, 99] }, 60: { tier: 8, levels: [98, 99] },
};
const GROWTH = {
  3: { mob: 1.06, boss: 1.07, hit: 1.035 }, 4: { mob: 1.05, boss: 1.06, hit: 1.03 },
  5: { mob: 1.04, boss: 1.05, hit: 1.025 }, 60: { mob: 1.02, boss: 1.02, hit: 1.012 },
};
// 來源只有英文名的怪物，中文名自己取。
const NAMES_ZH = { assaulter_captain: "風靈龜隊長", manananggal_queen: "瑪那能革夜后", engkanto_elder: "昂坎圖長老" };
// 和同場另一隻怪物共用同一張圖的既有怪物，用染色區分。
const TINTS = { maya_purple: 0xb070ff };
const NAMES_EN = {
  c4f_dumpling: "Dumpling Child", c4f_xmas_cookie: "Christmas Cookie", c4f_peach_tree: "Enchanted Peach Tree",
  c5f_seal: "Baby Seal", c5f_new_year_doll: "New Year Doll", kiel_d01: "Kiel-D-01", rsx_0806: "RSX-0806", gemini_s58: "Gemini-S58",
  fallen_bishop_hibram: "Fallen Bishop Hibram", bd1: "", dame_of_sentinel: "Dame of Sentinel", lord_knight_seyren: "Lord Knight Seyren",
  whitesmith_howard: "Whitesmith Howard", assassin_cross_eremes: "Assassin Cross Eremes", nydhog_memory1_1: "Memory of Nydhogg",
  nidhoggrs_shadow: "Nidhoggr's Shadow", morocc_incarnation_1: "Incarnation of Morocc: Wrath", morocc_incarnation_2: "Incarnation of Morocc: Shadow",
  morocc_incarnation_3: "Incarnation of Morocc: Undeath", morocc_incarnation_true: "Incarnation of Morocc: True Form", solider: "Solider",
  mg_amdarais: "Shadow Amdarais", mg_corruption_root: "Corrupted Root", wakwak_giant_e: "Giant Wakwak", wakwak_giant: "Giant Wakwak Alpha",
  maya_purple: "Purple Maya", false_angel: "False Angel", deviace: "Deviace",
};
const SHOT = {
  arrow: { range: 360, cd: 4.2, warn: 0, windup: .3, radius: 0, fx: "fx_arrow", arrow: 560 },
  bullet: { range: 380, cd: 4.4, warn: 0, windup: .35, radius: 0, fx: "fx_magicbullet", arrow: 620 },
  magic: { range: 320, cd: 4.2, warn: 0, windup: .3, radius: 0, fx: "fx_magicbullet", arrow: 420 },
  fire: { range: 315, cd: 4, warn: 1.4, windup: .35, radius: 48, fx: "fx_firepillar" },
  bolt: { range: 340, cd: 4.2, warn: 1.3, windup: .3, radius: 50, fx: "fx_lightningspear" },
  holy: { range: 315, cd: 4.4, warn: 1.4, windup: .35, radius: 46, fx: "fx_magicbullet", arrow: 400 },
  poison: { range: 320, cd: 3.6, warn: 1.4, windup: .2, radius: 40, fx: "fx_hydra_atk" },
};

const round = (value, step) => Math.round(value / step) * step;
const title = id => id.replace(/^(c\d+f?|bd1|md|mg|raid)_/, "").replace(/_(b1|e)$/, "").split("_")
  .map(word => ["of", "the", "under"].includes(word) ? word : word[0].toUpperCase() + word.slice(1)).join(" ");
const unprefixed = id => {
  const base = id.replace(/^c\d+f?_/, "").replace(/_b1$/, "");
  const known = { xmas_cookie: "christmas_cookie", dumpling: "dumpling_child", peach_tree: "enchanted_peach_tree" }[base] ?? base;
  return known !== id && wikiMonsters.has(known) ? known : undefined;
};

const art = new Map();
for (const line of (await readFile(new URL("stages-art.txt", here), "utf8")).split(/\r?\n/)) {
  if (!line || line.startsWith("#")) continue;
  const [id, sprite, tint, scale, traits, shot] = line.split(" ");
  if (art.has(id)) throw Error(`外觀對照重複：${id}`);
  if (!wikiMonsters.has(id)) throw Error(`wiki 沒有這隻怪物：${id}`);
  if (!game.sprites.includes(sprite)) throw Error(`沒有這個圖集：${sprite}（${id}）`);
  if (shot && !SHOT[shot]) throw Error(`未知的遠程類型：${shot}（${id}）`);
  art.set(id, { sprite, tint: tint === "-" ? undefined : parseInt(tint, 16), scale: scale === "-" ? undefined : Number(scale),
    traits: traits.split("/"), shot });
}

// ---- 關卡 ----
let n = 10, mult = 1.3 * 1.15 * 1.1 * 1.12 ** 10, hpMult = 1.1 ** 4, bossHp = 7800000, bossHit = 181, previous = "gl_prison1";
const stages = [], home = new Map();
const byChapter = chapter => wikiStages.filter(s => STAGES[s.id] && s.chapter === chapter).length;
const seen = {};
for (const id of Object.keys(STAGES)) {
  const from = wikiStages.find(s => s.id === id);
  const [nameEn, map, mood, bgm, banner, extra = {}] = STAGES[id];
  if (!game.maps[map] || !game.bgm.includes(bgm)) throw Error(`沒有這張地圖或音樂：${id}`);
  const { chapter } = from, grow = GROWTH[chapter];
  n++;
  if (grow) { mult *= grow.mob; hpMult *= 1.02; bossHp *= grow.boss; bossHit *= grow.hit; }
  else { mult *= 1.12; hpMult *= 1.1; bossHp *= 1.08; bossHit *= 1.04; }
  const at = seen[chapter] = (seen[chapter] ?? -1) + 1, total = byChapter(chapter), [lo, hi] = CHAPTERS[chapter].levels;
  const low = Math.min(99, Math.round(lo + (hi - lo) * at / total)), high = Math.min(99, Math.round(lo + (hi - lo) * (at + 1) / total));
  const last = from.bossSchedule.at(-1).seconds;
  const bosses = from.bossSchedule.map(b => ({ id: b.id, t: round(b.seconds * 540 / last, 5) }));
  const minis = bosses.slice(0, -1), sum = minis.reduce((s, _, i) => s + 1 + i * .15, 0);
  bosses.forEach((b, i) => {
    const mvp = i === bosses.length - 1;
    b.hp = round(bossHp * (mvp ? 1 : .95 * (1 + i * .15) / sum * (minis.length < 2 ? .5 : 1)), 10000);
    b.damage = Math.round(bossHit * (mvp ? 1 : .74 + .12 * i / Math.max(1, minis.length - 1)));
  });
  stages.push({
    id, name: from.name, nameEn, chapter, tier: CHAPTERS[chapter].tier, levels: `${low}–${high}`, gsMin: 640 + 30 * (n - 11),
    after: previous, ...extra, n, map, mood, bgm, banner, start: STARTS[map], size: game.maps[map],
    mult: Number(mult.toFixed(4)), hpMult: Number(hpMult.toFixed(4)), mobExp: Number((3.65 + .12 * (n - 10)).toFixed(2)),
    monsters: from.normalMonsterIds, bosses,
  });
  if (!extra.side) previous = id;
  from.normalMonsterIds.forEach((mob, i, list) => home.has(mob) || home.set(mob, { stage: id, level: Math.round(low + (high - low) * i / Math.max(1, list.length - 1)) }));
  bosses.forEach((b, i) => home.has(b.id) || home.set(b.id, { stage: id, level: high, boss: i === bosses.length - 1 ? "mvp" : "mini", hp: b.hp, damage: b.damage, n }));
}

// 既有關卡缺的怪物與頭目。
const additions = {};
for (const from of wikiStages) {
  const target = EXISTING[from.id];
  if (!target) continue;
  const have = game.stages[target], same = id => ALIASES[id] ?? id;
  additions[target] = {
    wiki: from.id,
    monsters: from.normalMonsterIds.filter(id => !have.pool.some(own => own === same(id) || own === `geffen_${id}` || game.monsters[own]?.sprite === same(id)) && !have.bosses.includes(same(id))),
    bosses: from.bossSchedule.map(b => b.id).filter(id => !have.bosses.includes(same(id)) && !have.pool.includes(same(id)) && have.rare !== same(id)),
  };
}
// 既有關卡新增者的等級取該關既有怪物的平均。
const mean = list => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
for (const [target, extra] of Object.entries(additions)) {
  const have = game.stages[target], pool = have.pool.map(id => game.monsters[id]), bosses = have.bosses.map(id => game.monsters[id]);
  for (const id of extra.monsters) if (!home.has(id)) home.set(id, { stage: target, level: Math.round(mean(pool.map(m => m.level))),
    hp: Math.round(mean(pool.map(m => m.hp))), damage: Math.round(mean(pool.filter(m => m.damage).map(m => m.damage))), exp: Math.round(mean(pool.map(m => m.exp))) });
  const minis = bosses.filter(b => b.boss === "mini");
  // 客串小頭目：全部加起來不超過既有一隻小頭目的 0.7 倍血量，插在既有頭目出場時間的空檔。
  const share = Math.min(.45, .7 / extra.bosses.length), stat = key => mean(minis.map(m => m[key]));
  const gaps = have.times.map((t, i) => [have.times[i - 1] ?? 0, t]).filter(([a, b]) => b - a > 60);
  const slots = gaps.map(([a, b]) => round((a + b) / 2, 5));
  if (slots.length < extra.bosses.length) { // 空檔不夠時，最後一段平均分給剩下的
    const [a, b] = gaps.at(-1), more = extra.bosses.length - gaps.length + 1;
    slots.splice(-1, 1, ...Array.from({ length: more }, (_, i) => round(a + (b - a) * (i + 1) / (more + 1), 5)));
  }
  const times = (extra.bosses.length < slots.length ? slots.slice(1) : slots).slice(0, extra.bosses.length).sort((a, b) => a - b);
  extra.bosses = extra.bosses.map((id, i) => ({ id, t: times[i], level: Math.max(...bosses.map(m => m.level)),
    hp: round(stat("hp") * share, 1000), damage: Math.round(stat("damage") * .9), exp: Math.round(stat("exp") * share) }));
  for (const { id, t, ...stats } of extra.bosses) if (!home.has(id)) home.set(id, { stage: target, boss: "mini", ...stats });
}

// ---- 怪物 ----
const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
const monsters = [...wikiMonsters.values()].sort((a, b) => a.id < b.id ? -1 : 1).map(m => {
  const inStages = m.stages.map(s => EXISTING[s.id] ?? s.id);
  const nameEn = NAMES_EN[m.id] ?? title(m.id);
  const base = { id: m.id, name: NAMES_ZH[m.id] ?? m.name, nameEn };
  const variantOf = unprefixed(m.id);
  const own = game.monsters[m.id] ?? game.monsters[ALIASES[m.id]];
  if (own && !art.has(m.id)) return { ...base, sprite: own.sprite ?? (game.monsters[m.id] ? m.id : ALIASES[m.id]), level: own.level,
    ...(own.boss ? { boss: own.boss } : {}), hp: own.hp, damage: own.damage, ...(TINTS[m.id] ? { tint: TINTS[m.id] } : {}), exists: ALIASES[m.id] ?? m.id, stages: inStages };
  const look = art.get(m.id);
  if (!look) throw Error(`沒有外觀對照：${m.id} ${m.name}`);
  const like = game.monsters[look.sprite] ?? {}, place = home.get(m.id) ?? { stage: null, level: 99, boss: m.boss || /raid|amdarais|beelz|queen|shadow|memory|ankou|celine|octopus$/.test(m.id) ? "mini" : undefined, hp: 9000000, damage: 200, n: 20 };
  const scale = look.scale ?? (place.boss ? (like.boss && like.scale) || (place.boss === "mvp" ? 1.8 : 1.6) : 1);
  const speed = place.boss ? clamp(like.speed || 100, 95, 132) : like.speed === 0 ? 0 : clamp(like.speed ?? 105, 78, 155);
  const slow = [[90, 1.25, .92], [110, 1.1, .97], [130, .95, 1.03], [Infinity, .85, 1.08]].find(([limit]) => speed <= limit);
  const [race, element, size] = look.traits;
  const shot = look.shot ? SHOT[look.shot] : !place.boss && like.ranged ? like.ranged : undefined;
  return {
    ...base, sprite: look.sprite, ...(look.tint !== undefined ? { tint: look.tint } : {}), ...(scale !== 1 ? { scale } : {}),
    level: place.level, ...(place.boss ? { boss: place.boss } : {}),
    hp: place.hp ?? round(4200 * slow[1] * (shot ? .75 : 1), 10), damage: place.damage ?? Math.round(43 * slow[2]),
    exp: place.exp ?? (place.boss === "mvp" ? 5200 + 60 * ((place.n ?? 11) - 10) : place.boss ? 1900 + 25 * ((place.n ?? 11) - 10) : 23),
    speed, radius: Math.round(clamp((like.radius ?? 18) / (like.scale ?? 1), 13, 32) * scale),
    race, element, size, ...(race === "undead" ? { undead: true } : {}), ...(shot ? { ranged: shot } : {}),
    ...(variantOf ? { variantOf } : {}), stages: inStages,
  };
});

// 頭目換成官方外型：畫面上的高度維持原本設計，種族、屬性、體型改用官方值。
const readGame = async path => JSON.parse(await readFile(new URL(path, new URL("../../../assets/", out)), "utf8"));
const sheets = JSON.parse(await readFile(new URL("boss-sheets.json", out), "utf8")), heights = new Map();
const spritePaths = (await readGame("manifest.json")).sprites;
const oldHeight = async sprite => {
  if (!heights.has(sprite)) {
    const sheet = await readGame(spritePaths[sprite]);
    heights.set(sprite, Math.max(...sheet.actions.idle.dirs[0].map(i => sheet.frames[i][3] * (sheet.frames[i][6] ?? 1))));
  }
  return heights.get(sprite);
};
for (const line of (await readFile(new URL("boss-art.txt", here), "utf8")).split(/\r?\n/)) {
  if (!line || line.startsWith("#")) continue;
  const [id, job, traits, keepTint] = line.split(" "), m = monsters.find(m => m.id === id), sheet = sheets[job];
  if (!m || m.exists) throw Error(`不是新頭目：${id}`);
  if (!sheet) continue;
  const height = Math.max(...sheet.a.idle[1].map(i => sheet.f[i][3] * (sheet.z ?? 1)));
  m.scale = Math.round(clamp(await oldHeight(m.sprite) * (m.scale ?? 1) / height, 1, 3) * 100) / 100;
  m.sprite = `boss_${job}`;
  if (!keepTint) delete m.tint;
  if (traits !== "-") {
    [m.race, m.element, m.size] = traits.split("/");
    if (m.race === "undead") m.undead = true; else delete m.undead;
  }
}

// ---- 檢查 ----
const last = stages.map(s => s.bosses.at(-1).id);
if (new Set(last).size !== last.length) throw Error("每關的最後一隻頭目必須不同，否則解鎖會混在一起");
for (const id of art.keys()) if (game.monsters[id]) throw Error(`遊戲已有這隻怪物：${id}`);
if (stages.length + Object.keys(additions).length !== wikiStages.length) throw Error("有關卡沒有對照");

const lines = list => "[\n" + list.map(item => JSON.stringify(item)).join(",\n") + "\n]\n";
await writeFile(new URL("stages-monsters.json", out), lines(monsters));
await writeFile(new URL("stages-maps.json", out), `{"stages":${lines(stages).trim()},\n"additions":${JSON.stringify(additions)}}\n`);
await writeFile(new URL("aliases-stages.json", out), JSON.stringify({ monsters: ALIASES, stages: EXISTING }, null, 1) + "\n");
console.log(`關卡 ${wikiStages.length}（新增 ${stages.length}、既有 ${Object.keys(additions).length}），怪物 ${monsters.length}（新增 ${monsters.filter(m => !m.exists).length}）`);
if (process.argv.includes("--list")) for (const s of stages) console.log(s.n, s.id, s.levels, `T${s.tier}`, `GS${s.gsMin}`, s.mult, s.hpMult, s.map, s.bosses.map(b => `${b.id}@${b.t}/${b.hp / 1e4}w/${b.damage}`).join(" "));
if (process.argv.includes("--list")) console.log(additions);
