/**
 * Launcher of the module scripts migration tool (migrate-cli.ts): compiles the TypeScript sources on the fly as
 * CommonJS, with the "@/" paths of MainUI. Usage: see migrate-cli.ts.
 */
const path = require("node:path");

const mainUi = path.resolve(__dirname, "../../packages/MainUI");

require("ts-node").register({
  project: path.join(mainUi, "tsconfig.json"),
  transpileOnly: true,
  compilerOptions: { module: "commonjs", moduleResolution: "node" },
  // The packages are "type": "module"; this tool loads them as CommonJS.
  moduleTypes: { "**": "cjs", "../../scripts/**": "cjs" },
});
require("tsconfig-paths").register({ baseUrl: mainUi, paths: { "@/*": ["./*"] } });
require("./migrate-cli.ts");
