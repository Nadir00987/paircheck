const test = require("node:test"),
  assert = require("node:assert/strict");
const { compare, joinRuns, markdown, junit, gate, changedSpan } = require("../core");
const fs = require("node:fs");
const a = fs.readFileSync("examples/baseline.jsonl", "utf8"),
  b = fs.readFileSync("examples/candidate.jsonl", "utf8");
const data = compare(joinRuns(a, b));
const run = (s, rules) =>
  compare(JSON.stringify({ id: "private-id", before: s, after: s, rules }));
test("candidate rows can arrive in reverse order", () => {
  assert.equal(data.summary.lost, 3);
  assert.equal(data.cases[0].id, "order-status");
  assert.equal(data.cases[0].after, '{"status":"shipped"}');
});
test("missing and extra IDs cause a hard error", () =>
  assert.throws(
    () => joinRuns(a, b.replace("order-status", "not-an-order")),
    /Missing: 1. Extra: 1/,
  ));
test("duplicate rows fail", () => assert.throws(() => joinRuns(a, b + b), /duplicate/));
test("candidate cannot override the rules", () =>
  assert.throws(() => joinRuns(a, a), /candidate rules/));
test("JSON pointer handles escapes and nested arrays", () =>
  assert.equal(
    run('{"a/b":[{"x~y":true}]}', [{ jsonAt: ["/a~1b/0/x~0y", true] }]).summary.after,
    1,
  ));
test("missing is different from explicit null", () =>
  assert.equal(
    run('{"a":null}', [{ jsonAt: ["/a", null] }, { jsonAt: ["/b", null] }]).summary.after,
    1,
  ));
test("invalid pointer escapes rejected", () =>
  assert.throws(() => run("{}", [{ jsonAt: ["/a~3", 2] }])));
test("minChars counts code points and icontains ignores case", () =>
  assert.equal(run("A🦊", [{ minChars: 3 }, { icontains: "a" }]).summary.after, 1));
test("strict mode blocks an existing failure", () => {
  const r = run("x", [{ equals: "y" }]);
  assert.equal(gate(r), false);
  assert.equal(gate(r, true), true);
  assert.match(junit(r), /skipped="1"/);
  assert.match(junit(r, true), /failures="1"/);
});
test("all compact exports exclude IDs, content and arguments", () => {
  for (const fn of [markdown, junit])
    assert.doesNotMatch(
      fn(run("sensitive", [{ contains: "secret" }])),
      /sensitive|secret|private-id/,
    );
});
test("Unicode span is reversible", () => {
  const pair = ["💡 One.", "💡 Two."];
  const changes = changedSpan(...pair);
  assert.deepEqual(
    changes.map((p) => p.join("")),
    pair,
  );
  assert.equal(changes[0][1], "One");
});
test("CLI emits JUnit for two files and fails on regressions", () => {
  const r = require("node:child_process").spawnSync(
    process.execPath,
    ["cli.js", "examples/baseline.jsonl", "examples/candidate.jsonl", "--junit"],
    { encoding: "utf8" },
  );
  assert.equal(r.status, 1);
  assert.match(r.stdout, /failures="3"/);
});
