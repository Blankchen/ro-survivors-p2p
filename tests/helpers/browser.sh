#!/usr/bin/env bash
# 瀏覽器測試共用名額：同時最多跑 BROWSER_SLOTS 個（預設 2），排不到就等，免得好幾個 Chrome 一起搶 CPU。
#   bash tests/helpers/browser.sh node tests/xxx-browser.mjs
# 單次最多跑 BROWSER_TIMEOUT 秒（預設 240）。要量很多場難度時改用 content-balance.mjs --list，整批只占一個名額：
#   BROWSER_TIMEOUT=1800 bash tests/helpers/browser.sh node tests/content-balance.mjs --list=場次.txt
slots="${BROWSER_SLOTS:-2}" dir="${TMPDIR:-/tmp}/ro-browser-slots"
[[ "$slots" =~ ^[1-9][0-9]*$ ]] || { echo "BROWSER_SLOTS 要是 1 以上的整數" >&2; exit 2; }
mkdir -p "$dir"
while :; do
  for ((i = 1; i <= slots; i++)); do
    slot="$dir/$i"
    if mkdir "$slot" 2>/dev/null; then
      echo $$ > "$slot/pid"
      trap 'rm -rf "$slot"' EXIT
      trap 'exit 130' INT TERM
      timeout "${BROWSER_TIMEOUT:-240}" "$@"
      exit $?
    fi
    # 占名額的程序已經不在，就是中斷時留下的；剛建立還沒寫 pid 的先等一分鐘。
    if pid="$(cat "$slot/pid" 2>/dev/null)" && [ -n "$pid" ]; then kill -0 "$pid" 2>/dev/null || rm -rf "$slot"
    elif [ -n "$(find "$slot" -maxdepth 0 -mmin +1 2>/dev/null)" ]; then rm -rf "$slot"; fi
  done
  sleep 1
done
