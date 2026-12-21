"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const Ajv = require("ajv");

// CycloneDX specification 1.7.2. An optional local schema directory allows offline checks.
const revision = "349314a9d7671d7d2ca5b711a725f49a73979da6";
async function schema(name) {
  const file = name + ".schema.json";
  if (process.argv[2]) return JSON.parse(readFileSync(process.argv[2] + "/" + file));
  const response = await fetch(`https://raw.githubusercontent.com/CycloneDX/specification/${revision}/schema/${file}`);
  if (!response.ok) throw new Error(`Cannot load ${file} (HTTP ${response.status})`);
  return response.json();
}

async function main() {
  const [bom, ...references] = await Promise.all(
    ["bom-1.7", "spdx", "jsf-0.82", "cryptography-defs"].map(schema)
  );
  const ajv = new Ajv({ schemas: references, strict: false, validateFormats: false });
  const validate = ajv.compile(bom);
  for (const file of ["sbom.cdx.json", "artifacts/tooling.cdx.json"]) {
    const data = JSON.parse(readFileSync(file));
    assert.equal(data.specVersion, "1.7");
    if (!validate(data)) throw new Error(file + " " + ajv.errorsText(validate.errors));
    console.log(`${file} passed CycloneDX 1.7 validation (${data.components.length} components)`);
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
