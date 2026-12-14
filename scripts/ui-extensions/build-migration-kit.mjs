#!/usr/bin/env node
/*
 *************************************************************************
 * The contents of this file are subject to the Etendo License
 * (the "License"), you may not use this file except in compliance with
 * the License.
 * You may obtain a copy of the License at
 * https://github.com/etendosoftware/etendo_core/blob/main/legal/Etendo_license.txt
 * Software distributed under the License is distributed on an
 * "AS IS" basis, WITHOUT WARRANTY OF ANY KIND, either express or
 * implied. See the License for the specific language governing rights
 * and limitations under the License.
 * All portions are Copyright © 2021–2026 FUTIT SERVICES, S.L
 * All Rights Reserved.
 * Contributor(s): Futit Services S.L.
 *************************************************************************
 */

/**
 * Builds the files the public migration guide offers for download, so nobody needs this repository to migrate:
 *
 * - `newui-check.cjs`: `migrate-cli.ts` in a single file that only needs Node.js;
 * - `migrate-classic-js-to-new-ui-skill.zip`: the migration skill, with the same `newui-check.cjs` inside.
 *
 * Usage (from the client repository root; needs the `zip` command):
 *   pnpm build:migration-kit <output folder>
 *
 * The check holds the list of the script API the New UI offers: build and publish it again with every release.
 */

import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
export const CHECK_FILE = "newui-check.cjs";
const SKILL = "migrate-classic-js-to-new-ui";
export const SKILL_ZIP = `${SKILL}-skill.zip`;

/** Compiles the check into one CommonJS file without dependencies. */
export async function buildCheck(target) {
  const { version } = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  await build({
    entryPoints: [path.join(here, "migrate-cli.ts")],
    outfile: target,
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node18",
    tsconfig: path.join(root, "packages/MainUI/tsconfig.json"),
    banner: {
      js: [
        `// Check of the New UI files of Etendo modules. Built from the New UI ${version}: download it again when you update.`,
        "// Copyright © 2021–2026 FUTIT SERVICES, S.L. Etendo License:",
        "// https://github.com/etendosoftware/etendo_core/blob/main/legal/Etendo_license.txt",
      ].join("\n"),
    },
    logLevel: "warning",
  });
}

function zipSkill(check, target) {
  const work = mkdtempSync(path.join(tmpdir(), "migration-kit-"));
  try {
    cpSync(path.join(here, "skill", SKILL), path.join(work, SKILL), { recursive: true });
    cpSync(check, path.join(work, SKILL, CHECK_FILE));
    rmSync(target, { force: true });
    const { status, error } = spawnSync("zip", ["-qrX", target, SKILL], { cwd: work, stdio: "inherit" });
    if (error || status !== 0) {
      throw new Error(`zip failed: ${error?.message ?? `exit code ${status}`}`);
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

async function main() {
  const folder = process.argv[2];
  if (!folder) {
    throw new Error("usage: pnpm build:migration-kit <output folder>");
  }
  const out = path.resolve(folder);
  mkdirSync(out, { recursive: true });
  const check = path.join(out, CHECK_FILE);
  await buildCheck(check);
  zipSkill(check, path.join(out, SKILL_ZIP));
  console.log(`Wrote ${CHECK_FILE} and ${SKILL_ZIP} to ${out}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
