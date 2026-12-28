// 場內寶箱：普通寶箱直接打開、挑最好的一件，不停下來；每 5 個有 1 個大寶箱，才停下來三選一，一次抵 4 個。
// 只在一般遠征與深淵生效；對戰、公會戰、討伐與無盡維持每箱自己選。純邏輯，不匯入主程式。
import { keyChoices } from "./run-jobs.js";

export const bigChest = Object.freeze({ every: 5, times: 4 });
const counts = new WeakMap();
export const isBigChest = cards => (cards?.[0]?.times ?? 1) > 1;

/** 開箱時標記這一箱的份量；重抽、換牌補上來的牌用 times 指定，跟原本那一箱一樣。 */
export function markChest(game, cards, times) {
  if (!keyChoices(game)) return cards;
  if (times === undefined) {
    const open = game.hand?.chest;
    if (open?.length) times = open[0].times ?? 1; // 整箱重抽
    else {
      // 續玩時從已開的箱數接著算。
      const n = (counts.get(game) ?? game.chestsOpened ?? 0) + 1;
      counts.set(game, n);
      times = n % bigChest.every === 0 ? bigChest.times : 1;
    }
  }
  if (times > 1) for (const card of cards) if (card) card.times = times;
  return cards;
}
/** 普通寶箱不用玩家選。 */
export const pickSmallChest = (game, cards) => keyChoices(game) && !isBigChest(cards);
