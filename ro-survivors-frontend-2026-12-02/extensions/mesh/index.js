import { runningVersion } from "./version.js";

let panel;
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
      entry.onclick = async () => {
        entry.disabled = true;
        try {
          const { createPanel } = await import("./panel.js");
          if (!entry.isConnected) return;
          panel ??= createPanel(entry);
          panel.open();
        } catch (error) {
          console.warn("[mesh]", error.name);
          entry.textContent = "房號連線載入失敗，點此重試";
        } finally { entry.disabled = false; }
      };
      return () => { panel?.destroy(); panel = null; entry.remove(); };
    },
    town({ usePlaza }) {
      if (usePlaza) return panel?.attach(usePlaza);
    },
  },
};
