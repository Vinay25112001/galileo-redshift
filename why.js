"use strict";
/* Two toys for "why". 1: a light clock at true geometry: the same light speed on both
   sides, so the moving one takes 1/sqrt(1-b^2) longer per bounce. 2: a low clock
   flashing once per tick, and the flashes counted higher up. */
(() => {
  const box = document.getElementById("why"), $ = (id) => document.getElementById(id), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const NS = "http://www.w3.org/2000/svg";
  const add = (svg, tag, at) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); svg.append(e); return e; };
  const text = (svg, x, y, s, cls = "") => { const t = add(svg, "text", { x, y, "text-anchor": "middle", class: cls }); t.textContent = s; return t; };

  /* speed */
  const A = $("light-clock"), TOP = 34, BOT = 154, C = 150; // light speed in picture units a second
  text(A, 70, 196, "Standing still"); text(A, 300, 196, "Flying past");
  const mirrors = (x) => [add(A, "path", { d: "", class: "mirror" }), add(A, "path", { d: "", class: "mirror" })].map((m, i) => { m.setAttribute("d", `M${x - 26} ${i ? BOT + 7 : TOP - 7}h52`); return m; });
  mirrors(70); const flyer = add(A, "g", {}); for (const y of [TOP - 7, BOT + 7]) { const m = add(A, "path", { d: `M-26 ${y}h52`, class: "mirror" }); flyer.append(m); }
  const path0 = add(A, "path", { d: `M70 ${TOP}V${BOT}`, class: "trail" }), trail = add(A, "path", { d: "", class: "trail" });
  const dot0 = add(A, "circle", { r: 7, class: "photon", cx: 70 }), dot1 = add(A, "circle", { r: 7, class: "photon" });
  const n0 = text(A, 70, 218, "", "count"), n1 = text(A, 300, 218, "", "count");
  const X0 = 150, X1 = 450; let t = 0, b = 0.6, tA = 0;
  const bounce = (s) => { const f = s % 2; return f < 1 ? f : 2 - f; }, plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  function speed() {
    const H = BOT - TOP, up = C * Math.sqrt(1 - b * b), s0 = tA * C / H, s1 = tA * up / H;
    dot0.setAttribute("cy", TOP + H * bounce(s0));
    // the flying clock crosses the picture, then starts again from the left
    const span = X1 - X0, gone = tA * b * C, lap = b > 0 ? Math.floor(gone / span) : 0, x = b > 0 ? X0 + gone - lap * span : 300;
    flyer.setAttribute("transform", `translate(${x} 0)`); dot1.setAttribute("cx", x); dot1.setAttribute("cy", TOP + H * bounce(s1));
    if (b > 0) { let d = "", start = lap * span / (b * C); const pts = [start]; for (let k = Math.ceil(start * up / H); k / up * H < tA; k++) pts.push(k * H / up); pts.push(tA);
      for (const q of pts) d += `${d ? "L" : "M"}${(X0 + q * b * C - lap * span).toFixed(1)} ${(TOP + H * bounce(q * up / H + 1e-9)).toFixed(1)}`; trail.setAttribute("d", d); }
    else trail.setAttribute("d", `M300 ${TOP}V${BOT}`);
    n0.textContent = plural(Math.floor(s0), "tick"); n1.textContent = plural(Math.floor(s1), "tick");
  }
  $("beta").addEventListener("input", (e) => { b = +e.target.value / 100; tA = still ? 12 : 0; say(); speed(); });

  /* gravity */
  const B = $("tower"), LO = 178, HI = 44; let g = 0.35, tB = 0;
  add(B, "path", { d: "M150 212V30M190 212V30M150 212L190 178M190 212L150 178M150 178L190 144M190 178L150 144M150 144L190 110M190 144L150 110M150 110L190 76M190 110L150 76M150 76L190 42M190 76L150 42", class: "frame" });
  add(B, "path", { d: "M20 214H440", class: "ground" });
  const dial = (y) => { const q = add(B, "g", { transform: `translate(170 ${y})` }); q.append(add(B, "circle", { r: 22, class: "dial" })); const h = add(B, "path", { d: "M0 4V-15", class: "hand" }); q.append(h); return h; };
  const beams = add(B, "g", {}), hHi = dial(HI), hLo = dial(LO), waves = Array.from({ length: 14 }, () => { const r = add(B, "rect", { width: 46, height: 5, x: 210, rx: 2.5 }); beams.append(r); return r; });
  const c1 = add(B, "text", { x: 280, y: HI - 4 }), c1b = add(B, "text", { x: 280, y: HI + 17, class: "count" }), c2 = add(B, "text", { x: 280, y: LO - 4 }), c2b = add(B, "text", { x: 280, y: LO + 17, class: "count" });
  c1.textContent = "Clock up high"; c2.textContent = "Clock down low";
  const RISE = 1.6; // seconds for a flash to climb
  function gravity() {
    const lo = tB * (1 - g), hi = tB; hHi.setAttribute("transform", `rotate(${hi * 90})`); hLo.setAttribute("transform", `rotate(${lo * 90})`);
    waves.forEach((w, i) => { const k = Math.floor(lo) - i, age = (lo - k) / (1 - g), f = age / RISE; const on = k >= 1 && f < 1; w.setAttribute("opacity", on ? 1 : 0); if (on) { w.setAttribute("y", LO + (HI - LO) * f); w.setAttribute("fill", `rgb(${Math.round(120 + 135 * Math.min(1, f * g * 2.2))},${Math.round(215 - 110 * f * g * 2)},${Math.round(255 - 190 * Math.min(1, f * g * 2))})`); } });
    c1b.textContent = plural(Math.floor(hi), "tick"); c2b.textContent = plural(Math.floor(lo), "tick");
  }
  $("grav").addEventListener("input", (e) => { g = +e.target.value / 100; tB = still ? 12 : 0; say(); gravity(); });
  function say() {
    $("beta-say").textContent = b ? `At ${Math.round(b * 100)}% of light speed, the flying clock ticks ${Math.round((1 - Math.sqrt(1 - b * b)) * 100)}% slower.` : "Not moving, so both clocks agree.";
    $("grav-say").textContent = g ? `Here the low clock ticks ${Math.round(g * 100)}% slower.` : "No gravity, so both clocks agree.";
  }
  say(); tA = tB = still ? 12 : 0; speed(); gravity();
  let last = 0;
  if (!still) requestAnimationFrame(function f(now) { requestAnimationFrame(f); const dt = Math.min(0.1, (now - last) / 1000), r = box.getBoundingClientRect(); last = now; if (r.bottom < 0 || r.top > innerHeight || document.hidden) return; tA += dt; tB += dt; speed(); gravity(); });

  /* simple or full detail, remembered on this device */
  const level = (full) => { document.body.classList.toggle("full", full); for (const q of document.querySelectorAll("[data-level]")) q.setAttribute("aria-pressed", String((q.dataset.level === "full") === full)); try { localStorage.setItem("detail", full ? "full" : "simple"); } catch {} };
  for (const q of document.querySelectorAll("[data-level]")) q.onclick = () => level(q.dataset.level === "full");
  let saved; try { saved = localStorage.getItem("detail"); } catch {} level(saved === "full");

  /* quiz */
  let score = 0, done = 0; const qs = [...document.querySelectorAll(".q")];
  for (const q of qs) for (const o of q.querySelectorAll("button")) o.onclick = () => {
    const right = "right" in o.dataset; done++; if (right) score++;
    for (const z of q.querySelectorAll("button")) { z.disabled = true; if ("right" in z.dataset) z.classList.add("yes"); }
    if (!right) o.classList.add("no");
    q.querySelector(".a").textContent = (right ? "Yes. " : "Not quite. ") + q.dataset.why;
    if (done === qs.length) $("score").textContent = `${score} out of ${qs.length}. ${score === qs.length ? "You've got it. Now explain it to someone else." : "Play with the two clocks above again and it'll click."}`;
  };
})();
