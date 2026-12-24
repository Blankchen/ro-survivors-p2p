// 三轉滿配點傷害和盧恩騎士比較：每個分支的綜合傷害要在 0.7～1.3 倍之間。
//   先各跑一次 node tests/jobs-lab.mjs <職業> --damage > <職業>.txt（可平行），再執行
//   node tests/jobs-compare.mjs rune_knight.txt <職業>.txt…
// 綜合＝單隻與 12 隻的幾何平均。法師系在二轉時對群體就比騎士高 1.7～1.9 倍、對單體較低，分開比會把原本的職業特色也算成失衡。
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import path from "node:path";

const read = file => {
  const branches = {};
  let count;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const head = /^敵人 (\d+) 隻/.exec(line), row = /^ {2}(\S.*?) (\d+)（/.exec(line);
    if (head) count = head[1];
    else if (row) (branches[row[1]] ??= {})[count] = Number(row[2]);
  }
  assert.ok(Object.keys(branches).length && Object.values(branches).every(b => b[1] && b[12]), `${file} 沒有完整的試算結果`);
  return branches;
};
const both = b => Math.sqrt(b[1] * b[12]), mean = list => list.reduce((a, b) => a + b, 0) / list.length;
const [knight, ...others] = process.argv.slice(2);
assert.ok(others.length, "用法：node tests/jobs-compare.mjs rune_knight.txt <職業>.txt…");
const base = Object.values(read(knight)), one = mean(base.map(b => b[1])), many = mean(base.map(b => b[12])), all = mean(base.map(both)), outside = [];
for (const file of others) for (const [name, b] of Object.entries(read(file))) {
  const ratio = both(b) / all, ok = ratio >= 0.7 && ratio <= 1.3;
  console.log(ok ? "OK  " : "OUT ", path.basename(file, ".txt"), name, `綜合 ${ratio.toFixed(2)}（單隻 ${(b[1] / one).toFixed(2)}、12 隻 ${(b[12] / many).toFixed(2)}）`);
  if (!ok) outside.push(`${path.basename(file, ".txt")} ${name}`);
}
assert.deepEqual(outside, [], "超出 0.7～1.3 倍");
