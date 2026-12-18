const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { compare, report } = require("../core");
const demo = fs.readFileSync("examples/support.jsonl", "utf8");
const item = { id: "secret-id", before: "ok", after: "no", rules: [{ equals: "ok" }] };
const run = (changes) => compare(JSON.stringify({ ...item, ...changes }));
test("mixed case counts both changes", () => {
  const r = compare(demo);
  assert.equal(r.cases[2].status, "Mixed");
  assert.equal(r.summary.lost, 2);
  assert.equal(r.summary.gained, 2);
});
test("maxChars counts Unicode code points", () =>
  assert.equal(run({ after: "🌱", rules: [{ maxChars: 1 }] }).summary.after, 1));
test("duplicate IDs rejected", () => assert.throws(() => compare(demo + "\n" + demo)));
test("invalid lines identified", () => assert.throws(() => compare("\n{"), /Line 2/));
test("reject unknown or ambiguous rules", () => {
  for (const rule of [{ script: "test" }, { json: false }, { contains: "a", equals: "b" }])
    assert.throws(() => run({ rules: [rule] }));
});
test("own JSON keys only", () =>
  assert.equal(run({ after: "{}", rules: [{ hasKey: "constructor" }] }).summary.after, 0));
test("report excludes user strings", () =>
  assert.doesNotMatch(JSON.stringify(report(run({}))), /secret-id|"ok"|"no"/));
test("CLI exit statuses", () => {
  const check = (s, flags = []) =>
    require("node:child_process").spawnSync(process.execPath, ["cli.js", "-", ...flags], {
      input: s,
    }).status;
  assert.equal(check(demo), 1);
  assert.equal(check("bad"), 2);
  const stable = JSON.stringify({ ...item, before: "no" });
  assert.equal(check(stable), 0);
  assert.equal(check(stable, ["--strict"]), 1);
});
test("empty output is allowed and compared literally", () => {
  assert.equal(run({ after: "", rules: [{ equals: "" }] }).summary.gained, 1);
});
