"use strict";

const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const { writeFileSync } = require("node:fs");
const pkg = require("../package.json");
const lock = require("../package-lock.json");

const archive = process.argv[2];
const read = name => execFileSync("unzip", ["-p", archive, name]);
const files = execFileSync("unzip", ["-Z1", archive], { encoding: "utf8" }).trim().split("\n");
const manifest = JSON.parse(read("manifest.json"));
assert.equal(manifest.version, pkg.version, "Update package.json with the manifest version");
assert.equal(lock.packages[""].version, pkg.version, "Update package-lock.json");

// Hash the actual packaged files. ZIP timestamps vary across checkouts.
const header = {
  $schema: "http://cyclonedx.org/schema/bom-1.7.schema.json",
  bomFormat: "CycloneDX",
  specVersion: "1.7",
  version: 1,
};
const extension = {
  ...header,
  metadata: {
    lifecycles: [{ phase: "post-build" }],
    component: {
      type: "application",
      name: manifest.name,
      version: manifest.version,
      licenses: [{ license: { id: pkg.license } }],
    },
  },
  components: files.sort().map(name => ({
    type: "file",
    name,
    hashes: [{ alg: "SHA-256", content: createHash("sha256").update(read(name)).digest("hex") }],
  })),
};

// Include development packages even on a clean checkout without node_modules.
const inventory = JSON.parse(execFileSync("npm", [
  "sbom", "--package-lock-only", "--include=dev", "--include=optional",
  "--sbom-format=cyclonedx", "--sbom-type=application",
], { maxBuffer: 8 * 1024 * 1024 }));
// Keep npm's graph, use CycloneDX 1.7 tool components and omit run specific metadata.
const tooling = {
  ...header,
  metadata: {
    lifecycles: inventory.metadata.lifecycles,
    component: { ...inventory.metadata.component, name: pkg.name },
    tools: {
      components: [
        { type: "application", name: "Node.js", version: process.versions.node },
        { type: "application", name: "npm", version: inventory.metadata.tools[0].version },
      ],
    },
  },
  components: inventory.components,
  dependencies: inventory.dependencies,
};

for (const [path, bom] of [["sbom.cdx.json", extension], ["artifacts/tooling.cdx.json", tooling]]) {
  writeFileSync(path, JSON.stringify(bom, null, 2) + "\n");
}
