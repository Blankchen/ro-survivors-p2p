// Keep the original per-character v1 arrays. The two new slots start empty.
const KEY = "ro-survivors.presets.v1";
const CURRENT = "ro-survivors.preset-current.v1"; // 每個角色最後存或載入的是哪一格
export const STANDALONE_PRESET_SLOTS = 5;
const validSlot = slot => Number.isInteger(slot) && slot >= 0 && slot < STANDALONE_PRESET_SLOTS;

export function standalonePresetHelp(tr, unreadable = false) {
  if (unreadable) return tr(
    "No se pudieron leer los presets de este navegador.",
    "Could not read presets from this browser.",
    "無法讀取此瀏覽器的預設組合。",
    "Não foi possível ler os presets deste navegador.",
    "このブラウザーのプリセットを読み込めませんでした。"
  );
  const n = STANDALONE_PRESET_SLOTS;
  return tr(
    `Guarda hasta ${n} presets por personaje en este navegador. Recupera con un clic tus atributos, talentos, mapa estelar, habilidades, equipo con cartas, cosméticos, tinte y mascota.`,
    `Save up to ${n} presets per character in this browser. Restore stats, talents, star chart, support gems, ascendancy, carried skills, gear with cards, cosmetics, dye and pet in one click. Presets saved before this update only hold the older parts; save them again.`,
    `每個角色可在此瀏覽器儲存 ${n} 組預設組合，一鍵換回整套流派：素質、天賦、星盤、輔助寶石、昇華、帶進場的技能、裝備與卡片、外觀、染色及寵物。更新前存的沒有星盤等資料，重存一次就有。`,
    `Salve até ${n} presets por personagem neste navegador. Restaure atributos, talentos, mapa estelar, habilidades, equipamento com cartas, cosméticos, tintura e mascote com um clique.`,
    `このブラウザーにキャラクターごとに${n}つのプリセットを保存できます。ステータス、タレント、星図、スキル、カード付き装備、コスチューム、染料、ペットをワンクリックで戻せます。`
  );
}

// 比對用：欄位順序、星星點亮的先後都不算不同；素質（數字陣列）的順序要留著。
const canonical = value => Array.isArray(value)
  ? value.some(item => typeof item === "string") ? value.map(String).sort() : value.map(canonical)
  : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
export const sameBuild = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

/** 身上這套和存檔的關係：{ slot, dirty }；沒有對應的存檔是 null。entries 是有存東西的格子。 */
export function presetStatus(entries, current, worn) {
  const last = entries.find(entry => entry.slot === current);
  const same = last && sameBuild(last.data, worn) ? last : entries.find(entry => sameBuild(entry.data, worn));
  return same ? { slot: same.slot, dirty: false } : last ? { slot: last.slot, dirty: true } : null;
}

export function createStandalonePresets(storage, keyFor) {
  // Resolve the active save namespace on each operation. Never replace a
  // damaged or inaccessible store with an empty one on the next write.
  function read() {
    const all = JSON.parse(storage.getItem(keyFor(KEY)) ?? "{}");
    if (!all || typeof all !== "object" || Array.isArray(all)) throw new Error("Invalid preset store");
    return Object.assign(Object.create(null), all);
  }

  function write(all) {
    if (Object.keys(all).length) storage.setItem(keyFor(KEY), JSON.stringify(all));
    else storage.removeItem(keyFor(KEY));
  }

  function entries(all, id) {
    const list = all[id];
    if (!Array.isArray(list)) return [];
    return list.filter(entry => validSlot(entry?.slot) && entry.data?.v === 1
      && (entry.name == null || typeof entry.name === "string"));
  }

  function update(id, slot, change) {
    if (!validSlot(slot)) throw new RangeError("Invalid preset slot");
    const all = read();
    const list = entries(all, id);
    const next = change(list.find(entry => entry.slot === slot));
    const rest = list.filter(entry => entry.slot !== slot);
    if (next) rest.push(next);
    if (rest.length) all[id] = rest.sort((a, b) => a.slot - b.slot);
    else delete all[id];
    write(all);
  }

  function currents() {
    try { const all = JSON.parse(storage.getItem(keyFor(CURRENT)) ?? "{}"); return all && typeof all === "object" && !Array.isArray(all) ? all : {}; }
    catch { return {}; }
  }
  // 只影響「使用中」的標示，存不進去也不擋存檔。
  function setCurrent(id, slot) {
    try {
      const all = currents();
      if (validSlot(slot)) all[id] = slot; else delete all[id];
      if (Object.keys(all).length) storage.setItem(keyFor(CURRENT), JSON.stringify(all)); else storage.removeItem(keyFor(CURRENT));
    } catch { /* Storage unavailable. */ }
  }

  return {
    current: id => currents()[id] ?? null,
    setCurrent,
    list: id => entries(read(), id),
    save(id, slot, data) {
      update(id, slot, current => data && {
        slot, at: Date.now(), ...(current?.name ? { name: current.name } : {}), data
      });
    },
    rename(id, slot, text) {
      const name = text.trim().slice(0, 20) || null;
      update(id, slot, current => {
        if (!current) throw new Error("Missing preset");
        if (name) current.name = name;
        else delete current.name;
        return current;
      });
      return name;
    },
    forget(id) {
      const all = read();
      delete all[id];
      write(all);
      setCurrent(id, null);
    },
    reset: () => { storage.removeItem(keyFor(KEY)); storage.removeItem(keyFor(CURRENT)); }
  };
}
