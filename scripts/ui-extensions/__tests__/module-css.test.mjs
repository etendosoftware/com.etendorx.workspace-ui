import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { MODULE_SCOPE_ATTRIBUTE, scopeModuleCss, scopeSelector } from "../module-css.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const postcss = createRequire(path.resolve(here, "../../../packages/MainUI/package.json"))("postcss");
const SCOPE = `[${MODULE_SCOPE_ATTRIBUTE}]`;

const scope = async (css) => (await postcss([scopeModuleCss()]).process(css, { from: undefined })).css;

test("the theme variables of :root and :host go on the module wrapper", () => {
  assert.equal(scopeSelector(":root"), SCOPE);
  assert.equal(scopeSelector(" :host "), SCOPE);
});

test("every other selector applies only inside the module wrapper, with the same specificity", () => {
  assert.equal(scopeSelector(".flex"), `:where(${SCOPE}) .flex`);
  assert.equal(scopeSelector(".hover\\:bg-white:hover"), `:where(${SCOPE}) .hover\\:bg-white:hover`);
});

test("scopes the rules of every layer, merges :root and :host, and leaves keyframes alone", async () => {
  const css = await scope(
    "@layer theme { :root, :host { --spacing: 0.25rem; } } @layer utilities { .flex { display: flex; } .a, .b { color: red; } } @keyframes spin { to { transform: rotate(360deg); } }"
  );
  assert.match(css, new RegExp(`${SCOPE.replace(/[[\]]/g, "\\$&")} \\{ --spacing`));
  assert.match(css, /:where\(\[data-newui-module\]\) \.flex \{ display: flex; \}/);
  assert.match(css, /:where\(\[data-newui-module\]\) \.a,\s*:where\(\[data-newui-module\]\) \.b/);
  assert.match(css, /to \{ transform/);
  assert.doesNotMatch(css, /:root/);
});

test("running it twice does not scope a rule again", async () => {
  const once = await scope("@layer utilities { .flex { display: flex; } }");
  assert.equal(await scope(once), once);
});
