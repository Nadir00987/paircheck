"use strict";
function evaluate(line, number, seen) {
  const fail = (message) => {
    throw Error("Line " + number + ": " + message);
  };
  let item;
  try {
    item = JSON.parse(line);
  } catch {
    fail("invalid JSON");
  }
  if (!item || typeof item.id !== "string" || !item.id.trim() || seen.has(item.id))
    fail("expected a unique nonempty string id");
  seen.add(item.id);
  const { id, before, after, rules } = item;
  if (typeof before !== "string" || typeof after !== "string")
    fail("before and after must be strings");
  if (!Array.isArray(rules) || rules.length === 0 || rules.length > 50)
    fail("provide 1–50 rules");
  const results = rules.map((rule) => {
    if (
      !rule ||
      typeof rule !== "object" ||
      Array.isArray(rule) ||
      Object.keys(rule).length !== 1
    )
      fail("each rule needs exactly one key");
    const [[op, value]] = Object.entries(rule);
    const string = typeof value === "string" && value.length > 0;
    let test;
    if (op === "contains" && string) test = (s) => s.includes(value);
    else if (op === "excludes" && string) test = (s) => !s.includes(value);
    else if (op === "equals" && typeof value === "string") test = (s) => s === value;
    else if (op === "maxChars" && Number.isSafeInteger(value) && value >= 0)
      test = (s) => Array.from(s).length <= value;
    else if (op === "json" && value === true)
      test = (s) => {
        try {
          JSON.parse(s);
          return true;
        } catch {
          return false;
        }
      };
    else if (op === "hasKey" && string)
      test = (s) => {
        try {
          const v = JSON.parse(s);
          return (
            v !== null && typeof v === "object" && !Array.isArray(v) && Object.hasOwn(v, value)
          );
        } catch {
          return false;
        }
      };
    else if (op === "icontains" && string)
      test = (s) => s.toLowerCase().includes(value.toLowerCase());
    else if (op === "minChars" && Number.isSafeInteger(value) && value >= 0)
      test = (s) => Array.from(s).length >= value;
    else if (
      op === "jsonAt" &&
      Array.isArray(value) &&
      value.length === 2 &&
      typeof value[0] === "string" &&
      (value[0] === "" || value[0].startsWith("/")) &&
      !/~(?![01])/.test(value[0]) &&
      (value[1] === null || ["boolean", "number", "string"].includes(typeof value[1]))
    ) {
      const parts = value[0]
        .split("/")
        .slice(1)
        .map((k) => k.replaceAll("~1", "/").replaceAll("~0", "~"));
      test = (s) => atPointer(s, parts) === value[1];
    } else fail("unknown rule or invalid argument");
    return { op, value, old: test(before), now: test(after) };
  });
  const lost = results.filter((r) => r.old && !r.now).length,
    gained = results.filter((r) => !r.old && r.now).length;
  const status =
    lost && gained
      ? "Mixed"
      : lost
        ? "Regression"
        : gained
          ? "Improved"
          : results.every((r) => r.now)
            ? "Passing"
            : "Still failing";
  return { id, before, after, results, lost, gained, status };
}
function compare(source) {
  const seen = new Set(),
    cases = [];
  for (const [i, line] of source.split(/\r?\n/).entries())
    if (line.trim()) {
      if (cases.length >= 5000) throw Error("Maximum 5,000 cases.");
      cases.push(evaluate(line, i + 1, seen));
    }
  if (!cases.length || cases.length > 5000) throw Error("Expected 1–5,000 cases.");
  const rules = cases.flatMap((c) => c.results);
  return {
    cases,
    summary: {
      cases: cases.length,
      checks: rules.length,
      before: rules.filter((r) => r.old).length,
      after: rules.filter((r) => r.now).length,
      lost: rules.filter((r) => r.old && !r.now).length,
      gained: rules.filter((r) => !r.old && r.now).length,
    },
  };
}
// Omit case IDs, response bodies and rule arguments from portable reports.
function report({ cases, summary }) {
  return {
    summary,
    rows: cases.map(({ status, results }, i) => ({
      row: i + 1,
      status,
      checks: results.map(({ op, old, now }) => ({ op, old, now })),
    })),
  };
}
// Resolve a JSON pointer without following inherited properties.
function atPointer(text, parts) {
  try {
    let node = JSON.parse(text);
    for (const key of parts) {
      if (node === null || typeof node !== "object" || !Object.hasOwn(node, key)) return;
      if (Array.isArray(node) && !/^([1-9][0-9]*|0)$/.test(key)) return;
      node = node[key];
    }
    return node;
  } catch {
    return;
  }
}
function parseRun(source, baseline) {
  const map = new Map(),
    label = baseline ? "Baseline" : "Candidate";
  for (const [i, line] of source.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const fail = (msg) => {
      throw Error(label + " line " + (i + 1) + ": " + msg);
    };
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      fail("invalid JSON");
    }
    if (!obj || typeof obj.id !== "string" || !obj.id.trim() || map.has(obj.id))
      fail("missing or duplicate id");
    if (typeof obj.output !== "string") fail("output must be a string");
    if (baseline && !Array.isArray(obj.rules)) fail("provide rules on the baseline");
    if (!baseline && Object.hasOwn(obj, "rules"))
      fail("remove candidate rules to avoid changing the baseline");
    map.set(obj.id, obj);
    if (map.size > 5000) fail("too many cases");
  }
  if (!map.size) throw Error(label + " is empty.");
  return map;
}
function joinRuns(baseline, candidate) {
  const a = parseRun(baseline, true),
    b = parseRun(candidate, false);
  const missing = [...a.keys()].filter((id) => !b.has(id)).length;
  const extra = b.size - (a.size - missing);
  if (missing || extra)
    throw Error("Case IDs differ. Missing: " + missing + ". Extra: " + extra + ".");
  return [...a.values()]
    .map(({ id, output, rules }) =>
      JSON.stringify({ id, before: output, after: b.get(id).output, rules }),
    )
    .join("\n");
}
// Highlight one changed span. A shared prefix and suffix keep the cost linear.
function changedSpan(before, after) {
  const left = Array.from(before),
    right = Array.from(after);
  let a = 0,
    b = 0;
  const size = Math.min(left.length, right.length);
  while (a < size && left[a] === right[a]) a++;
  while (b < size - a && left[left.length - b - 1] === right[right.length - b - 1]) b++;
  return [left, right].map((t) => [
    t.slice(0, a).join(""),
    t.slice(a, t.length - b).join(""),
    t.slice(t.length - b).join(""),
  ]);
}
function gate(result, strict = false) {
  const s = result.summary;
  return strict ? s.after < s.checks : s.lost > 0;
}
function markdown(data) {
  const { summary: s, rows } = report(data);
  return (
    [
      "# Paircheck comparison",
      "",
      s.before +
        " to " +
        s.after +
        " of " +
        s.checks +
        " checks passed. " +
        s.lost +
        " lost, " +
        s.gained +
        " recovered.",
      "",
      "| Case | Result | Failed rules now |",
      "| --- | --- | --- |",
      ...rows.map(
        (r) =>
          "| " +
          r.row +
          " | " +
          r.status +
          " | " +
          (r.checks
            .filter((c) => !c.now)
            .map((c) => c.op)
            .join(", ") || "None") +
          " |",
      ),
    ].join("\n") + "\n"
  );
}
function junit(data, strict = false) {
  const { summary: s, rows } = report(data);
  const failures = strict ? s.checks - s.after : s.lost;
  const tags = rows.flatMap((r) =>
    r.checks.map((check, i) => {
      const fail = !check.now && (strict || check.old);
      const tag = fail
        ? '<failure message="' + (check.old ? "Regression" : "Existing failure") + '"/>'
        : !check.now
          ? '<skipped message="Existing failure"/>'
          : "";
      return (
        '  <testcase classname="case_' +
        r.row +
        '" name="' +
        check.op +
        "_" +
        (i + 1) +
        '">' +
        tag +
        "</testcase>"
      );
    }),
  );
  return (
    '<testsuite name="Paircheck" tests="' +
    s.checks +
    '" failures="' +
    failures +
    '" skipped="' +
    (s.checks - s.after - failures) +
    '">\n' +
    tags.join("\n") +
    "\n</testsuite>\n"
  );
}
if (typeof module !== "undefined")
  module.exports = { compare, report, joinRuns, changedSpan, gate, markdown, junit };
