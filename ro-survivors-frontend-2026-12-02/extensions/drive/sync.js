// Decisions only, no network. Every upload is a new file that names the file it
// continues, because Drive cannot refuse a write when another device was first.
// A fork is then visible in the list and nobody's progress is overwritten.
export const keepRecent = 4, keepDays = 6, keepRejected = 3;

export function sortFiles(files) {
  return [...files].sort((a, b) => b.createdTime.localeCompare(a.createdTime) || b.id.localeCompare(a.id));
}

export function continues(files, from, base) {
  const byId = new Map(files.map(file => [file.id, file]));
  const seen = new Set();
  for (let id = from; id && !seen.has(id); id = byId.get(id)?.parent) {
    if (id === base) return true;
    seen.add(id);
  }
  return false;
}

// base is the cloud version this device last matched: {id, digest}.
export function decide({files, base, local, hasLocal}) {
  const head = files[0];
  // Nothing can be overwritten in an empty account.
  if (!head) return hasLocal ? "upload" : "idle";
  if (local === head.digest) return "adopt";
  if (!hasLocal) return "restore";
  if (!base) return "conflict";
  if (base.id === head.id) return "upload";
  if (local === base.digest && continues(files, head.id, base.id)) return "restore";
  return "conflict";
}

// Both sides have progress of their own. Take the one played last, without asking:
// the other one is kept (in the cloud, or in this browser's save history).
// changedAt is unknown on a device that has not run this version before.
export function newest({head, base, changedAt, kills}) {
  // Never synced with this save, e.g. a new character made before signing in:
  // the time says nothing about which one matters.
  if (!base || !changedAt) return kills > head.kills ? "local" : "cloud";
  // Only looked around here, while the other device went out to fight.
  if (base.kills !== undefined && kills <= base.kills && head.kills > base.kills) return "cloud";
  return changedAt > (head.played || Date.parse(head.createdTime)) ? "local" : "cloud";
}

// Uploads can be a minute apart, so "the latest ten" would forget yesterday.
// Keep the newest few, one per earlier day and the versions a player turned down.
export function outdated(files) {
  const keep = new Set(files.slice(0, keepRecent).map(file => file.id)), days = new Set();
  for (const file of files.slice(keepRecent)) {
    const day = file.createdTime.slice(0, 10);
    if (days.has(day) || days.size === keepDays) continue;
    days.add(day);
    keep.add(file.id);
  }
  for (const file of files.filter(file => file.rejected).slice(0, keepRejected)) keep.add(file.id);
  return files.filter(file => !keep.has(file.id));
}
