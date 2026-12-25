import { runningVersion } from "./version.js";

let panel, load, town = null, goal = null, chase;

// 開地圖（或走進別人的地圖）要等廣場連上房間才能做，先記下來再一步步完成。
const PATIENCE = 25000;
function setGoal(next) {
  goal = next;
  clearInterval(chase);
  if (goal) chase = setInterval(pursue, 400);
}
function pursue() {
  if (!goal || !panel) return setGoal(null);
  // 房號視窗還開著：先讓玩家把房號傳給朋友。
  if (!town?.attached || panel.showing || !panel.client?.ready) return;
  goal.since ??= Date.now();
  if (goal.trip) {
    const { trip } = goal;
    setGoal(null);
    return report(panel.client.map({ trip }));
  }
  const open = panel.client.maps.find(m => m.size < 3);
  if (open) {
    setGoal(null);
    return report(panel.client.map({ run: open.run }));
  }
  if (Date.now() - goal.since > PATIENCE) {
    setGoal(null);
    report("這張地圖已滿、已關閉，或雙方網路連不上。你已在廣場，也可以自己開地圖。");
  }
}
const report = problem => { if (problem) panel?.notify(problem); };

// The world channel opens public rooms through the same panel.
export const rooms = {
  onChange: null,
  /**
   * 進房。code：加入哪一間（沒有就開新房）；trip：進房後開這張地圖；map：進房後走進開著的地圖；
   * open：公開到世界頻道。回傳是否成功。
   */
  async go({ code, title = "", trip = null, map = false, open = true }) {
    const it = await load?.();
    if (!it || it.client?.busy) return false;
    setGoal(trip || map ? { trip } : null);
    if (code ? it.code === code : (trip && it.busy)) return true;
    it.leave();
    if (await it.enter({ code, room: open ? { title } : null, quiet: !!(trip || map) && open })) return true;
    setGoal(null);
    return false;
  },
  /** 打開房號連線的視窗（輸入朋友給的房號）。 */
  async panel() { (await load?.())?.open(); },
  /** 目前所在的公開房間，或 null。 */
  get shared() { return panel?.shared ?? null; },
  get busy() { return !!panel?.busy; },
};

/** 廣場左上角：開地圖按鈕，以及同房間裡開著的地圖。 */
function mountMaps({ pickTrip, stageName }) {
  const box = document.createElement("div"), list = document.createElement("div"), start = document.createElement("button");
  box.id = "mesh-maps";
  box.lang = "zh-Hant";
  box.style.cssText = "pointer-events:auto;display:grid;gap:4px;margin-top:4px;justify-items:start"; // panel.css 進房後才載入。
  list.style.cssText = "display:grid;gap:4px;justify-items:start";
  start.type = "button";
  start.id = "mesh-map-open";
  start.className = "ro-btn small";
  start.textContent = "🌀 開地圖邀人";
  start.onclick = () => pickTrip(async trip => {
    const it = await load?.();
    if (!it) return;
    // 已經在房間裡就直接開給房內的人。
    const open = it.busy ? true : await it.askOpen();
    if (open !== null) await rooms.go({ trip, open });
  });
  let shown = "";
  const draw = () => {
    const maps = panel?.client?.maps ?? [], state = JSON.stringify(maps);
    if (state === shown) return;
    shown = state;
    list.replaceChildren(...maps.map(({ run, trip, name, size }) => {
      const enter = document.createElement("button"), full = size >= 3;
      enter.type = "button";
      enter.className = "ro-btn small primary";
      enter.dataset.run = run;
      enter.disabled = full;
      enter.textContent = `${full ? "已滿" : "進入"}：${stageName(trip.stage) ?? "地圖"}（${name}・${size}/3）`;
      enter.onclick = () => report(panel?.client?.map({ run }));
      return enter;
    }));
  };
  box.append(start, list);
  // 點按鈕不要讓角色走過去。
  for (const type of ["pointerdown", "pointerup", "touchstart", "click"]) box.addEventListener(type, e => e.stopPropagation());
  document.getElementById("lobby-place").append(box);
  const timer = setInterval(draw, 400);
  draw();
  return () => { clearInterval(timer); box.remove(); };
}

export const mesh = {
  id: "mesh", apiVersion: 1,
  hooks: {
    ready() {
      if (globalThis.navigator?.serviceWorker?.controller) void runningVersion();
      const entry = document.createElement("button");
      entry.type = "button";
      entry.id = "sp-mesh";
      entry.lang = "zh-Hant";
      entry.className = "ro-btn sp-submit";
      entry.style.gridColumn = "1 / -1";
      entry.textContent = "房號連線（免主機）";
      document.querySelector(".sp-start-actions").append(entry);
      load = async () => {
        const { createPanel } = await import("./panel.js");
        // 在廣場進出房間：重新進一次廣場就會換成新的連線。
        if (entry.isConnected) return panel ??= createPanel(entry, { onChange: () => rooms.onChange?.(), onSwitch: () => town?.reenter() });
      };
      entry.onclick = async () => {
        entry.disabled = true;
        try {
          (await load())?.open();
        } catch (error) {
          console.warn("[mesh]", error.name);
          entry.textContent = "房號連線載入失敗，點此重試";
        } finally { entry.disabled = false; }
      };
      return () => { load = null; setGoal(null); panel?.destroy(); panel = null; entry.remove(); };
    },
    town({ usePlaza, pickTrip, reenter, stageName }) {
      if (!usePlaza) return;
      const detach = panel?.attach(usePlaza), here = town = { reenter, attached: !!detach };
      const unmount = pickTrip && mountMaps({ pickTrip, stageName });
      return () => { if (town === here) town = null; unmount?.(); detach?.(); };
    },
  },
};
