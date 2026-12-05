/* Only the renderer gate: proves headless Chrome's WebGL runs on SwiftShader.
   Run this first on any new machine:  node tools/test/gate.js */
"use strict";
const T = require("./lib");
T.run(async () => { console.log("[gate] OK — safe to run map tests"); }, { server: false, limitMs: 60000 });
