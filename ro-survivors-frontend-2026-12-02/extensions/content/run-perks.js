// 事蹟點數買的場內選項：只在有場內事件的單人遠征與深淵生效（run-events.js 的 hasEvents）。純資料。
const LIST = [
  { id: "opener", cost: [25, 40], name: ["Opening hand", "開場戰場卡", "Mão inicial"], desc: ["Pick a battle card right at the start of the run; one more per rank.", "一開場就先挑戰場卡，每級多挑一張。", "Escolha uma carta de batalha logo no início; mais uma por nível."] },
  { id: "altar", cost: [30], name: ["Silver tongue", "舌燦蓮花", "Lábia"], desc: ["Altars offer one more pact to choose from.", "祭壇多一張契約可以選。", "Altares oferecem mais um pacto."] },
  { id: "supply", cost: [12, 18], name: ["Supply drop", "行前補給", "Suprimentos"], desc: ["Start with a free chest; one more per rank.", "開場送一個免費寶箱，每級多一個。", "Comece com um baú grátis; mais um por nível."] },
  { id: "linger", cost: [10, 15, 20], name: ["Patience", "從容不迫", "Paciência"], desc: ["Events wait 20% longer per rank before they vanish.", "場內事件每級多等你 20% 的時間（流星雨除外）。", "Eventos esperam 20% mais por nível."] },
  { id: "calm", cost: [15, 25], name: ["Purity charm", "淨化護符", "Amuleto puro"], desc: ["Miasma stacks one layer less at most, per rank.", "魔氣的上限每級少一層。", "O miasma acumula uma camada a menos por nível."] },
];
/** 事蹟記錄者的列表，文字跟著語言走。 */
export const runPerkRows = text => LIST.map(row => ({ id: row.id, icon: row.id, run: true, cost: row.cost, get name() { return text(...row.name); }, get desc() { return text(...row.desc); } }));
export const LINGER = .2;
/** 這一場帶了幾級。perksMax 每場從帳號重新讀，續玩也有。 */
export const runPerk = (game, id) => game.perksMax?.[id] ?? 0;
