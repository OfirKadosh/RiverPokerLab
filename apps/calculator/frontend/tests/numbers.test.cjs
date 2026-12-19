const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const ts = require("typescript");

const source = readFileSync(join(__dirname, "../src/lib/numbers.ts"), "utf8");
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const exported = {};
new Function("exports", code)(exported);
const { parseNumbers, checkList } = exported;

test("Lists accept commas, spaces and new lines and flag unreadable entries", () => {
  assert.deepEqual(parseNumbers("50, 30\n20"), [50, 30, 20]);
  assert.deepEqual(parseNumbers(""), []);
  assert.equal(Number.isNaN(parseNumbers("5, x")[1]), true);
  assert.equal(Number.isNaN(parseNumbers("-5")[0]), true);
});

test("List checks report length and format problems", () => {
  assert.match(checkList([], "stacks", { min: 2 }), /at least 2/);
  assert.match(checkList([1, 2, 3], "stacks", { max: 2 }), /at most 2/);
  assert.match(checkList([1, NaN], "stacks"), /must be numbers/);
  assert.equal(checkList([1, 2], "stacks"), "");
});
