"use strict";

const { main } = require("./run-school-safety-v2-weather-api-real");

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`[context-facts-api-real] failed: ${error.stack || error.message || String(error)}\n`);
    process.exitCode = 1;
  });
}
