import { runningVersion } from "./version.js";

let panel, load;

// The world channel opens public rooms through the same panel.
export const rooms = {
  onChange: null,
  /** { code, title }：加入公開房間；沒有 code 就開一間新的。 */
  async open(room) { if (load) (await load())?.openShared(room); },
  /** 打開房號連線的視窗（輸入朋友給的房號）。 */
  async panel() { if (load) (await load())?.open(); },
  /** 目前所在的公開房間，或 null。 */
  get shared() { return panel?.shared ?? null; },
  get busy() { return !!panel?.busy; },
};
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
        if (entry.isConnected) return panel ??= createPanel(entry, () => rooms.onChange?.());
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
      return () => { load = null; panel?.destroy(); panel = null; entry.remove(); };
    },
    town({ usePlaza }) {
      if (usePlaza) return panel?.attach(usePlaza);
    },
  },
};
