"""把 scripts/wiki/boss-art.txt 列出的頭目轉成遊戲圖集。

用法：python scripts/build-boss-sprites.py <下載快取資料夾> [--fetch] [--only id,id]
--fetch 從公開的 ragassets 服務逐張下載（一次一張、有快取就不重抓）；不加時只用快取組圖。
輸出 assets/sprites/bosses/<編號>.png 與 extensions/content/data/boss-sheets.json，再執行 scripts/wiki/stages.mjs。
需要 Pillow。圖像權利屬原權利人。
"""
import argparse, io, json, time, urllib.error, urllib.request
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
GAME = ROOT / "ro-survivors-frontend-2026-12-02"
HOST = "https://assets.latam-tools.com.br/image"
ACTIONS = {"idle": 0, "walk": 8, "attack": 16, "hurt": 24, "die": 32}
CANVAS, OX, OY = 1000, 500, 700
MAX_PIXELS, MAX_SIDE = 5_000_000, 4096  # 再大手機的顯示記憶體會吃緊


def fetch(job, action, cache):
    path = cache / f"{job}-{action}.png"
    if path.exists():
        return
    url = f"{HOST}?job={job}&action={action}&canvas={CANVAS}x{CANVAS}%2B{OX}%2B{OY}&enableShadow=false"
    request = urllib.request.Request(url, headers={"User-Agent": "sprite-build/1.0"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                data = response.read()
            Image.open(io.BytesIO(data)).verify()
            path.write_bytes(data)
            break
        except urllib.error.HTTPError as error:
            print("skip", job, action, error.code, flush=True)
            if error.code in (400, 404, 500):
                path.with_suffix(".missing").write_text(str(error.code))
                return
            time.sleep(10 * (attempt + 1))
        except OSError as error:
            print("retry", job, action, error, flush=True)
            time.sleep(5)
    time.sleep(.15)


def frames(path):
    image = Image.open(path)
    result = []
    for i in range(getattr(image, "n_frames", 1)):
        image.seek(i)
        full = image.convert("RGBA")
        box = full.getbbox() or (OX, OY, OX + 1, OY + 1)
        result.append((full.crop(box), OX - box[0], OY - box[1]))
        delay = image.info.get("duration") or 100
    return result, delay


def pack(images):
    """依高度排成一列一列，盡量接近正方形。"""
    order = sorted(range(len(images)), key=lambda i: -images[i].height)
    area = sum((im.width + 1) * (im.height + 1) for im in images)
    limit = max(max(im.width for im in images) + 1, min(2048, int(area ** .5 * 1.15)))
    x = y = row = 0
    spots = [None] * len(images)
    for i in order:
        im = images[i]
        if x + im.width > limit:
            x, y, row = 0, y + row + 1, 0
        spots[i] = (x, y)
        x += im.width + 1
        row = max(row, im.height)
    sheet = Image.new("RGBA", (limit, y + row))
    for im, spot in zip(images, spots):
        sheet.paste(im, spot)
    return sheet, spots


def build(job, cache, out):
    """回傳精簡格式：f 影格 [x,y,寬,高,原點x,原點y]、a 動作 {名稱:[毫秒,[朝下],[朝上]]}、z 縮圖後要放大的倍數；左右鏡像由遊戲載入時產生。"""
    unique, images, frame_list, actions = {}, [], [], {}

    def add(im, ox, oy):
        key = im.size, im.tobytes()
        if key not in unique:
            unique[key] = len(images)
            images.append(im)
        entry = (unique[key], ox, oy)
        if entry not in frame_list:
            frame_list.append(entry)
        return frame_list.index(entry)

    for name, base in ACTIONS.items():
        rows = []
        for side in (0, 4):
            path = cache / f"{job}-{base + side}.png"
            if path.exists():
                found, delay = frames(path)
                rows.append([add(*f) for f in found])
        if len(rows) == 2:
            actions[name] = [round(delay * 1.5), *rows]
    if "idle" not in actions:
        return None
    for name in ACTIONS:
        actions.setdefault(name, actions["idle"])
    sheet, spots = pack(images)
    ratio = min(1, (MAX_PIXELS / (sheet.width * sheet.height)) ** .5)
    while ratio < 1 or sheet.height > MAX_SIDE:
        small = [im.resize((max(1, round(im.width * ratio)), max(1, round(im.height * ratio))), Image.Resampling.LANCZOS) for im in images]
        sheet, spots = pack(small)
        if sheet.height <= MAX_SIDE:
            frame_list = [(i, round(ox * ratio, 1), round(oy * ratio, 1)) for i, ox, oy in frame_list]
            images = small
            break
        ratio *= .9
    sheet.quantize(256, method=Image.Quantize.FASTOCTREE).save(out / f"{job}.png", optimize=True)
    return {"f": [[*spots[i], *images[i].size, ox, oy] for i, ox, oy in frame_list], "a": actions, **({"z": round(1 / ratio, 4)} if ratio < 1 else {})}


def borrowed_sounds(sprite):
    """音效沿用原本借用外型的那一套。"""
    path = GAME / "assets/sprites" / f"{sprite}.json"
    data = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {"actions": {}}
    return {name: action["sounds"] for name, action in data["actions"].items() if action.get("sounds")}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("cache", type=Path)
    parser.add_argument("--fetch", action="store_true")
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    rows = [line.split() for line in (ROOT / "scripts/wiki/boss-art.txt").read_text(encoding="utf-8").splitlines() if line and line[0] != "#"]
    jobs = sorted({int(row[1]) for row in rows})
    if args.fetch:
        for n, job in enumerate(jobs, 1):
            for base in ACTIONS.values():
                for side in (0, 4):
                    fetch(job, base + side, args.cache)
            print(n, "/", len(jobs), job, flush=True)
        return
    out = GAME / "assets/sprites/bosses"
    out.mkdir(parents=True, exist_ok=True)
    old = {}
    for line in (ROOT / "scripts/wiki/stages-art.txt").read_text(encoding="utf-8").splitlines():
        if line and line[0] != "#":
            old[line.split()[0]] = line.split()[1]
    first = {int(row[1]): old.get(row[0], "") for row in reversed(rows)}
    sheets, missing = {}, []
    for job in jobs:
        data = build(job, args.cache, out)
        if not data:
            missing.append(job)
            continue
        sounds = {}
        for name, marks in borrowed_sounds(first[job]).items():
            sounds[name] = {str(min(int(at), len(data["a"][name][1]) - 1)): sound for at, sound in marks.items() if name in data["a"]}
        sheets[job] = {**data, **({"s": sounds} if sounds else {})}
    print("沒有圖：", missing)
    lines = ",\n".join(f'"{job}":' + json.dumps(data, separators=(",", ":")) for job, data in sheets.items())
    (GAME / "extensions/content/data/boss-sheets.json").write_text("{\n" + lines + "\n}\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
