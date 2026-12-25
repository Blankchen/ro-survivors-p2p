import assert from "node:assert/strict";
import { test } from "node:test";
import { continues, decide, newest, outdated, sortFiles } from "../ro-survivors-frontend-2026-12-02/extensions/drive/sync.js";
import { readAnswer } from "../ro-survivors-frontend-2026-12-02/extensions/drive/redirect.js";
import { mayContinue } from "../ro-survivors-frontend-2026-12-02/extensions/drive/auto.js";
import { backupReminder } from "../ro-survivors-frontend-2026-12-02/save-guard.js";

const file = (n, digest, parent, more) => ({ id: "f" + n, digest, parent, createdTime: new Date(Date.UTC(2026, 11, 1) + n * 60000).toISOString(), ...more });
const one = file(1, "a"), two = file(2, "b", "f1");

test("a first device uploads, an empty one downloads, an emptied account is filled again", () => {
  assert.equal(decide({ files: [], local: "a", hasLocal: true }), "upload");
  assert.equal(decide({ files: [], local: "-", hasLocal: false }), "idle");
  assert.equal(decide({ files: [], base: { id: "f1", digest: "a" }, local: "a", hasLocal: true }), "upload");
  assert.equal(decide({ files: [one], local: "-", hasLocal: false }), "restore");
});

test("only an unchanged device takes over newer progress without asking", () => {
  const files = [two, one], base = { id: "f1", digest: "a" };
  assert.equal(decide({ files, base, local: "a", hasLocal: true }), "restore");
  assert.equal(decide({ files, base, local: "x", hasLocal: true }), "conflict");
  assert.equal(decide({ files, base, local: "b", hasLocal: true }), "adopt");
  assert.equal(decide({ files, local: "x", hasLocal: true }), "conflict");
  assert.equal(decide({ files, base: { id: "f2", digest: "b" }, local: "x", hasLocal: true }), "upload");
});

test("two devices uploading at the same moment are compared, not overwritten", () => {
  const files = [file(3, "c", "f1"), two, one];
  assert.equal(decide({ files, base: { id: "f2", digest: "b" }, local: "b", hasLocal: true }), "conflict");
  assert.equal(continues(files, "f3", "f2"), false);
  assert.equal(continues([{ id: "x", parent: "y" }, { id: "y", parent: "x" }], "x", "z"), false);
  assert.equal(decide({ files: [two], base: { id: "gone", digest: "a" }, local: "a", hasLocal: true }), "conflict");
});

test("with progress on both sides the save played last is used", () => {
  const at = Date.UTC(2026, 11, 20), head = { kills: 50, played: at, createdTime: new Date(at + 9e6).toISOString() }, base = { id: "f1", digest: "a", kills: 40 };
  assert.equal(newest({ head, base, changedAt: at + 1, kills: 41 }), "local");
  assert.equal(newest({ head, base, changedAt: at - 1, kills: 90 }), "cloud");
  // A save uploaded by an older version only knows when it was uploaded.
  assert.equal(newest({ head: { ...head, played: 0 }, base, changedAt: at + 1, kills: 41 }), "cloud");
  // Only opened here: an hour of play on the other device wins.
  assert.equal(newest({ head, base, changedAt: at + 1, kills: 40 }), "cloud");
  assert.equal(newest({ head: { ...head, kills: 40 }, base, changedAt: at + 1, kills: 40 }), "local");
  // Never synced before: a brand new character must not replace the real save.
  assert.equal(newest({ head, changedAt: at + 1, kills: 0 }), "cloud");
  assert.equal(newest({ head, changedAt: at - 1, kills: 51 }), "local");
  assert.equal(newest({ head, base, kills: 50 }), "cloud");
});

test("cleanup keeps recent versions, earlier days and turned down saves", () => {
  const files = [];
  for (let day = 0; day < 20; day++) for (let i = 0; i < 30; i++) files.push(file(day * 1440 + i, "d"));
  files[5].rejected = true;
  const sorted = sortFiles(files), gone = new Set(outdated(sorted)), kept = sorted.filter(f => !gone.has(f));
  assert.equal(kept.length, 11);
  assert.ok(kept.includes(files[5]));
  assert.deepEqual(kept.slice(0, 4), sorted.slice(0, 4));
  assert.equal(new Set(kept.map(f => f.createdTime.slice(0, 10))).size, 7);
});

// Every device plays, syncs late and races. Progress may only leave a device
// as a plain download when the cloud version replacing it was built on top of it;
// everything else goes through newest() and keeps the other save.
test("no progress is overwritten without a backup in 3,000 random histories", () => {
  let seed = 7, asked = 0, restored = 0;
  const random = n => (seed = Math.imul(seed ^ seed >>> 15, 2246822519) + 3266489917 >>> 0) % n;
  for (let round = 0; round < 3000; round++) {
    let files = [], next = 1, play = 0;
    const history = new Map();
    const devices = Array.from({ length: 3 }, () => ({ local: "", base: undefined, past: new Set() }));
    const upload = (d, parent) => {
      const f = file(next++, d.local, parent);
      history.set(f.id, new Set(d.past));
      files = sortFiles([f, ...files]);
      for (const old of outdated(files)) files.splice(files.indexOf(old), 1);
      d.base = { id: f.id, digest: f.digest };
    };
    const take = (d, f) => { d.local = f.digest; d.past = new Set(history.get(f.id)); d.base = { id: f.id, digest: f.digest }; };
    for (let step = 0; step < 25; step++) {
      const group = random(4) ? [devices[random(3)]] : devices.slice(0, 2);
      if (random(2)) for (const d of group) { d.local = "p" + round + "." + ++play; d.past.add(d.local); }
      const plans = group.map(d => ({ d, head: files[0], plan: decide({ files, base: d.base, local: d.local, hasLocal: !!d.local }) }));
      for (const { d, head, plan } of plans) {
        if (plan === "upload") upload(d, head?.id);
        else if (plan === "adopt") d.base = { id: head.id, digest: head.digest };
        else if (plan === "restore") {
          restored++;
          for (const p of d.past) assert.ok(history.get(head.id).has(p), "lost " + p);
          take(d, head);
        } else if (plan === "conflict") {
          asked++;
          if (random(2)) take(d, head);
          else { for (const p of history.get(head.id)) d.past.add(p); upload(d, head.id); } // Turned down by the player.
        } else assert.equal(plan, "idle");
      }
    }
  }
  assert.ok(asked > 1000 && restored > 1000, `${asked} ${restored}`);
});

test("the backup reminder stays quiet for two weeks", () => {
  const now = Date.now(), day = 86400000;
  assert.match(backupReminder(0, now), /還沒有備份過/);
  assert.equal(backupReminder(now - 13 * day, now), "");
  assert.match(backupReminder(now - 15 * day, now), /15 天/);
});

test("only a recent answer to this browser's own request is accepted", () => {
  const pending = { state: "s1", at: 1000 }, good = "#state=s1&access_token=t&expires_in=3600&scope=a%20b";
  assert.deepEqual(readAnswer(good, pending, 2000), { value: "t", expires: 2000 + 3540000, scope: "a b" });
  for (const [hash, asked, now] of [[good, null, 2000], [good, { state: "s2", at: 1000 }, 2000], [good, pending, 1000 + 16 * 60000], ["#access_token=t&expires_in=3600", {}, 2000]])
    assert.equal(readAnswer(hash, asked, now), null);
  assert.deepEqual(readAnswer("#state=s1&error=access_denied", pending, 2000), { error: "access_denied" });
  assert.deepEqual(readAnswer("#state=s1&access_token=t", pending, 2000), { error: "unknown" });
});

test("the automatic sign-in needs an earlier one and stops after two attempts without an answer", () => {
  for (const [state, allowed] of [[{}, false], [{ used: true }, true], [{ used: true, tries: 1 }, true], [{ used: true, tries: 2 }, false], [{ tries: 0 }, false]])
    assert.equal(mayContinue(state), allowed);
});
