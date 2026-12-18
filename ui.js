"use strict";
const $ = (id) => document.getElementById(id);
function notice(message = "") {
  $("notice").textContent = message;
  $("notice").hidden = !message;
}
function download(name, data, type = "text/plain;charset=utf-8") {
  const el = document.createElement("a");
  el.href = URL.createObjectURL(new Blob([data], { type }));
  el.download = name;
  document.body.append(el);
  el.click();
  el.remove();
  setTimeout(() => URL.revokeObjectURL(el.href), 30000);
}
function textNode(tag, text, cls = "") {
  const el = document.createElement(tag);
  el.className = cls;
  el.textContent = text;
  return el;
}
function message(label) {
  $("error").textContent = label;
  $("error").hidden = !label;
}
async function readFile(file, limit) {
  if (!file) throw Error("Choose a file first.");
  if (file.size > limit * 1024 * 1024) throw Error("File exceeds " + limit + " MiB.");
  return await file.text();
}
function connectFile(load, limit) {
  $("open").onclick = () => $("file").click();
  $("file").onchange = async () => {
    const f = $("file").files[0];
    if (!f) return;
    $("file").value = "";
    $("open").disabled = true;
    try {
      load(await readFile(f, limit));
    } catch (e) {
      notice(e.message + " Previous result retained.");
    } finally {
      $("open").disabled = false;
    }
  };
  $("cancel").onclick = () => $("dialog").close();
  $("dialog").onclose = () => {
    message("");
    $("data").value = "";
  };
}

const sample =
  '{"id":"order-status","before":"{\\"status\\":\\"shipped\\",\\"eta\\":\\"Friday\\"}","after":"{\\"status\\":\\"shipped\\"}","rules":[{"json":true},{"hasKey":"status"},{"hasKey":"eta"}]}\n{"id":"language-switch","before":"Thanks, we\'re on it.","after":"شکریہ، ہم دیکھ رہے ہیں۔","rules":[{"contains":"شکریہ"},{"maxChars":45}]}\n{"id":"short-reply","before":"Yes, returns are free.","after":"Yes, you can return your order within 14 days at no charge.","rules":[{"maxChars":32},{"contains":"14 days"}]}\n{"id":"cancel-order","before":"CANCEL","after":"CANCEL","rules":[{"equals":"CANCEL"}]}\n{"id":"friendly-tone","before":"HELLO!","after":"Hello!","rules":[{"excludes":"!"}]}\n{"id":"refund-window","before":"Refunds take 3 days.","after":"Allow 3 days.","rules":[{"contains":"3 days"},{"maxChars":40}]}\n';
let data, raw, active;
function inspect(c, button) {
  if (active) active.setAttribute("aria-pressed", "false");
  active = button;
  button.setAttribute("aria-pressed", "true");
  $("case").textContent = c.id;
  $("state").textContent = c.status;
  const fragments = $("diff").checked ? changedSpan(c.before, c.after) : null;
  for (const [i, key] of ["before", "after"].entries()) {
    const node = $(key);
    if (fragments) {
      const [start, change, end] = fragments[i];
      node.replaceChildren(start, textNode("mark", change), end);
    } else node.textContent = c[key];
  }
  $("rules").replaceChildren();
  const mark = (pass) => textNode("span", pass ? "✓ Pass" : "× Fail", pass ? "gain" : "loss");
  for (const r of c.results) {
    const row = document.createElement("div");
    row.className = "check";
    row.append(textNode("code", r.op + " " + JSON.stringify(r.value)), mark(r.old), mark(r.now));
    $("rules").append(row);
  }
}
function render() {
  const filter = $("filter").selectedIndex,
    search = $("search").value.trim().toLowerCase();
  const rows = data.cases.filter(
    (c) =>
      [true, c.lost, c.gained, c.results.some((r) => !r.now), c.status === "Mixed"][filter] &&
      c.id.toLowerCase().includes(search),
  );
  $("count").textContent = rows.length + " of " + data.cases.length;
  $("list").replaceChildren();
  active = null;
  $("list").scrollTop = 0;
  $("detail").hidden = !rows.length;
  if (!rows.length) {
    $("list").append(textNode("div", "No matching cases.", "pad muted"));
    return;
  }
  for (const c of rows) {
    const button = document.createElement("button");
    button.setAttribute("aria-pressed", "false");
    button.append(
      document.createTextNode(c.id),
      textNode("span", c.status, c.lost ? "loss" : c.gained ? "gain" : "muted"),
    );
    button.onclick = () => inspect(c, button);
    $("list").append(button);
  }
  $("list").firstChild.click();
}
function outcome() {
  const blocked = gate(data, $("strict").checked);
  $("gate").textContent = blocked ? "Blocked" : "Passing";
  $("gate").className = blocked ? "loss" : "gain";
}
function meters() {
  $("bars").replaceChildren();
  const s = data.summary;
  for (const key of ["before", "after"]) {
    const row = textNode("div", "", "meter"),
      bar = document.createElement("i");
    bar.setAttribute("aria-hidden", "true");
    if (s.checks <= 55) {
      for (const c of data.cases)
        for (const r of c.results) {
          const cls =
            key === "before"
              ? r.old
                ? "pass"
                : ""
              : r.now
                ? r.old
                  ? "pass"
                  : "won"
                : r.old
                  ? "lost"
                  : "";
          bar.append(textNode("em", "", cls));
        }
    } else {
      for (const [amount, kind] of [
        [s[key], "pass"],
        [s.checks - s[key], ""],
      ]) {
        if (!amount) continue;
        const segment = textNode("em", "", kind);
        segment.style.flex = amount;
        bar.append(segment);
      }
    }
    row.append(
      textNode("span", key === "before" ? "Baseline" : "Candidate"),
      bar,
      textNode("span", s[key] + " / " + s.checks),
    );
    $("bars").append(row);
  }
}
function load(source, label = "Local data") {
  if (source.length > 4200000) throw Error("Comparison exceeds the browser limit.");
  const result = compare(source);
  data = result;
  raw = source;
  $("dialog").close();
  $("source").textContent = label;
  $("lost").textContent = data.summary.lost;
  $("won").textContent = data.summary.gained;
  $("filter").selectedIndex = 0;
  $("search").value = "";
  outcome();
  meters();
  render();
  notice();
}
$("diff").onchange = () => active?.click();
$("strict").onchange = outcome;
$("filter").onchange = render;
$("search").oninput = render;
$("mode").onchange = () => {
  $("single").hidden = $("mode").selectedIndex === 1;
  $("double").hidden = !$("single").hidden;
  message("");
};
$("edit").onclick = () => {
  $("data").value = raw;
  $("dialog").showModal();
};
$("run").onclick = async () => {
  $("run").disabled = true;
  try {
    if (!$("mode").selectedIndex) load($("data").value, "Edited cases");
    else {
      const [a, b] = await Promise.all(["base", "next"].map((id) => readFile($(id).files[0], 2)));
      if ($("dialog").open) load(joinRuns(a, b), "Two runs");
    }
  } catch (e) {
    message(e.message);
  } finally {
    $("run").disabled = false;
  }
};
$("sample").onclick = () =>
  load(
    joinRuns(
      '{"id":"order-status","output":"{\\"status\\":\\"shipped\\",\\"eta\\":\\"Friday\\"}","rules":[{"json":true},{"hasKey":"status"},{"hasKey":"eta"}]}\n{"id":"language-switch","output":"Thanks, we\'re on it.","rules":[{"contains":"شکریہ"},{"maxChars":45}]}\n{"id":"short-reply","output":"Yes, returns are free.","rules":[{"maxChars":32},{"contains":"14 days"}]}\n{"id":"cancel-order","output":"CANCEL","rules":[{"equals":"CANCEL"}]}\n{"id":"friendly-tone","output":"HELLO!","rules":[{"excludes":"!"}]}\n{"id":"refund-window","output":"Refunds take 3 days.","rules":[{"contains":"3 days"},{"maxChars":40}]}\n{"id":"delivery-region","output":"{\\"delivery\\":{\\"zone\\":\\"EU\\"}}","rules":[{"jsonAt":["/delivery/zone","EU"]}]}\n',
      '{"id":"delivery-region","output":"{\\"delivery\\":{\\"zone\\":\\"US\\"}}"}\n{"id":"refund-window","output":"Allow 3 days."}\n{"id":"friendly-tone","output":"Hello!"}\n{"id":"cancel-order","output":"CANCEL"}\n{"id":"short-reply","output":"Yes, you can return your order within 14 days at no charge."}\n{"id":"language-switch","output":"شکریہ، ہم دیکھ رہے ہیں۔"}\n{"id":"order-status","output":"{\\"status\\":\\"shipped\\"}"}\n',
    ),
    "Demo · Two runs",
  );
$("demo").onclick = () => {
  $("strict").checked = false;
  $("mode").selectedIndex = 0;
  $("mode").onchange();
  $("diff").checked = true;
  load(sample, "Demo · Support");
};
$("save").onclick = () => {
  const type = $("format").selectedIndex;
  if (type === 1) download("comparison.md", markdown(data));
  else if (type === 2)
    download("checks.xml", junit(data, $("strict").checked), "application/xml");
  else download("checks.json", JSON.stringify(report(data), null, 2), "application/json");
};
connectFile(load, 2);
$("dialog").addEventListener("close", () => {
  $("base").value = "";
  $("next").value = "";
});
$("demo").click();
