"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..");

const scannedRoots = [
  "package.json",
  "api",
  "modules",
  "packs",
  "scripts",
  "shared",
  "test"
];

const scannedExtensions = new Set([".js", ".json", ".md"]);

function collectFiles(relativePath, files = []) {
  const absolutePath = path.join(projectRoot, relativePath);
  if (!fs.existsSync(absolutePath)) {
    return files;
  }

  const stat = fs.statSync(absolutePath);
  if (stat.isFile()) {
    if (scannedExtensions.has(path.extname(absolutePath))) {
      files.push(absolutePath);
    }
    return files;
  }

  for (const entry of fs.readdirSync(absolutePath, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git") {
      continue;
    }
    collectFiles(path.join(relativePath, entry.name), files);
  }

  return files;
}

test("task356 运行时、Pack 资产和测试不应依赖旧工作区绝对路径", () => {
  const forbiddenFragments = [
    ["/Users", "rick"].join("/"),
    [["school", "safety", "runtime"].join("-"), ["school", "safety", "api"].join("-")].join("/"),
    ["school", "safety", "api"].join("-")
  ];
  const offenders = [];

  for (const relativeRoot of scannedRoots) {
    for (const filePath of collectFiles(relativeRoot)) {
      const text = fs.readFileSync(filePath, "utf8");
      for (const fragment of forbiddenFragments) {
        if (text.includes(fragment)) {
          offenders.push(`${path.relative(projectRoot, filePath)} -> ${fragment}`);
        }
      }
    }
  }

  assert.deepEqual(offenders, []);
});

test("task356 任务总线项目名应指向 TAD OS 主系统，School Safety 只作为 Pack 保留", () => {
  const busPath = path.join(projectRoot, ".school-safety-agent-bus.json");
  const packagePath = path.join(projectRoot, "package.json");
  const bus = JSON.parse(fs.readFileSync(busPath, "utf8"));
  const packageJson = JSON.parse(fs.readFileSync(packagePath, "utf8"));

  assert.equal(bus.project, "tad-os-runtime");
  assert.equal(packageJson.name, "tad-os-runtime");
  assert.equal(fs.existsSync(path.join(projectRoot, "packs", "school-safety")), true);
});
