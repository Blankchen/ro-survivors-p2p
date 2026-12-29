// Test services keep their record books in SQLite files. Windows refuses to delete a file that is still open,
// and a test that "restarts" a service leaves the previous one open, so close them all before removing the folder.
import { rmSync } from "node:fs";
import { dirname } from "node:path";

const open = new Set();

/** Wrap createWorldBoss, createGuildWar or createLedger: what it opens on disk is closed by removeServiceFolder(). */
export const tracked = create => (options, ...rest) => {
  const service = create(options, ...rest);
  if (!options?.file) return service;
  // A guild war closes itself; a boss event only owns its record book.
  const owner = service.close ? service : service.history;
  if (!owner) return service; // its record book could not be opened
  const close = owner.close;
  const entry = { folder: dirname(options.file), close: () => owner.close() };
  open.add(entry);
  owner.close = () => { if (open.delete(entry)) close.call(owner); };
  return service;
};

export function removeServiceFolder(folder) {
  try { for (const entry of [...open]) if (entry.folder === folder) entry.close(); }
  finally { rmSync(folder, { recursive: true, force: true }); }
}
