// 「本局傷害」的顯示：戰鬥中的面板與結算畫面共用。只整理與排版，傷害怎麼算、怎麼記都在主程式。
const safe = text => String(text).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** 同一招的卡片、連發等附加傷害併回那一招；total 是全部細項的和，不會少也不會重複。 */
export function mergeDamage(rows) {
  const groups = new Map();
  for (const row of rows) {
    const key = row.who === undefined ? row.src : `${row.who}|${row.src}`;
    let group = groups.get(key);
    if (!group) groups.set(key, group = { key, src: row.src, who: row.who, color: row.color, total: 0, max: 0, since: Infinity, parts: [] });
    group.total += row.total; group.max = Math.max(group.max, row.max ?? 0); group.since = Math.min(group.since, row.since ?? Infinity);
    group.parts.push({ ...row });
  }
  for (const group of groups.values()) group.parts.sort((a, b) => b.total - a.total);
  return [...groups.values()].sort((a, b) => b.total - a.total);
}

/** 名次只在差距超過 8% 才對調，兩招接近時不會每半秒換位置。 */
export function steadyOrder(groups, before = []) {
  const left = new Map(groups.map(g => [g.key, g])), list = before.filter(key => left.has(key)).map(key => left.get(key));
  for (const g of groups) if (!list.includes(g)) list.push(g);
  for (let pass = 0; pass < list.length; pass++) for (let i = list.length - 1; i > 0; i--)
    if (list[i].total > list[i - 1].total * 1.08) [list[i - 1], list[i]] = [list[i], list[i - 1]];
  return list;
}

/** 前 top 名各一列，其餘收成一列「其他」；只剩一個時直接列出來，不收。 */
export function foldRows(list, top) {
  return list.length <= top + 1 ? { shown: list, rest: [] } : { shown: list.slice(0, top), rest: list.slice(top) };
}

const share = (part, all) => all ? part / all * 100 : 0;
const percent = n => `${n > 0 && n < .1 ? "<0.1" : n.toFixed(n < 10 ? 1 : 0)}%`;

/**
 * 一份傷害列表。read() 回傳 { groups, time, total, people?, head, empty }；
 * text 是文字（skill／share／damage／dps／total／others／less／best／base）；num 是列上的簡寫數字，exact 是細項的完整數字；name、part、icon 查名稱與圖示。
 */
export class DamageList {
  constructor(root, { read, text, num, exact = num, name, part, icon, top = () => 5 }) {
    Object.assign(this, { root, read, text, num, exact, name, part, icon, top });
    this.order = []; this.opened = null; this.all = false; this.sign = "";
    root.classList.add("dmg-view");
    root.addEventListener("click", event => {
      if (event.target.closest("[data-dmg-more]")) this.all = !this.all;
      else { const row = event.target.closest("[data-key]"); if (!row) return; this.opened = this.opened === row.dataset.key ? null : row.dataset.key; }
      this.render();
    });
  }
  reset() { this.order = []; this.opened = null; this.sign = ""; }
  render() {
    const { groups, time, people = [], head, empty } = this.read(), { text, num, exact } = this, total = groups.reduce((sum, g) => sum + g.total, 0), seconds = Math.max(1, time);
    if (!(total > 0)) { this.sign = ""; this.root.innerHTML = `<div class="dps-empty">${safe(empty)}</div>`; return; }
    const list = steadyOrder(groups, this.order); this.order = list.map(g => g.key);
    const { shown, rest } = foldRows(list, this.top()), rows = this.all ? list : shown;
    const values = [], cell = value => { values.push(value); return `<b data-v>${value}</b>`; };
    const line = (g, cls, icon, label, attrs) => { const part = share(g.total, total); return `<button type="button" class="dmg-row${cls}" ${attrs}><i class="dmg-bar" data-w="${part.toFixed(1)}"></i>${icon}<span class="dmg-name">${label}</span><span class="dmg-share">${cell(percent(part))}</span><span class="dmg-sum">${cell(num(g.total))}</span><span class="dmg-dps">${cell(num(g.total / seconds))}</span></button>`; };
    const picture = g => { const src = this.icon(g); return src ? `<img src="${safe(src)}" alt=""${g.color ? ` style="box-shadow:0 0 0 2px ${g.color}"` : ""}>` : `<i class="dmg-noicon"${g.color ? ` style="background:${g.color}"` : ""}></i>`; };
    const detail = g => `<div class="dmg-detail">${g.parts.map(p => `<span>${safe(this.part(p, g))}</span><b>${cell(`${exact(p.total)} · ${percent(share(p.total, g.total))}`)}</b>`).join("")}${g.max ? `<span>${safe(text.best)}</span><b>${cell(exact(g.max))}</b>` : ""}</div>`;
    const html = `${people.length ? `<div class="dps-legend">${people.map(p => `<span><i style="background:${p.color}"></i>${safe(p.name)}</span>`).join("")}</div>` : ""}<div class="dmg-head"><span>${safe(head)}</span><span>${safe(text.share)}</span><span>${safe(text.damage)}</span><span class="dmg-dps">${safe(text.dps)}</span></div>
      <div class="dmg-rows">${rows.map(g => { const label = this.name(g), open = this.opened === g.key; return line(g, `${g.me ? " me" : ""}${open ? " open" : ""}`, picture(g), safe(label), `data-key="${safe(g.key)}" title="${safe(label)}" aria-expanded="${open}"`) + (open ? detail(g) : ""); }).join("")}${rest.length
        ? this.all ? `<button type="button" class="dmg-row dmg-more" data-dmg-more aria-expanded="true"><span class="dmg-name">${safe(text.less)}</span></button>`
          : line({ total: rest.reduce((sum, g) => sum + g.total, 0) }, " dmg-more", `<i class="dmg-noicon">+</i>`, `${safe(text.others)}（${rest.length}）`, `data-dmg-more aria-expanded="false"`) : ""}</div>
      <div class="dmg-total"><span>${safe(text.total)}<b data-v>${num(total)}</b></span><span>${safe(text.dps)}<b data-v>${num(total / seconds)}</b></span></div>`;
    values.push(num(total), num(total / seconds));
    // 列沒變就只換數字：捲動位置、滑鼠停留與正在按的按鈕都不會被打斷。
    const sign = html.replace(/<b data-v>[^<]*<\/b>/g, "").replace(/data-w="[^"]*"/g, "");
    if (sign !== this.sign) { const scroll = this.root.querySelector(".dmg-rows")?.scrollTop ?? 0; this.root.innerHTML = html; this.sign = sign; this.root.querySelector(".dmg-rows").scrollTop = scroll; }
    else [...this.root.querySelectorAll("[data-v]")].forEach((el, i) => { if (el.textContent !== values[i]) el.textContent = values[i]; });
    const widths = [...html.matchAll(/data-w="([^"]*)"/g)].map(m => m[1]); [...this.root.querySelectorAll(".dmg-bar")].forEach((el, i) => { el.style.width = `${widths[i]}%`; });
  }
}
