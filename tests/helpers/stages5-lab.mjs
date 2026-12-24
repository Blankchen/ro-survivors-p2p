// 前面章節還沒開放時，把第三、四章的關卡都掛上（用預設招式），第五章用自己的章節檔。
import { readFile } from "node:fs/promises";
const root = new URL("../../ro-survivors-frontend-2026-12-02/extensions/content/", import.meta.url);
export async function chapterModules() {
  const { stages } = JSON.parse(await readFile(new URL("data/stages-maps.json", root), "utf8")), modules = {};
  for (const n of [3, 4]) {
    const path = `extensions/content/stages/chapter${n}.js`, source = await readFile(new URL(`stages/chapter${n}.js`, root), "utf8");
    modules[path] = source.replace("export default {", "const chapter = {") + `\nexport default { ...chapter, stages: ${JSON.stringify(stages.filter(s => s.chapter === n).map(s => s.id))} };`;
  }
  return modules;
}
