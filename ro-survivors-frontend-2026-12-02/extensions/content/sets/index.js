// 套裝與卡片特殊能力。規則資料與執行程式在標題畫面出現後才下載，不拖慢首頁。
import { activate } from "./bridge.js";

export const sets = {
  id: "sets", apiVersion: 1,
  hooks: {
    async ready() {
      const style = document.createElement("link");
      style.rel = "stylesheet";
      style.href = new URL("./sets.css", import.meta.url).href;
      document.head.append(style);
      const [{ createEngine }, { CARD_SPECIALS, SETS }] = await Promise.all([
        import("./engine.js"), import("../data/sets-rules.js"),
      ]);
      activate(createEngine({ specials: CARD_SPECIALS, sets: SETS }));
    },
  },
};
