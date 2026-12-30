// 每個職業的六個主題與各流派看重的順序，以及帶進場的招式組合。大星盤（../board/）的推薦路線與選招都用這一份。
import { TREES, SKILL_LIMIT } from "./data.js";
import { skillsInRule } from "../jobs/rules.js";

/** 用這張星盤的職業：六條分支，以及每條流派建議先點哪幾條。 */
export const WHEELS = Object.freeze({
  guillotine_cross: { arms: ["crit", "stun", "counter", "area", "dot", "double"], picks: { blade: ["area", "counter", "crit", "double"], execute: ["crit", "stun", "double", "area"], venom: ["dot", "area", "double", "counter"], soul: ["crit", "double", "stun", "area"] } },
  warlock: { arms: ["cast", "double", "area", "dot", "freeze", "counter"], picks: { comet: ["area", "cast", "double", "dot"], sphere: ["double", "cast", "area", "dot"], frost: ["freeze", "counter", "area", "double"], thunder: ["double", "area", "cast", "dot"] } },
  rune_knight: { arms: ["area", "crit", "double", "counter", "stun", "dot"], picks: { spear: ["crit", "double", "stun", "area"], rune: ["area", "double", "crit", "stun"], dragon: ["counter", "area", "dot", "stun"], wind: ["area", "double", "counter", "crit"] } },
  ranger: { arms: ["crit", "double", "area", "summon", "freeze", "stun"], picks: { rain: ["double", "area", "crit", "stun"], trap: ["area", "freeze", "stun", "double"], warg: ["summon", "crit", "double", "area"], sharp: ["crit", "double", "stun", "area"] } },
  arch_bishop: { arms: ["cast", "area", "double", "counter", "crit", "dot"], picks: { light: ["area", "cast", "double", "crit"], judge: ["double", "crit", "cast", "area"], grove: ["counter", "area", "cast", "double"], exorcist: ["area", "dot", "cast", "double"] } },
  sura: { arms: ["crit", "double", "area", "stun", "counter", "cast"], picks: { web: ["area", "double", "counter", "crit"], tiger: ["stun", "crit", "double", "area"], ki: ["double", "area", "crit", "stun"], asura: ["crit", "stun", "cast", "double"] } },
  royal_guard: { arms: ["counter", "crit", "area", "double", "stun", "cast"], picks: { lance: ["crit", "double", "area", "stun"], shield: ["counter", "stun", "area", "double"], holy: ["area", "cast", "double", "crit"], martyr: ["double", "crit", "counter", "area"] } },
  mechanic: { arms: ["area", "crit", "double", "counter", "stun", "summon"], picks: { cannon: ["area", "double", "crit", "stun"], turret: ["summon", "double", "crit", "area"], armor: ["counter", "area", "stun", "double"], axe: ["area", "crit", "double", "stun"] } },
  genetic: { arms: ["dot", "area", "double", "summon", "stun", "crit"], picks: { cart: ["area", "stun", "double", "crit"], acid: ["dot", "double", "crit", "area"], plant: ["summon", "dot", "area", "double"], spore: ["area", "dot", "double", "stun"] } },
  sorcerer: { arms: ["cast", "summon", "area", "freeze", "dot", "double"], picks: { spirit: ["summon", "freeze", "cast", "double"], storm: ["area", "cast", "double", "summon"], field: ["dot", "area", "cast", "double"], bolt: ["double", "cast", "freeze", "area"] } },
  shadow_chaser: { arms: ["crit", "dot", "double", "area", "stun", "counter"], picks: { menace: ["crit", "dot", "double", "stun"], trick: ["area", "counter", "stun", "double"], copy: ["double", "area", "crit", "dot"], shot: ["double", "crit", "area", "stun"] } },
  minstrel: { arms: ["area", "double", "cast", "stun", "crit", "summon"], picks: { rain: ["area", "double", "cast", "crit"], echo: ["stun", "area", "cast", "double"], song: ["crit", "double", "cast", "area"], vulcan: ["double", "crit", "area", "summon"] } },
  kagerou: { arms: ["double", "crit", "area", "counter", "freeze", "summon"], picks: { huuma: ["area", "counter", "double", "crit"], kunai: ["double", "area", "crit", "freeze"], shadow: ["crit", "summon", "double", "counter"], magic: ["freeze", "double", "area", "summon"] } },
  rebellion: { arms: ["crit", "double", "area", "stun", "dot", "counter"], picks: { dance: ["area", "double", "crit", "counter"], hunt: ["crit", "stun", "double", "area"], blast: ["area", "dot", "stun", "double"], chain: ["double", "crit", "area", "stun"] } },
  star_emperor: { arms: ["area", "crit", "double", "stun", "counter", "cast"], picks: { sun: ["area", "counter", "double", "crit"], moon: ["crit", "double", "stun", "area"], star: ["area", "stun", "cast", "double"], lunar: ["double", "crit", "area", "stun"] } },
  soul_reaper: { arms: ["summon", "dot", "area", "cast", "double", "crit"], picks: { esper: ["area", "summon", "double", "cast"], curse: ["dot", "area", "double", "summon"], reap: ["crit", "dot", "double", "cast"], arrow: ["double", "summon", "cast", "area"] } },
  super_novice: { arms: ["double", "area", "crit", "cast", "counter", "summon"], picks: { blade: ["crit", "double", "counter", "area"], spell: ["area", "cast", "double", "summon"], tools: ["area", "double", "crit", "summon"], magnum: ["area", "counter", "double", "crit"] } },
});
export const hasWheel = id => Object.hasOwn(WHEELS, id);

/** 招式組合：[[技能, 終點或 null]…] 換成職業星盤的星星，點滿三顆小星。沒自己選過就是流派推薦的那一組。 */
export const kitNodes = kit => kit.flatMap(([skill, end]) => [skill, `${skill}.1`, `${skill}.2`, `${skill}.3`, ...end ? [`${skill}.${end}`] : []]);
/** 帶幾招進場。 */
export const KIT_SIZE = SKILL_LIMIT;
const kits = new Map();
/** 流派推薦的組合：那條的招先放，空格補上同職業會造成傷害的招（高階的先），打法挑不必靠別招的那一種。 */
export function pathKit(id, key) {
  const { routes, skills } = TREES[id], route = routes.find(r => r.key === key) ?? routes[0], at = `${id} ${route.key}`;
  if (!kits.has(at)) {
    const kit = route.targets.map(target => { const [, skill, end] = target.match(/^(.*)\.(\w)$/); return [skill, end === "b" ? "b" : "a"]; }), has = other => kit.some(row => row[0] === other);
    const spare = skills.filter(row => row[3].includes("d") && !has(row[2])).sort((a, b) => b[1] - a[1]);
    for (const row of spare.slice(0, KIT_SIZE - kit.length)) kit.push([row[2], ["a", "b"].find((end, i) => !row[4 + i].slice(2).some(rule => skillsInRule(rule).some(other => other !== row[2] && !has(other)))) ?? "a"]);
    kits.set(at, kit);
  }
  return kits.get(at).map(row => [...row]);
}
/** 存檔裡的 "技能.終點" 和 [技能, 終點] 互換。 */
export const packKit = kit => kit.map(([skill, end]) => `${skill}.${end}`);
export const unpackKit = (id, list) => Array.isArray(list) ? cleanKit(id, list.filter(row => typeof row === "string").map(row => [row.slice(0, -2), row.slice(-1)])).filter(row => row[1]).slice(0, KIT_SIZE) : [];
/** 存檔或別人給的組合只留下真的有的招。 */
export const cleanKit = (id, kit) => { const known = new Set(TREES[id].skills.map(row => row[2])), seen = new Set(); return (Array.isArray(kit) ? kit : []).filter(row => Array.isArray(row) && known.has(row[0]) && !seen.has(row[0]) && seen.add(row[0])).map(([skill, end]) => [skill, end === "a" || end === "b" ? end : null]); };
