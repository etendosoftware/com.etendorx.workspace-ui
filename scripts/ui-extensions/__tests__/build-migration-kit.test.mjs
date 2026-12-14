import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { CHECK_FILE, buildCheck } from "../build-migration-kit.mjs";

const MODULE = "com.acme.sales";
let work;
let check;

/** Runs the built check from outside the repository. */
function run(...args) {
  return spawnSync(process.execPath, [check, ...args], { cwd: work, encoding: "utf8" });
}

before(async () => {
  work = mkdtempSync(path.join(tmpdir(), "newui-check-"));
  check = path.join(work, CHECK_FILE);
  await buildCheck(check);
  const web = path.join(work, "erp/modules", MODULE, "web", MODULE);
  mkdirSync(path.join(web, "newui"), { recursive: true });
  mkdirSync(path.join(web, "js"));
  writeFileSync(path.join(web, "newui/manifest.json"), '{ "apiVersion": 1, "files": ["acme.js"] }');
  writeFileSync(path.join(web, "newui/acme.js"), "const rows = [];\nrows.addList([1]);\n");
  writeFileSync(path.join(web, "js/acme.js"), "isc.OBPopup.create({});\n");
});

after(() => rmSync(work, { recursive: true, force: true }));

test("the built check only needs Node.js", () => {
  const required = [...readFileSync(check, "utf8").matchAll(/require\("([^"]+)"\)/g)].map((match) => match[1]);
  assert.ok(required.length > 0);
  assert.deepEqual(
    required.filter((name) => !name.startsWith("node:")),
    []
  );
});

test("lint reports the SmartClient code of a module with its file and line", () => {
  const { status, stderr } = run("lint", "--erp", "erp", "--module", MODULE);
  assert.equal(status, 1);
  assert.match(stderr, /com\.acme\.sales\/acme\.js:2 \.addList/);
});

test("lint fails when the module has no New UI files, instead of reporting no problems", () => {
  const { status, stdout, stderr } = run("lint", "--erp", "erp", "--module", "com.acme.other");
  assert.equal(status, 1);
  assert.equal(stdout, "");
  assert.match(stderr, /^no newui\/manifest\.json found for module com\.acme\.other/);
});

test("inventory lists the API the New UI does not offer", () => {
  const { status, stdout } = run("inventory", "--erp", "erp");
  assert.equal(status, 0);
  assert.match(stdout, /`isc\.OBPopup`/);
});

test("a wrong command shows the usage with the name of the file", () => {
  const { status, stderr } = run("other");
  assert.equal(status, 1);
  assert.match(stderr, /^usage: newui-check\.cjs lint\|inventory/);
});
