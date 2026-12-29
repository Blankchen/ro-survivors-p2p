// 瀏覽器測試共用的本機環境：Python 指令與 Chrome 位置，可用 PYTHON、CHROME_PATH 指定。
import { existsSync } from "node:fs";

// Windows 的 python3 通常只是開啟市集的空殼，要用 python。
export const PYTHON = process.env.PYTHON ?? (process.platform === "win32" ? "python" : "python3");
// 中文 Windows 的 Python 預設用 cp950 讀檔，serve_local.py 會產生不出 sw.js。
export const PYTHON_ENV = { ...process.env, PYTHONUTF8: "1" };
// 都找不到就是 undefined，由 Playwright 用自己安裝的瀏覽器。
export const CHROME_PATH = process.env.CHROME_PATH ?? [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
].find(path => existsSync(path));
