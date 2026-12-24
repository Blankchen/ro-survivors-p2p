// 卡片保底：同一種怪打越多越容易掉卡，到上限一定掉。只看自己的擊殺，組隊時各算各的。
//
// 數量以「一般難度的一隻」為 1，難度、組隊與簡單模式的加減和遊戲原本的掉卡機率一致。
// 遊戲原本的機率（小怪 0.1%、小頭目 1%、MVP 5% 起，見 drop-rates.js）照舊另外判定，這裡只加不減。
// 實測一場每種小怪約 150～380 隻、首領 1 隻，所以上限是 2,000 隻／10 隻，平均約 4～5 場、最多約 10 場。
export const LIMIT = Object.freeze({ mob: 2000, boss: 10 });
const SLOPE = { mob: 1, boss: 3 }, EPSILON = 1e-6;

export const limitOf = boss => boss ? LIMIT.boss : LIMIT.mob;
/** 累積到 count 時，這一隻額外掉卡的機率。 */
export function pityChance(count, boss, weight = 1) {
  const limit = limitOf(boss);
  return count >= limit - EPSILON ? 1 : Math.min(1, 2 * (boss ? SLOPE.boss : SLOPE.mob) * count / limit ** 2 * weight);
}

const clean = value => Number.isFinite(value) && value > 0 ? value : 0;

/** 一場遊戲的累積。account 是開場時帳號上的累積 { 怪物: 數量 }；中斷再繼續時用 restore 接回。 */
export function createRunPity(account = {}, random = Math.random) {
  const run = new Map(), waiting = new Set(); // 怪物 → { n: 這場（或上次拿到卡之後）的數量, hit: 這場拿過卡 }
  const count = id => { const own = run.get(id); return (own?.hit ? 0 : clean(account?.[id])) + (own?.n ?? 0); };
  return {
    count,
    /** 打死一隻，回傳要不要給卡。掉在地上還沒撿時不會再給第二張；沒撿到就下一隻再給。 */
    kill(id, boss, weight = 1) {
      const own = run.get(id) ?? { n: 0, hit: false };
      own.n += weight;
      run.set(id, own);
      if (waiting.has(id) || random() >= pityChance(count(id), boss, weight)) return false;
      waiting.add(id);
      return true;
    },
    /** 拿到這些怪物的卡（不論怎麼來的），累積歸零。 */
    found(matches) {
      for (const id of run.keys()) if (matches(id)) { run.set(id, { n: 0, hit: true }); waiting.delete(id); }
    },
    save: () => [...run].map(([id, { n, hit }]) => [id, Math.round(n * 1000) / 1000, hit ? 1 : 0]),
    restore(saved) {
      run.clear();
      waiting.clear();
      for (const [id, n, hit] of Array.isArray(saved) ? saved : []) run.set(id, { n: clean(n), hit: !!hit });
    },
  };
}

/** 結算：把一場的累積併進帳號，回傳新的 { 怪物: 數量 }。 */
export function settlePity(account, saved) {
  const next = { ...account };
  for (const [id, n, hit] of saved ?? []) {
    const total = Math.round(((hit ? 0 : clean(next[id])) + clean(n)) * 100) / 100;
    if (total > 0) next[id] = total; else delete next[id];
  }
  return next;
}

/** 從這隻怪的卡片裡挑自己最少的一張。 */
export const pickCard = (cards, owned) => cards.reduce((best, id) => owned(id) < owned(best) ? id : best);
