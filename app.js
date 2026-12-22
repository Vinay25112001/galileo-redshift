"use strict";
const G = window.GALILEO, SATS = ["E14", "E18"], VAR = { E14: "var(--e14)", E18: "var(--e18)" };
const $ = (id) => document.getElementById(id);

function el(name, attrs = {}, parent, text) {
  const e = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  if (parent) parent.append(e);
  return e;
}
const minus = (v, d = 0) => (Number(v.toFixed(d)) === 0 ? 0 : v).toFixed(d).replace("-", "\u2212");
const signed = (v, d = 0) => (Number(v.toFixed(d)) > 0 ? "+" : "") + minus(v, d);
const path = (pts) => "M" + pts.map((p) => p[0].toFixed(1) + " " + p[1].toFixed(1)).join("L");
const dateText = (iso, opts) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", ...opts });

function legend(box, items) {
  box.replaceChildren(...items.map(([label, color, kind]) => {
    const s = document.createElement("span");
    const v = el("svg", { width: 18, height: 12, "aria-hidden": "true" });
    if (kind === "dot") el("circle", { cx: 9, cy: 6, r: 5, fill: color }, v);
    else el("line", { x1: 0, x2: 18, y1: 6, y2: 6, stroke: color, "stroke-width": 2.5 }, v);
    s.append(v, label);
    return s;
  }));
}

/* A chart frame that redraws at its real pixel width, so text keeps its size. */
function frame(svg, height, yMax, yStep, yTitle, xTicks) {
  const w = Math.max(300, svg.parentNode.clientWidth), m = { l: 50, r: 16, t: 26, b: 28 };
  svg.replaceChildren();
  svg.setAttribute("viewBox", `0 0 ${w} ${height}`);
  const x = (f) => m.l + f * (w - m.l - m.r), y = (v) => m.t + (1 - (v + yMax) / (2 * yMax)) * (height - m.t - m.b);
  for (let v = -Math.floor(yMax / yStep) * yStep; v <= yMax; v += yStep) {
    el("line", { x1: m.l, x2: w - m.r, y1: y(v), y2: y(v), stroke: v ? "var(--grid)" : "var(--axis)" }, svg);
    el("text", { x: m.l - 9, y: y(v) + 4, "text-anchor": "end" }, svg, minus(v));
  }
  el("text", { x: 0, y: 12 }, svg, yTitle);
  for (const [f, label] of xTicks) el("text", { x: x(f), y: height - 6, "text-anchor": f < 0.03 ? "start" : f > 0.97 ? "end" : "middle" }, svg, label);
  return { w, height, x, y, left: m.l, plotWidth: w - m.l - m.r, top: m.t, bottom: height - m.b };
}

function placeTip(tip, svg, px, lines) {
  tip.replaceChildren(...lines.map((t) => Object.assign(document.createElement("div"), { textContent: t })));
  tip.hidden = false;
  const max = svg.parentNode.clientWidth - tip.offsetWidth;
  const right = px + 14, x = right > max ? px - tip.offsetWidth - 14 : right;
  tip.style.transform = `translate(${Math.min(max, Math.max(0, x))}px, 30px)`;
}

/* ---------- one day of clocks ---------- */
const D = G.day, N = 288;
let view = "swing", clockFrame;

function drawClock() {
  const hours = [0, 6, 12, 18, 24].map((h) => [h / 24, `${String(h).padStart(2, "0")}:00`]);
  const svg = $("clock-chart"), swing = view === "swing";
  const f = clockFrame = frame(svg, 290, swing ? 450 : 300, swing ? 200 : 100, swing ? "Clock shift, nanoseconds" : "What's left, trillionths of a second", hours);
  for (const s of SATS) {
    const S = D.sats[s];
    if (swing) {
      el("path", { d: path(S.ns.map((v, i) => [f.x(i / N), f.y(v)])), fill: "none", stroke: "var(--ink)", "stroke-width": 1.5 }, svg);
      for (let i = 3; i < N; i += f.w < 520 ? 14 : 6) el("circle", { cx: f.x(i / N), cy: f.y(S.ns[i] + S.left_ps[Math.round(i * 2.5)] / 1000), r: 4, fill: VAR[s], stroke: "var(--panel)", "stroke-width": 1 }, svg);
    } else el("path", { d: path(S.left_ps.map((v, i) => [f.x(i / 720), f.y(v)])), fill: "none", stroke: VAR[s], "stroke-width": 1.75 }, svg);
  }
  f.cursor = el("line", { y1: f.top, y2: f.bottom, stroke: "var(--ink)", opacity: 0 }, svg);
  legend($("clock-legend"), [...SATS.map((s) => [`${s} clock`, VAR[s], swing ? "dot" : "line"]), ...(swing ? [["Einstein's prediction", "var(--ink)", "line"]] : [])]);
  $("clock-title").textContent = swing ? "The clocks swing by 766 nanoseconds" : "Take away the prediction and almost nothing is left";
  $("clock-note").textContent = swing
    ? "A nanosecond is a billionth of a second. Each clock's own steady drift is removed. ESA takes out most of this swing before releasing its files, so it has been put back here."
    : "The scale is now about 1,500 times finer. What remains is mostly clock noise and small orbit errors. Is any of it a crack in the theory?";
}

const clockSvg = $("clock-chart"), clockTip = clockSvg.nextElementSibling;
clockSvg.addEventListener("pointermove", (e) => {
  const f = clockFrame, px = e.clientX - clockSvg.getBoundingClientRect().left;
  const i = Math.round(Math.min(1, Math.max(0, (px - f.left) / f.plotWidth)) * N);
  const mins = i * 5, x = f.x(i / N);
  f.cursor.setAttribute("x1", x); f.cursor.setAttribute("x2", x); f.cursor.setAttribute("opacity", 0.55);
  const value = (s) => view === "swing" ? `${signed(D.sats[s].ns[i])} ns` : `${signed(D.sats[s].left_ps[Math.min(719, Math.round(i * 2.5))])} trillionths`;
  placeTip(clockTip, clockSvg, x, [`${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`, ...SATS.map((s) => `${s}  ${value(s)}`)]);
});
clockSvg.addEventListener("pointerleave", () => { clockTip.hidden = true; clockFrame.cursor.setAttribute("opacity", 0); });

function segments(attr, pick) {
  const all = [...document.querySelectorAll(`[data-${attr}]`)];
  for (const b of all) b.onclick = () => { for (const o of all) o.setAttribute("aria-pressed", o === b); pick(b.dataset[attr]); };
}
segments("view", (v) => { view = v; drawClock(); });

/* ---------- how much data ---------- */
const VERDICT = {
  3: ["Both clocks are off by the same amount. Is Einstein wrong?", "That was the first result, and a shared orbit error looked like the obvious explanation. Three days wasn't enough to know."],
  30: ["Now they disagree, so this can't be a flaw in the theory.", "Both satellites move through the same gravity. If Einstein were wrong, both clocks should show it. E14 has drifted back towards zero while E18 has stayed low, so something is off in E18's orbit or clock data."],
  year: ["E18's error follows the Sun.", "Over a year it swings from one side of zero to the other as the Sun's direction changes. A flaw in the theory would stay put instead of turning with the Sun. Take the pattern out and both clocks agree with Einstein."],
};
let span = "3", daysFrame;
const pick = () => {
  const src = span === "year" ? G.year : G.month, n = span === "year" ? src.days.length : +span;
  return { days: src.days.slice(0, n), E14: src.E14.slice(0, n), E18: src.E18.slice(0, n), model: span === "year" ? src.model : null };
};
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

function drawDays() {
  const d = pick(), n = d.days.length, year = span === "year", svg = $("days-chart");
  const pos = (i) => n === 3 ? 0.2 + 0.3 * i : 0.02 + 0.96 * i / (n - 1);
  const fmt = year ? { month: "short", year: "numeric" } : { day: "numeric", month: "short" };
  const narrow = svg.parentNode.clientWidth < 520;
  const every = n === 3 ? 1 : narrow ? 14 : 7;
  const first = Date.parse(d.days[0]), length = Date.parse(d.days[n - 1]) - first;
  const ticks = year
    ? ["2022-04-01", "2022-07-01", "2022-10-01", "2023-01-01"].map((t) => [0.02 + 0.96 * (Date.parse(t) - first) / length, dateText(t, fmt)])
    : d.days.map((t, i) => [pos(i), dateText(t, fmt)]).filter((_, i) => i % every === 0);
  const f = daysFrame = frame(svg, 320, 250, 100, "Leftover, trillionths of a second", ticks);
  f.pos = pos;
  if (d.model) for (const s of SATS) el("path", { d: path(d.model[s].map((v, i) => [f.x(pos(i)), f.y(v)])), fill: "none", stroke: VAR[s], "stroke-width": 2 }, svg);
  else for (const s of SATS) el("line", { x1: f.x(0), x2: f.x(1), y1: f.y(mean(d[s])), y2: f.y(mean(d[s])), stroke: VAR[s], "stroke-width": 2, "stroke-dasharray": s === "E18" ? "7 5" : "none" }, svg);
  f.cursor = el("line", { y1: f.top, y2: f.bottom, stroke: "var(--ink)", opacity: 0 }, svg);
  for (const s of SATS) d[s].forEach((v, i) => el("circle", { cx: f.x(pos(i)) + (n === 3 ? (s === "E14" ? -9 : 9) : 0), cy: f.y(v), r: n === 3 ? 7 : 5, fill: VAR[s], stroke: "var(--page)", "stroke-width": 1.5 }, svg));
  legend($("days-legend"), [...SATS.map((s) => [`${s}, each day`, VAR[s], "dot"]), ...SATS.map((s) => [year ? `${s}, pattern locked to the Sun` : `${s} average: ${minus(mean(d[s]))}`, VAR[s], "line"])]);
  $("verdict").textContent = VERDICT[span][0];
  $("verdict-more").textContent = VERDICT[span][1];
  const rows = d.days.map((t, i) => `<tr><td>${dateText(t, { day: "numeric", month: "short", year: "numeric" })}</td>${SATS.map((s) => `<td>${minus(d[s][i])}</td>`).join("")}</tr>`);
  $("days-table").innerHTML = `<thead><tr><th>Day</th><th>E14</th><th>E18</th></tr></thead><tbody>${rows.join("")}</tbody>`;
}
segments("span", (v) => { span = v; $("days-chart").nextElementSibling.hidden = true; drawDays(); });
const daysSvg = $("days-chart"), daysTip = daysSvg.nextElementSibling;
daysSvg.addEventListener("pointermove", (e) => {
  const f = daysFrame, d = pick(), px = e.clientX - daysSvg.getBoundingClientRect().left;
  let i = 0;
  d.days.forEach((_, k) => { if (Math.abs(f.x(f.pos(k)) - px) < Math.abs(f.x(f.pos(i)) - px)) i = k; });
  const x = f.x(f.pos(i));
  f.cursor.setAttribute("x1", x); f.cursor.setAttribute("x2", x); f.cursor.setAttribute("opacity", 0.55);
  placeTip(daysTip, daysSvg, x, [dateText(d.days[i], { day: "numeric", month: "short", year: "numeric" }), ...SATS.map((s) => `${s}  ${signed(d[s][i])} trillionths`)]);
});
daysSvg.addEventListener("pointerleave", () => { daysTip.hidden = true; daysFrame.cursor.setAttribute("opacity", 0); });

/* ---------- result ---------- */
function drawForest() {
  const S = G.sun, svg = $("forest"), w = Math.max(300, svg.parentNode.clientWidth), narrow = w < 640;
  const rows = [
    ["This study, E14", S.E14.alpha_gravity * 1e5, S.E14.alpha_gravity_error * 1e5, VAR.E14],
    ["This study, E18", S.E18.alpha_gravity * 1e5, S.E18.alpha_gravity_error * 1e5, VAR.E18],
    ["Delva et al., 2018", 0.19, 2.48, "var(--ink)"],
    ["Herrmann et al., 2018", 4.5, 3.1, "var(--ink)"],
  ];
  const gap = narrow ? 62 : 46, h = rows.length * gap + 52, l = narrow ? 12 : 190, r = narrow ? 12 : 110;
  const x = (v) => l + (v + 9) / 18 * (w - l - r);
  svg.replaceChildren();
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  for (const v of [-8, -4, 0, 4, 8]) {
    el("line", { x1: x(v), x2: x(v), y1: 6, y2: h - 46, stroke: v ? "var(--grid)" : "var(--axis)", "stroke-width": v ? 1 : 2 }, svg);
    el("text", { x: x(v), y: h - 28, "text-anchor": "middle" }, svg, v ? signed(v) : "0");
  }
  el("text", { x: x(0), y: h - 6, "text-anchor": "middle" }, svg, "Difference from Einstein, parts in 100,000");
  rows.forEach(([name, v, e, color], i) => {
    const y = (narrow ? 42 : 30) + i * gap, value = `${minus(v, 1)} ± ${e.toFixed(1)}`;
    el("line", { x1: x(v - e), x2: x(v + e), y1: y, y2: y, stroke: color, "stroke-width": 3, "stroke-linecap": "round" }, svg);
    el("circle", { cx: x(v), cy: y, r: 6.5, fill: color, stroke: "var(--page)", "stroke-width": 2 }, svg);
    el("text", { x: 0, y: narrow ? y - 17 : y + 5, class: "strong" }, svg, name);
    el("text", { x: w, y: narrow ? y - 17 : y + 5, "text-anchor": "end" }, svg, value);
  });
}

function drawAll() { drawClock(); drawDays(); drawForest(); }
drawAll();
let width = innerWidth;
addEventListener("resize", () => { if (innerWidth !== width) { width = innerWidth; drawAll(); } });

/* the opening question. Standing 1.7 m tall for 80 years: g h / c^2 x 80 years = 468 ns */
for (const b of document.querySelectorAll("[data-pick]")) b.onclick = () => {
  const right = b.dataset.pick === "head";
  for (const o of document.querySelectorAll("[data-pick]")) o.setAttribute("aria-pressed", String(o === b));
  document.getElementById("ask").textContent = `${right ? "Yes, your head." : "It's your head."} It's farther from Earth. Stand up for 80 years and it ends up about 470 nanoseconds older than your feet.`;
};
