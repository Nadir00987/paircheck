# Paircheck

[**Open the live demo**](https://paircheck-nadir.nadyi-s-0679.chatgpt.site) · [Mobile view](docs/mobile.png) · [Example cases](examples/support.jsonl) · [MIT license](LICENSE)

**Both runs pass 8 of 11 checks. The second one drops a delivery date and breaks a length limit.** Paircheck compares individual rules so a recovery in one case cannot hide a regression in another.

![Two support runs with equal totals and two regressions](docs/desktop.png)

## Reproduce the example

1. Choose **New failures** in the demo. Open **order-status** and look for the missing `eta` field.
2. Select **short-reply**. The candidate now includes the refund window but exceeds 32 characters. Both changes count.
3. Open **Compare data**, choose **Two runs matched by ID**, then **Try two sample runs**. The candidate file is deliberately reversed. Use the search box to find **delivery-region**.
4. Save JSON, Markdown or JUnit XML. Reports always include every case, regardless of the current filter.

Use the browser app without a server by extracting the repository and opening `index.html`. Paircheck works with responses you already have. It does not contact a model provider or charge for inference.

## Supply data

Use JSON Lines, one complete JSON object per nonblank line. IDs are unique, nonempty strings. All responses are strings, including serialized JSON.

### One file

```json
{"id":"greeting","before":"Hi Sam","after":"Hello Sam","rules":[{"contains":"Sam"},{"maxChars":8}]}
```

Choose **Open JSONL**, or paste into the single-file editor.

### Two files

Keep rules on the [baseline](examples/baseline.jsonl).

```json
{"id":"a1","output":"Hello Sam","rules":[{"contains":"Sam"}]}
```

The [candidate](examples/candidate.jsonl) must contain the same IDs, in any order, without a rules key.

```json
{"id":"a1","output":"Hello there"}
```

Duplicate IDs and a mismatch in either direction stop the comparison. Results follow baseline order. In the included two-file example, 12 checks expose three regressions and two recoveries.

![Two-file example filtered to the changed delivery zone](docs/two-runs.png)

## Rule reference

Each rule object has exactly one key. Use 1–50 rules per case.

| Key | Example argument | Pass condition |
| --- | --- | --- |
| contains | `"Monday"` | Literal substring is present |
| icontains | `"monday"` | Substring matches after JavaScript lowercasing |
| excludes | `"internal"` | Literal substring is absent |
| equals | `"OK"` | Exact match including whitespace |
| minChars | `4` | At least four Unicode code points |
| maxChars | `80` | At most 80 Unicode code points |
| json | `true` | Response parses as JSON |
| hasKey | `"id"` | Top-level JSON object has this own key |
| jsonAt | `["/items/0/id", 7]` | Value at the JSON pointer matches a scalar exactly |

Use `~1` for a slash and `~0` for a tilde inside a pointer segment. The empty pointer addresses the root. Null is distinct from a missing key. String rules are case-sensitive except for icontains. Character limits count code points, so a compound emoji may count as several.

## Command line and CI

Use Node.js 22 or 24. There are no package installation steps. Run from this directory.

```sh
node --test
node cli.js examples/support.jsonl > report.json
node cli.js examples/baseline.jsonl examples/candidate.jsonl --markdown > report.md
node cli.js examples/support.jsonl --strict --junit > checks.xml
```

The examples intentionally exit 1. Each prints a complete report before exiting. Use `-` for either input to read stdin. Choose one output format.

| Code | Meaning |
| --- | --- |
| 0 | Default mode found no newly failed check, or strict mode found no current failure |
| 1 | At least one regression, or any failure under `--strict` |
| 2 | Invalid arguments, unreadable input or invalid data |

Default JUnit output marks existing failures as skipped. Strict mode counts them as failures. The JSON and Markdown reports describe outcomes independently of the gate. For a CI pipeline, run the command with your fixtures and preserve its exit status. Avoid using an unconditional success fallback.

## Limitations and privacy

- Up to 5,000 cases, 2 MiB per browser file and 4.2 million UTF-16 units after joining or pasting. Very large inputs may slow the browser.
- The highlighter marks one changed span between a shared prefix and suffix. This shortcut can include unchanged words inside the span. Assertions always use the original strings.
- Checks test structure and text. They cannot determine factual accuracy or general model quality.
- Reports omit case IDs, output text and arguments. They include positions, rule names and outcomes. Screenshots of your own data can still reveal sensitive text. See [security notes](SECURITY.md).

## Development

[Contributing](CONTRIBUTING.md) covers automated tests and screenshot reproduction. [Release notes](CHANGELOG.md) describe the current version. Created by Nadir Nawaz under the [MIT license](LICENSE).
