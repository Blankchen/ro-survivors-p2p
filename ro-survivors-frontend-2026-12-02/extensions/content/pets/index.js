// 漢斯 wiki 有、本遊戲原本沒有的寵物、首領 200 殺成就與高塔頭飾。
// 資料由 scripts/wiki/pets.mjs 產生；這裡只負責登錄到引擎的既有表格。
import { HUNTS, PETS } from "../data/pets.js";
import { EGG_HOSTS, LANTERN_STAGE } from "../lantern-end.js";
import { RETIRED } from "../stages/editions.js";

// 稀有寵物的蛋比一般的難掉。wiki 是 0.1 倍，本遊戲基礎機率只有 0.1%，改用 0.3 倍。
export const RARE_EGG = .3;
// 遊戲附的高塔套裝頭飾，圖與名稱都在，只差登錄。樓層取自素材本身的說明。
export const TOWER_HATS = [[49001, "head_top", 55], [49002, "head_mid", 60], [49003, "head_low", 65]];
const HUNT_KILLS = 200;

// 同一種怪物在不同關卡的 ID：wiki ID、本遊戲的別名，或前面多了關卡 ID 的變種。
export function monsterIds(ids, definitions, stages) {
  return Object.keys(definitions).filter(id => ids.some(base => {
    if (id === base) return true;
    if (!id.endsWith("_" + base)) return false;
    const prefix = id.slice(0, -base.length - 1);
    return Object.hasOwn(stages, prefix) || /^c\d+[a-z]*$/.test(prefix);
  }));
}

function sharedSheet(id, base, tint) {
  const copies = new Map();
  const copy = texture => {
    if (!copies.has(texture)) {
      const twin = new texture.constructor({ source: texture.source, frame: texture.frame.clone(), orig: texture.orig.clone(),
        rotate: texture.rotate, defaultAnchor: { ...texture.defaultAnchor } });
      twin.frame.tint = tint; // 頭像用，見 tintPortrait
      copies.set(texture, twin);
    }
    return copies.get(texture);
  };
  const actions = {};
  for (const name of ["idle", "walk"]) {
    const action = base.action(name);
    actions[name] = { ...action, dirs: action.dirs.map(dir => dir.map(copy)) };
  }
  // 查詢字串讓材質快取分開：高塔卸載怪物圖集時，跟在身邊的寵物不會一起消失。
  return Object.assign(Object.create(Object.getPrototypeOf(base)), base,
    { id, url: base.url + "?pet", actions, frames: [...copies.values()], loading: null, loaded: false });
}

// 場景繪製會把圖的染色乘上兩次，先開根號，看起來才和頭像同色。
const sceneTint = tint => [16, 8, 0].reduce((sum, shift) => sum | Math.round(Math.sqrt((tint >> shift & 255) / 255) * 255) << shift, 0);

// 頭像畫好之後套上染色，保留透明部分。
export function tintPortrait(context, { tint }) {
  if (!tint) return;
  const { canvas } = context, alpha = document.createElement("canvas");
  alpha.width = canvas.width;
  alpha.height = canvas.height;
  alpha.getContext("2d").drawImage(canvas, 0, 0);
  context.globalCompositeOperation = "multiply";
  context.fillStyle = "#" + tint.toString(16).padStart(6, "0");
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.globalCompositeOperation = "destination-in";
  context.drawImage(alpha, 0, 0);
  context.globalCompositeOperation = "source-over";
}

// engine：list/byId/byEgg/counted 是寵物表，bonuses 是 { 屬性: 建構函式 }，
// definitions 怪物、stages 關卡、language/translate/placeName 是語系與名稱。
export function createContentPets(engine) {
  const { list, byId, byEgg, counted, bonuses, definitions, stages } = engine;
  // 活動已經結束的燈籠節不算出沒地點，頭目挑戰不掉蛋也不算；牠的寵物改由接手的怪物掉蛋。
  const appears = id => Object.keys(stages).filter(stage => stage !== LANTERN_STAGE && !stages[stage].story && !stages[stage].arena && lives(stages[stage], id));
  const sourcesOf = (id, wanted) => EGG_HOSTS[id] ? [EGG_HOSTS[id], ...monsterIds(wanted, definitions, stages).filter(source => appears(source).length)] : monsterIds(wanted, definitions, stages);
  const eggHint = (text, sources, rare) => {
    const names = [...new Set(sources.map(source => engine.translate(definitions[source].name)))].join(", ");
    const places = [...new Set(sources.flatMap(appears).map(stage => engine.placeName(RETIRED[stage]?.into ?? stage)))].join(", ");
    const where = places && ` (${places})`;
    return text(`Su huevo cae de ${names}${where}.`, `Its egg drops from ${names}${where}.`,
      `${names}會掉落寵物蛋${places && `（${places}）`}。${rare ? "這是稀有的蛋。" : ""}`,
      `O ovo cai de ${names}${where}.`, `${names}がタマゴをドロップします${places && `（${places}）`}。`);
  };
  const pets = PETS.map(({ id, egg, name, nameEn, monster, scale, tint, rare, festival, bonuses: rows }) => {
    const wanted = [...new Set([id, monster])];
    const label = () => engine.language() === "zh-TW" ? name : nameEn;
    const pet = {
      id, egg, scale, tint: tint && sceneTint(tint), monster, content: true, available: false,
      festivalStage: festival,
      bonuses: rows.map(([stat, value]) => bonuses[stat](value)),
      get petName() { return label(); },
      // 怪物還沒登錄前不列在寵物清單；存檔裡已經有的照樣讀得到。
      get secret() { return !pet.available; },
      canDrop: () => !rare || Math.random() < RARE_EGG,
      hint(text) {
        if (!pet.available) return text("Todavía no se puede conseguir.", "Not obtainable yet.", "目前還沒有取得方式。", "Ainda não pode ser obtido.", "まだ入手できません。");
        return eggHint(text, sourcesOf(id, wanted), rare);
      },
    };
    if (byId[id] || byEgg[egg]) throw Error(`寵物重複：${id}`);
    list.push(pet);
    byId[id] = pet;
    byEgg[egg] = id;
    return pet;
  });

  return {
    pets,
    // 素材表載入後呼叫：沿用怪物圖集與既有的蛋圖示。
    installArt({ manifest, sheets }) {
      for (const { id, egg, name, nameEn, sheet, icon, tint } of PETS) {
        manifest.sprites[id + "_pet"] = manifest.sprites[sheet];
        sheets.set(id + "_pet", sharedSheet(id + "_pet", sheets.get(sheet), tint));
        manifest.items[egg] = { slots: 0, icon: manifest.items[icon].icon, description: ["Type: Monster Egg"],
          get name() { return engine.language() === "zh-TW" ? `${name}寵物蛋` : `${nameEn} Egg`; } };
      }
    },
    // 關卡內容都登錄後呼叫，可重複執行。新怪物只要用 wiki ID 或「關卡ID_wikiID」登錄就會接上。
    refresh({ wiki, achievements, cosmetics, equipment, kills }) {
      for (const [index, pet] of pets.entries()) {
        const sources = monsterIds([pet.id, PETS[index].monster], definitions, stages);
        for (const source of sources) if (!byId[source]) Object.defineProperty(byId, source, { value: pet, configurable: true });
        pet.available = sources.length > 0;
        if (!pet.available) continue;
        for (const target of [wiki, counted]) if (!target.includes(pet)) target.push(pet);
      }
      for (const [id, host] of Object.entries(EGG_HOSTS)) {
        const pet = byId[id];
        if (!pet || !definitions[host]) continue;
        if (!byId[host]) Object.defineProperty(byId, host, { value: pet, configurable: true });
        if (pet.content) continue;
        // 蛇王是遊戲內建的隱藏寵物，現在和其他寵物一樣列出來。
        pet.secret = false;
        pet.hint = text => eggHint(text, sourcesOf(id, [id]), false);
        for (const target of [wiki, counted]) if (!target.includes(pet)) target.push(pet);
      }
      for (const [id, slot, tower] of TOWER_HATS) cosmetics[id] ??= { id, slot, tower };
      for (const { id, monster, hat } of HUNTS) {
        const sources = monsterIds([...new Set([id, monster])], definitions, stages);
        const key = hat ? `cos_${hat}` : `hunt_boss_${id}`;
        if (!sources.length || achievements.some(entry => entry.id === key)) continue;
        if (hat) {
          cosmetics[hat] ??= { id: hat, slot: equipment[hat].slot };
          cosmetics[hat].kills = sources;
        }
        achievements.push({ id: key, cat: "bosses", name: "{m} ×{n}",
          desc: hat ? "Mata {n} veces a {m}. Premio: un cosmético para todos tus personajes." : "Vence a {m} {n} veces.",
          vars: { m: definitions[sources[0]].name, n: HUNT_KILLS }, points: 1, goal: HUNT_KILLS,
          progress: kills(...sources), ...(hat ? { reward: hat } : {}) });
      }
    },
  };
}

function lives(stage, id) {
  return stage.bosses?.some(boss => boss.id === id) || stage.waves?.some(wave => wave.pool?.includes(id)) ||
    stage.rare?.id === id || stage.rareMob?.id === id;
}
