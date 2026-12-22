"use strict";
/* A guided tour: scrolls through the page, says each line aloud and shows it as a caption. */
(() => {
  const $ = (id) => document.getElementById(id), still = matchMedia("(prefers-reduced-motion: reduce)").matches, synth = window.speechSynthesis;
  const step = (i) => () => $("story").offsetTop + i * innerHeight, at = (id) => () => $(id).getBoundingClientRect().top + scrollY;
  const STOPS = [
    [step(0), "Time runs slower near Earth. Not only clocks: everything, including you."],
    [step(1), "These two satellites were meant to fly in a neat circle. A rocket fault left them in an oval, swooping down and climbing away about twice a day."],
    [step(2), "Watch the clock. Down low, gravity is stronger and the satellite flies faster, so the clock slows. Up high, it speeds up."],
    [step(3), "The white line is what Einstein predicted. The blue beads are real readings. They sit right on the line."],
    [step(4), "One satellite still has a tiny error, and it always points away from the Sun. Nobody has to throw Einstein out for that. Something ordinary is probably nudging it."],
    [at("why"), "So why does this happen? Start with speed. Light always travels at the same speed. In a moving clock it has farther to go, so each tick takes longer."],
    [() => $("toy-gravity").getBoundingClientRect().top + scrollY - Math.max(20, (innerHeight - $("toy-gravity").offsetHeight) / 2), "Now gravity. The low clock sends up a flash with every tick. Up high, the flashes arrive less often than the clock there ticks. So time is slower down low."],
    [at("places"), "On the space station, a year leaves you about nine thousandths of a second younger.", () => $("places").test(1)],
    [at("places"), "On the surface of the Sun, about a minute younger.", () => $("places").test(5)],
    [at("places"), "On a neutron star, about seventy days.", () => $("places").test(7)],
    [at("machine"), "And beside a black hole, you get a time machine. Fly closer, and your twin at home races ahead of you.", () => $("machine").fly(25)],
    [at("machine"), "One year for you, twenty-five years at home. You can go forwards, but never back. Now it's your turn. Move the slider.", () => {}],
  ];
  const bar = $("tour"), cap = $("tour-text"), dots = $("tour-dots"), snd = $("tour-sound");
  STOPS.forEach(() => dots.append(document.createElement("i")));
  let run = 0, sound = !!synth, i = 0, timer = 0, moving = false;
  const voice = () => { const v = synth.getVoices().filter((x) => /^en/i.test(x.lang)); return v.find((x) => x.localService && /natural|aria|jenny|samantha|zira/i.test(x.name)) || v.find((x) => x.localService) || null; };
  if (!synth) snd.hidden = true; else synth.getVoices();
  function stop() { run++; clearTimeout(timer); if (synth) synth.cancel(); bar.hidden = true; document.body.classList.remove("touring"); moving = false; $("play-tour").textContent = "Play the tour"; }
  function glide(to, id, then) {
    const from = scrollY, d = to - from, T = still || Math.abs(d) < 4 ? 0 : Math.min(2600, 900 + Math.abs(d) * 0.7), t0 = performance.now(); moving = true;
    (function f(now) { if (id !== run) return; const x = T ? Math.min(1, (now - t0) / T) : 1, e = Math.max(0, x) ** 2 * (3 - 2 * Math.max(0, x)); scrollTo({ top: from + d * e, behavior: "instant" }); if (x < 1) requestAnimationFrame(f); else { moving = false; then(); } })(t0);
  }
  function speak(line, id, then) {
    const words = line.split(" ").length, quiet = 1200 + words * 330; let over = false;
    const end = () => { if (over || id !== run) return; over = true; clearTimeout(timer); timer = setTimeout(() => { if (id === run) then(); }, 700); };
    if (!sound || !synth) { timer = setTimeout(end, quiet); return; }
    synth.cancel(); const u = new SpeechSynthesisUtterance(line), v = voice(), t0 = performance.now(); if (v) u.voice = v; u.lang = v ? v.lang : "en-US"; u.rate = 0.98;
    // if the voice fails or never reports back, carry on at reading pace
    u.onend = u.onerror = () => { if (id !== run || over) return; clearTimeout(timer); timer = setTimeout(end, Math.max(0, quiet * 0.6 - (performance.now() - t0))); };
    timer = setTimeout(end, 4000 + words * 620); synth.speak(u);
  }
  function show(k) {
    const id = ++run; clearTimeout(timer); if (synth) synth.cancel(); i = k; const [where, line, act] = STOPS[k];
    [...dots.children].forEach((d, n) => d.classList.toggle("on", n <= k)); cap.textContent = line; $("tour-back").disabled = k === 0;
    glide(Math.round(where()), id, () => { if (act) act(); speak(line, id, next); });
  }
  const next = () => { if (i + 1 < STOPS.length) show(i + 1); else stop(); };
  $("play-tour").onclick = () => { if (bar.hidden) { bar.hidden = false; document.body.classList.add("touring"); show(0); } else stop(); };
  $("tour-stop").onclick = stop; $("tour-next").onclick = next; $("tour-back").onclick = () => show(Math.max(0, i - 1));
  const label = () => { snd.textContent = sound ? "Mute" : "Unmute"; }; label();
  snd.onclick = () => { sound = !sound; label(); show(i); };
  // scrolling or touching the page yourself takes over
  for (const e of ["wheel", "touchmove"]) addEventListener(e, () => { if (!bar.hidden) stop(); }, { passive: true });
  addEventListener("keydown", (e) => { if (!bar.hidden && ["Escape", "PageDown", "PageUp", "ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) stop(); });
  addEventListener("pagehide", () => { if (synth) synth.cancel(); });
  window.tourState = () => ({ i, open: !bar.hidden, moving, text: cap.textContent });
})();
