// Turn the wiki's third jobs (and the Super Novice) into compact game data.
//   HANS_DATA=<folder with talents.json and skills.json> node scripts/wiki/jobs.mjs
// Only names, numbers and structure are taken. Descriptions are composed in the
// game from the effect kinds, so no wiki prose ends up in the output.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const source = process.env.HANS_DATA;
if (!source) throw Error("Set HANS_DATA to the folder with talents.json and skills.json");
const game = fileURLToPath(new URL("../../ro-survivors-frontend-2026-12-02/", import.meta.url));
const read = name => JSON.parse(readFileSync(join(source, name), "utf8"));
const talents = read("talents.json").jobs, skills = new Map(read("skills.json").skills.map(s => [s.id, s]));

// Which native job each third job continues. The wiki calls the performer
// "bard" for both genders, as the game does. The Super Novice never changed job.
const FROM = {
  super_novice: ["swordsman", "mage", "archer", "acolyte", "thief", "merchant"],
};
const ID = { kagerou_rank3: "kagerou", rebellion_rank3: "rebellion" };

// Every tree shares one shape, so a node's key is enough to place it.
export const LAYOUT = { s1: [0, 0], s2: [3, 3] };
[0, 1, 2, 4, 5, 7, 8, 9, 10].forEach((row, i) => { LAYOUT[`p${i}`] = [row, 2]; });
for (const [skill, rows, col] of [[1, [1, 3, 5, 8, 11], 0], [2, [4, 6, 7, 9, 11], 3]])
  for (const [i, path] of ["a", "b"].entries())
    rows.forEach((row, step) => { LAYOUT[`s${skill}${path}${step < 4 ? step + 1 : "f"}`] = [row, col + i]; });

const PASSIVE = { "急速": "haste", "傷害": "dmg", "暴擊率": "crit", "暴擊傷害": "critDmg", "最大 HP": "hp", "範圍": "area",
  "傷害減免": "guard", "護甲": "armor", "閃避": "flee", "移動速度": "speed", "對頭目與菁英怪傷害": "boss", "穿透率": "pierce", "雙倍投擲": "double" };
const SKILL = { "技能急速": "skillHaste", "傷害": "skillDmg", "技能範圍／射程": "skillArea", "攻擊／投射物數量": "skillCount", "持續時間": "skillTime" };
// Values at full rank, used where the wiki leaves the number out.
const HIT = { "標記效果強化": ["mark", .15], "暴擊效果強化": ["critHit", .3], "緩速效果強化": ["slow", 1.5], "暈眩效果強化": ["stun", .24],
  "流血效果強化": ["bleed", .45], "削弱敵人": ["weaken", .24], "致盲效果強化": ["blind", 1.8] };
const BUFF = { "傷害": "buffDmg", "速度": "buffSpeed", "暴擊率": "buffCrit" };
const FINAL = { "強化技能威力": "heavy", "加快技能發動": "quick", "觸發額外施放": "echo", "延長持續時間": "long", "產生地面效果": "field",
  "連鎖施放": "chain", "強化增益效果": "empower", "處決效果": "execute", "重置技能效果": "refresh", "吸收生命": "leech", "追加攻擊": "more",
  "追加控制效果": "control", "觸發自動施放": "auto" };

const round = n => Math.round(n * 1e5) / 1e5;
/** [kind, value per rank, seconds] */
export function effect(node, key) {
  const { summary, maxRank } = node, full = node.maxEffect || "";
  if (node.learn) return ["learn"];
  if (node.ultimate) {
    const kind = FINAL[summary.replace("（終極天賦）", "")];
    if (kind) return [kind];
  }
  const step = summary.match(/^(.+?)每級 \+([\d.]+)(%| 點|)$/);
  if (step) {
    const kind = (key[0] === "p" ? PASSIVE : SKILL)[step[1]];
    // Two points of haste are what 2% haste is everywhere else in the game.
    if (kind) return [kind, step[3] ? round(step[2] / 100) : Number(step[2])];
  }
  if (HIT[summary]) {
    const [kind, fallback] = HIT[summary];
    const numbers = [...full.replace(/^.*?：/, "").matchAll(/([\d.]+)(%?)/g)];
    const percent = numbers.find(n => n[2]), plain = numbers.find(n => !n[2]);
    const value = kind === "slow" || kind === "blind" ? plain && Number(plain[1]) : percent && percent[1] / 100;
    return [kind, round((value ?? fallback) / maxRank)];
  }
  if (summary === "施放技能時追加增益") {
    const m = full.match(/([\d.]+) 秒內(傷害|速度|暴擊率)提升 ([\d.]+)%/);
    // The Super Novice's two carry no number; one path is about force, the other about running.
    if (!m) return [key.startsWith("s1b") ? "buffSpeed" : "buffDmg", key.startsWith("s1b") ? .04 : .03, 8];
    return [BUFF[m[2]], round(m[3] / 100 / maxRank), Number(m[1])];
  }
  throw Error(`Unknown talent effect: ${node.id} ${summary} ${full}`);
}

function convert(job) {
  const ids = job.skills.map(s => s.id);
  const branches = job.branches.map(branch => {
    const nodes = branch.talents.map(node => {
      const key = node.id.split(".").at(-1), place = LAYOUT[key];
      if (!place || place[0] !== node.row || place[1] !== node.col) throw Error(`Unexpected place: ${node.id}`);
      const needs = /^s\d[ab]1$/.test(key) ? [node.id.replace(/[ab]1$/, "")] : [];
      if (String(node.requires) !== String(needs)) throw Error(`Unexpected requirement: ${node.id}`);
      if (!existsSync(join(game, "assets/icons", `${node.icon}.png`))) throw Error(`Missing icon: ${node.icon}`);
      return [key, node.originalName, node.icon, node.maxRank, ...effect(node, key)];
    });
    if (nodes.length !== Object.keys(LAYOUT).length) throw Error(`Unexpected node count: ${branch.id}`);
    const at = job.branches.indexOf(branch) * 2;
    return { zh: branch.name, en: branch.originalName, paths: branch.paths.map(p => p.name), skills: ids.slice(at, at + 2), nodes };
  });
  return {
    from: FROM[job.job] ?? [job.base], zh: job.name.replace(/（.*）/, ""), en: job.originalName,
    skills: Object.fromEntries(ids.map(id => {
      const s = skills.get(id);
      return [id, { zh: s.name, en: s.originalName, icon: s.icon, type: s.type, tags: s.tags, cooldown: s.cooldown, damage: s.baseDamage }];
    })),
    branches,
  };
}

const jobs = Object.fromEntries(talents.filter(j => j.rank === 3 || j.job === "super_novice")
  .map(j => [ID[j.job] ?? j.job, convert(j)]).sort(([a], [b]) => a < b ? -1 : 1));
// One skill or node a line keeps later wiki updates reviewable.
const line = value => `\u0001${JSON.stringify(value)}\u0002`;
const text = JSON.stringify({ version: 1, layout: LAYOUT, jobs }, (key, value) => {
  if (key === "nodes") return value.map(line);
  if (key === "layout" || key === "from" || key === "paths" || value?.cooldown || key === "skills" && Array.isArray(value)) return line(value);
  return value;
}, 1).replace(/"\\u0001(.*?)\\u0002"/g, (_, inner) => JSON.parse(`"${inner}"`));
const file = join(game, "extensions/content/data/jobs.json");
writeFileSync(file, text + "\n");
const count = Object.values(jobs).flatMap(j => j.branches).reduce((n, b) => n + b.nodes.length, 0);
console.log(`${Object.keys(jobs).length} jobs, ${Object.values(jobs).flatMap(j => Object.keys(j.skills)).length} skills, ${count} talents, ${text.length} bytes`);
