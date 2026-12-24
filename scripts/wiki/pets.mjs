// 產生 extensions/content/data/pets.js。
//   HANS_WIKI=<wiki 頁面程式的路徑> node scripts/wiki/pets.mjs
// 來源檔只當文字解析，不執行。只取 ID、名稱、數值與關聯，說明文字不取。
// 數值：wiki 的「原版、忠誠」基礎值和本遊戲同單位；戰力（權重同引擎的評分表）超過既有最強寵物
// 卡崙寶寶時等比例縮小。週目、改造、親密度以外的倍率都不取。
import { readFileSync, writeFileSync } from "node:fs";

const game = new URL("../../ro-survivors-frontend-2026-12-02/", import.meta.url);
const source = readFileSync(process.env.HANS_WIKI, "utf8");
const manifest = JSON.parse(readFileSync(new URL("assets/manifest.json", game), "utf8"));

// 取出 name 之後的第一個陣列，忽略字串裡的括號。
function arrayAfter(marker, from = 0) {
  const start = source.indexOf("[", source.indexOf(marker, from));
  let depth = 0, quoted = false;
  for (let i = start; i < source.length; i++) {
    const c = source[i];
    if (quoted) { if (c === "\\") i++; else if (c === '"') quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === "[") depth++;
    else if (c === "]" && !--depth) return source.slice(start, i + 1);
  }
  throw Error(`找不到 ${marker}`);
}
const wikiPets = JSON.parse(arrayAfter("JSON.parse('", source.lastIndexOf("JSON.parse('", source.indexOf("rareEggMultiplier:"))));
const wikiHunts = JSON.parse(arrayAfter('[{monsterId:"mastering"').replace(/([{,])(\w+):/g, '$1"$2":'));

// 遊戲已有的寵物與首領 200 殺外觀，不重複加入。
const ownPets = new Set(readFileSync(new URL("build/main-B5fPZH1M.js", game), "utf8").match(/Ft\("\w+"/g).map(s => s.slice(4, -1)));
const engine = readFileSync(new URL("build/soul_linker-JI7_ZzFw.js", game), "utf8");
const ownHunts = new Set([...engine.matchAll(/eo\(\d+,"head_\w+",\[([^\]]+)\]/g)].flatMap(m => m[1].replaceAll('"', "").split(",")));

// wiki 怪物 ID → 遊戲怪物 ID（只列名稱不同的）。
const ALIASES = { christmas_goblin: "xmas_goblin", green_maiden: "chung_e", white_lady: "bacsojin", detardeurus: "detale", laurell_weinder: "rawrel" };

// [英文名, 圖集, 顯示高度 px, 沿用的蛋圖示, 染色, 節慶關卡]。圖集與染色和同名怪物一致。
const LOOKS = {
  miyabi_doll: ["Miyabi Doll", "munak", 56, 9018, 16765152],
  shinobi: ["Shinobi", "whikebain", 60, 9025, 10135760],
  evil_nymph: ["Evil Nymph", "sohee", 60, 9020, 13172688],
  mao_guai: ["Mao Guai", "nine_tail", 50, 9095, 16758984],
  incubus: ["Incubus", "rawrel", 60, 9013, 13664448],
  succubus: ["Succubus", "alice", 56, 9004, 16744608],
  nightmare_terror: ["Nightmare Terror", "nightmare", 62, 9010, 12615935],
  medusa: ["Medusa", "isis", 58, 9022, 11591840],
  fire_imp: ["Fire Imp", "deviruchi", 44, 9002, 16752704],
  golem: ["Golem", "ice_titan", 60, 9009, 11573888],
  diabolic: ["Diabolic", "deviruchi", 44, 9002, 16744544],
  deleter: ["Deleter", "petite_sky", 48, 9022, 14717183],
  karakasa: ["Karakasa", "poison_spore", 44, 9013, 16748688],
  bomb_poring: ["Bomb Poring", "mastering", 42, 9069, 16748624],
  seeker: ["Seeker", "marine_sphere", 42, 9138, 16736368],
  venatu: ["Venatu", "c_tower_manager", 58, 9019, 12640511],
  constant: ["Constant", "punk", 46, 9009, 16760960],
  laurell_weinder: ["Laurell Weinder", "rawrel", 60, 9010],
  kathryne_keyron: ["Kathryne Keyron", "lab_wizard", 60, 9020],
  sandman: ["Sandman", "ghoul", 58, 9009, 16767120],
  vitata: ["Vitata", "vitata", 48, 9138],
  pasana: ["Pasana", "kobold", 56, 9025, 16756848],
  mutant_dragonoid: ["Mutant Dragonoid", "detale", 64, 9148, 11575551],
  baphomet_jr: ["Baphomet Jr.", "baphomet_jr", 46, 9148],
  isis: ["Isis", "isis", 58, 9013],
  christmas_goblin: ["Christmas Goblin", "xmas_goblin", 52, 9046, undefined, "xmas"],
  green_maiden: ["Green Maiden", "chung_e", 100, 9003, undefined, "louyang"],
  wanderer: ["Wanderer", "wanderer", 60, 9025, undefined, "louyang"],
  deviruchi: ["Deviruchi", "deviruchi", 44, 9138],
  marionette: ["Marionette", "marionette", 90, 9018],
  loli_ruri: ["Loli Ruri", "chung_e", 104, 9045, 14203135],
};

// 首領 200 殺的頭飾：只用本遊戲已經有穿戴圖的同款或相近造型；沒有相近造型的只給成就點數。
const HATS = {
  orc_hero: 2299, goblin_leader: 5090, osiris: 2235, baphomet: 2256, antonio: 18671, white_lady: 5464,
  dracula: 2255, owl_baron: 2260, detardeurus: 18893, lord_of_the_dead: 5017, samurai_specter: 5113,
  valkyrie_randgris: 2254, ifrit: 5013, vesper: 2296, kiel_d01: 2298, assassin_cross_eremes: 2265, high_wizard_kathryne: 2252,
};

const WEIGHTS = { damageMult: 250, speedMult: 120, armor: 4, damageReduction: 250, maxHp: .25, maxHpPct: 180, regen: 12,
  critChance: 150, flee: 220, potionMult: 20, castHaste: 60, haste: 250, str: 1, agi: 2.1, vit: 1.5, int: 1, dex: 1.5, luk: 1.5 };
const LIMIT = .04 * 250 + .03 * 250 + .04 * 120; // 卡崙寶寶
const round = n => Number(n.toPrecision(3));

const pets = wikiPets.filter(p => !ownPets.has(p.id)).map(({ id, name, egg, rare, from, effects }) => {
  const look = LOOKS[id];
  if (!look || from) throw Error(`未處理的寵物：${id}`);
  const [nameEn, sheet, height, icon, tint, festival] = look;
  if (!manifest.sprites[sheet] || !manifest.items[icon] || manifest.items[egg]) throw Error(`素材不符：${id}`);
  const sprite = JSON.parse(readFileSync(new URL(`assets/${manifest.sprites[sheet]}`, game), "utf8"));
  const tallest = Math.max(...sprite.actions.idle.dirs.flat().map(i => sprite.frames[i][3]));
  const score = effects.reduce((sum, { stat, value }) => {
    if (!WEIGHTS[stat]) throw Error(`未處理的效果：${stat}`);
    return sum + WEIGHTS[stat] * value;
  }, 0), trim = Math.min(1, LIMIT / score);
  return { id, egg, name, nameEn, monster: ALIASES[id] ?? id, sheet, scale: round(Math.min(1, height / tallest)), ...(tint ? { tint } : {}),
    icon, ...(rare ? { rare } : {}), ...(festival ? { festival } : {}), bonuses: effects.map(({ stat, value }) => [stat, round(value * trim)]) };
});
const hunts = wikiHunts.filter(h => !ownHunts.has(h.monsterId)).map(({ monsterId: id }) => {
  const hat = HATS[id];
  if (hat && !manifest.equipment.headgear[hat]) throw Error(`沒有穿戴圖：${hat}`);
  return { id, monster: ALIASES[id] ?? id, ...(hat ? { hat } : {}) };
});

const rows = list => list.map(row => `  ${JSON.stringify(row)},\n`).join("");
writeFileSync(new URL("extensions/content/data/pets.js", game),
  `// 由 scripts/wiki/pets.mjs 產生，不要手改。\nexport const PETS = [\n${rows(pets)}];\n\n// 擊敗 200 次的首領成就。hat 是既有頭飾的外觀。\nexport const HUNTS = [\n${rows(hunts)}];\n`);
console.log(`寵物 ${pets.length}，首領成就 ${hunts.length}`);
