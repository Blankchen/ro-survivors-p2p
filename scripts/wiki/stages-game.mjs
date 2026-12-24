// 從執行中的遊戲匯出既有怪物的基本數值，存成 stages-game.json，供 stages.mjs 換算使用。
// 遊戲改了既有怪物、圖集或地圖才需要重跑：
//   PYTHON=python CHROME_PATH=... node scripts/wiki/stages-game.mjs
import { writeFile } from "node:fs/promises";
import { openStageLab } from "../../tests/helpers/stage-lab.mjs";

const lab = await openStageLab({ content: false });
try {
  const data = await lab.page.evaluate(async () => {
    const { Xe, re, pt } = window.lab, monsters = {}, stages = {};
    for (const [id, m] of Object.entries(Xe)) {
      const keep = ["level", "hp", "damage", "exp", "speed", "radius", "scale", "sprite", "boss", "undead", "ranged"];
      monsters[id] = Object.fromEntries(keep.filter(key => m[key] !== undefined).map(key => [key, m[key]]));
    }
    for (const [id, s] of Object.entries(pt)) stages[id] = {
      map: s.map, pool: [...new Set((s.waves ?? []).flatMap(w => w.pool ?? []))], bosses: (s.bosses ?? []).map(b => b.id),
      times: [...new Set((s.bosses ?? []).map(b => b.t))], ...(s.rare ? { rare: s.rare.id } : {}),
    };
    const manifest = re.manifest, maps = {};
    for (const id of Array.isArray(manifest.maps) ? manifest.maps : Object.keys(manifest.maps)) {
      await re.loadMap(id);
      const map = re.maps.get(id);
      maps[id] = [map.width * 2, map.height * 2];
    }
    return { monsters, stages, sprites: Object.keys(manifest.sprites).filter(id => !/^(fx_|npc_|ui_)|_(acc|pet)$/.test(id)),
      maps, bgm: Object.keys(manifest.bgm) };
  });
  const rows = object => "{\n" + Object.entries(object).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n") + "\n }";
  await writeFile(new URL("stages-game.json", import.meta.url), `{\n "monsters": ${rows(data.monsters)},\n "stages": ${rows(data.stages)},\n "sprites": ${JSON.stringify(data.sprites)},\n "maps": ${JSON.stringify(data.maps)},\n "bgm": ${JSON.stringify(data.bgm)}\n}\n`);
  console.log(`monsters ${Object.keys(data.monsters).length}, stages ${Object.keys(data.stages).length}, sprites ${data.sprites.length}, maps ${Object.keys(data.maps).length}`);
} finally { await lab.close(); }
