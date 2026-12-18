"use strict";
const { compare, report, joinRuns, gate, markdown, junit } = require("./core");
const { readFileSync } = require("node:fs");
try {
  const [input, ...flags] = process.argv.slice(2);
  const formats = flags.filter((f) => f === "--markdown" || f === "--junit");
  const files = flags.filter((f) => !f.startsWith("--"));
  if (
    !input ||
    input.startsWith("--") ||
    formats.length > 1 ||
    files.length > 1 ||
    flags.some((f) => f.startsWith("--") && !["--markdown", "--junit", "--strict"].includes(f)) ||
    (input === "-" && files[0] === "-")
  )
    throw Error(
      "Usage: node cli.js pairs.jsonl [candidate.jsonl] [--strict] [--markdown | --junit]",
    );
  const read = (path) => readFileSync(path === "-" ? 0 : path, "utf8");
  const strict = flags.includes("--strict");
  const result = compare(files.length ? joinRuns(read(input), read(files[0])) : read(input));
  const output =
    formats[0] === "--markdown"
      ? markdown(result)
      : formats[0] === "--junit"
        ? junit(result, strict)
        : JSON.stringify(report(result), null, 2) + "\n";
  process.stdout.write(output);
  if (gate(result, strict)) process.exitCode = 1;
} catch (e) {
  console.error(e.code ? "Could not read cases." : e.message);
  process.exitCode = 2;
}
