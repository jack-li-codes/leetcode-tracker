import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";

function run(script, cwd) {
  const path = fileURLToPath(new URL("../scripts/" + script, import.meta.url));
  return spawnSync(process.execPath, [path], { cwd, encoding: "utf8", timeout: 5000 });
}

test("setup keeps the generated token out of console output", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "tracker-check-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const result = run("reminder-setup.js", cwd);
  assert.equal(result.status, 0);
  const secret = readFileSync(join(cwd, ".env.local"), "utf8").trim().split("=")[1];
  assert.ok(secret.length > 20);
  assert.ok(!(result.stdout + result.stderr).includes(secret));
});

test("LAN startup requires explicit opt-in", () => {
  const result = run("dev-lan.js", tmpdir());
  assert.equal(result.status, 1);
  assert.match(result.stderr, /LAN mode exposes/);
});

test("sample import leaves an existing tracker untouched", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "tracker-check-"));
  mkdirSync(join(cwd, "data"));
  const db = new Database(join(cwd, "data", "leet-tracker.db"));
  t.after(() => {
    db.close();
    rmSync(cwd, { recursive: true, force: true });
  });
  db.exec(`
    CREATE TABLE problems(leetcode_number, title, difficulty, leetcode_url, status, notes, pareto_order);
    CREATE TABLE review_history(id);
    CREATE TABLE fsrs_cards(id);
    INSERT INTO problems(title) VALUES ('Keep this');
    INSERT INTO review_history VALUES (1);
    INSERT INTO fsrs_cards VALUES (2);
  `);
  const result = run("seed-pareto-problems.mjs", cwd);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /requires an empty tracker/);
  assert.equal(db.prepare("SELECT title FROM problems").get().title, "Keep this");
  assert.equal(db.prepare("SELECT id FROM review_history").get().id, 1);
  assert.equal(db.prepare("SELECT id FROM fsrs_cards").get().id, 2);
});
