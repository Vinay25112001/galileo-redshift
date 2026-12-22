"use strict";
/* A tour of real places, each compared with a clock on the ground on Earth.
   dt = seconds gained (+) or lost (-) per year. Sources are listed in the page.
   well = log10 of the body's own gravitational slowing at its surface. */
(() => {
  const box = document.getElementById("places"), $ = (id) => document.getElementById(id), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const E = { ball: "earth", size: 1, well: -9.16 };
  const PLACES = [
    { name: "Mount Everest", ...E, up: 0, dt: 30e-6, why: "You're 8.8 km farther from the centre of Earth, so gravity holds time back a little less. Climbers come home very slightly older." },
    { name: "Space Station", ...E, up: 0.55, dt: -8.9e-3, why: "Gravity is a bit weaker up there, which speeds time up. But the station flies at 7.7 km a second, and speed slows time more. Speed wins." },
    { name: "Galileo satellites", ...E, up: 2.6, dt: 14.9e-3, why: "At 23,200 km up, gravity wins over speed. This is the effect your phone's navigation has to allow for, and the one this project measures." },
    { name: "The Moon", ball: "#b9bcc2", size: 0.55, well: -10.5, up: 0, dt: 20.5e-3, why: "The Moon's gravity is weak, so clocks there gain 56 millionths of a second a day. Space agencies are working on a separate Moon time because of it." },
    { name: "Mars", ball: "#c8643c", size: 0.72, well: -9.85, up: 0, dt: 174e-3, why: "Mars has weaker gravity than Earth and sits farther from the Sun's. That's an average: the gap grows and shrinks as Mars goes round its stretched orbit." },
    { name: "The Sun's surface", ball: "#ff9a1f", glow: 1, size: 1.75, well: -5.67, up: 0, dt: -66, why: "The Sun outweighs Earth 333,000 times. If you could stand there, you'd fall about a minute behind each year." },
    { name: "A white dwarf", ball: "#dfeaff", glow: 1, size: 1, well: -3.57, up: 0, dt: -8490, why: "Sirius B packs the mass of the Sun into a ball the size of Earth. Hubble measured this slowing in its light." },
    { name: "A neutron star", ball: "#8fd0ff", glow: 1, size: 0.36, well: -0.72, up: 0, dt: -69.5 * 86400, why: "More than the Sun's mass, squeezed into a ball about as wide as a city. For every year at home, you'd live about ten months." },
  ];
  const say = (s) => { const a = Math.abs(s), f = (v, u) => `${v >= 10 ? Math.round(v) : +v.toFixed(1)} ${u}`;
    return a < 1e-3 ? f(a * 1e6, "microseconds") : a < 1 ? f(a * 1e3, "milliseconds") : a < 3600 ? f(a, "seconds") : a < 86400 ? f(a / 3600, "hours") : f(a / 86400, "days"); };
  let now = 0, touched = still, wait = 0;
  const list = $("place-list");
  PLACES.forEach((p, i) => { const b = document.createElement("button"); b.textContent = p.name; b.onclick = () => { touched = true; pick(i); }; list.append(b); });
  function pick(i) {
    now = i; wait = 0; const p = PLACES[i];
    [...list.children].forEach((b, k) => b.setAttribute("aria-pressed", String(k === i)));
    list.scrollTo({ left: list.children[i].offsetLeft - list.offsetLeft - 40, behavior: still ? "auto" : "smooth" });
    $("place-dt").textContent = say(p.dt); $("place-dt").style.color = p.dt < 0 ? "#ffb13d" : "#45d3e6";
    $("place-way").textContent = p.dt < 0 ? "younger, after each year at home" : "older, after each year at home";
    $("place-why").textContent = p.why; $("place-next").hidden = i !== PLACES.length - 1;
  }

  /* live: how far a Galileo clock has pulled ahead since the page opened (0.472 ns each second) */
  const t0 = performance.now(), RATE = 0.4722;
  function live() { const ns = (performance.now() - t0) / 1000 * RATE; $("live-ns").textContent = ns.toFixed(1); $("live-m").textContent = (ns * 0.299792).toFixed(1); }
  live(); setInterval(live, still ? 2000 : 100);

  const T = window.THREE, canvas = $("well"); let gl = null, draw = () => {};
  try { gl = new T.WebGLRenderer({ canvas, antialias: true }); } catch { box.classList.add("flat"); }
  if (gl) {
    gl.outputEncoding = T.sRGBEncoding; gl.setPixelRatio(Math.min(devicePixelRatio, 2));
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(36, 1, 0.1, 200); scene.background = new T.Color("#070b12");
    const lamp = new T.DirectionalLight("#fff", 2.3); lamp.position.set(-5, 6, 6); scene.add(lamp, new T.AmbientLight("#a9bfdd", 0.8));
    const depth = (w) => 0.35 + (w + 10.6) / 9.9 * 5.2, sag = (x, d, s) => -d / Math.sqrt(1 + (x / (0.9 + s * 0.5)) ** 2);
    // the sheet: rings and spokes, coloured by how far down they are
    const RINGS = 26, SPOKES = 40, SEG = 80, OUT = 9.5, geo = new T.BufferGeometry(), spots = [], idx = [];
    const ringR = (i) => OUT * (i / RINGS) ** 1.35;
    for (let i = 1; i <= RINGS; i++) { const b = spots.length; for (let j = 0; j < SEG; j++) { spots.push([ringR(i), j / SEG * 6.28319]); idx.push(b + j, b + (j + 1) % SEG); } }
    for (let k = 0; k < SPOKES; k++) { const b = spots.length; for (let i = 0; i <= RINGS; i++) { spots.push([Math.max(0.05, ringR(i)), k / SPOKES * 6.28319]); if (i) idx.push(b + i - 1, b + i); } }
    const pos = new Float32Array(spots.length * 3), col = new Float32Array(spots.length * 3);
    geo.setIndex(idx); geo.setAttribute("position", new T.BufferAttribute(pos, 3)); geo.setAttribute("color", new T.BufferAttribute(col, 3));
    const sheet = new T.LineSegments(geo, new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85 })); sheet.frustumCulled = false; scene.add(sheet);
    const HI = new T.Color("#3f7fae"), LO = new T.Color("#ffb13d"), c = new T.Color();
    function shape(d, s) { spots.forEach(([r, a], i) => { const y = sag(r, d, s), k = i * 3, f = 1 - (r / OUT) ** 2; pos[k] = r * Math.cos(a); pos[k + 1] = y; pos[k + 2] = r * Math.sin(a); c.copy(HI).lerp(LO, Math.min(1, -y / 4)).multiplyScalar(f); col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b; }); geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true; }
    const map = new T.TextureLoader().load(window.EARTH_IMAGE); map.encoding = T.sRGBEncoding;
    const sphere = new T.SphereGeometry(1, 64, 48), earth = new T.Mesh(sphere, new T.MeshStandardMaterial({ map, roughness: 0.85 })), plain = new T.Mesh(sphere, new T.MeshStandardMaterial({ roughness: 0.9 }));
    const halo = (() => { const e = document.createElement("canvas"); e.width = e.height = 128; const x = e.getContext("2d"), g = x.createRadialGradient(64, 64, 20, 64, 64, 64); g.addColorStop(0, "rgba(255,255,255,.75)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(e), transparent: true, depthWrite: false, blending: T.AdditiveBlending })); })();
    const ball = new T.Group(); ball.add(earth, plain, halo); scene.add(ball);
    const you = new T.Mesh(new T.SphereGeometry(0.13, 20, 14), new T.MeshBasicMaterial({ color: "#fff" })), stem = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(0, 1, 0)]), new T.LineBasicMaterial({ color: "#fff", transparent: true, opacity: 0.6 }));
    scene.add(you, stem);
    let d = depth(E.well), s = 1, up = 0, shown = -1, spin = 0, pop = 1;
    const size = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (w && h) { gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); } };
    new ResizeObserver(size).observe(canvas); size();
    let yaw = 0, yawGoal = 0, drag = null;
    canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, yaw: yawGoal }; });
    addEventListener("pointermove", (e) => { if (drag) yawGoal = drag.yaw - (e.clientX - drag.x) / 200; });
    for (const n of ["pointerup", "pointercancel", "blur"]) addEventListener(n, () => { drag = null; });
    const tag = $("you-tag"), v = new T.Vector3();
    draw = (dt) => {
      const p = PLACES[now], k = still ? 1 : 1 - Math.exp(-dt * 3.2);
      // shrink the old ball away, swap it at the bottom, grow the new one
      const same = shown >= 0 && PLACES[shown].ball === p.ball; if (same || shown < 0) shown = now;
      pop = still ? 1 : Math.max(0, Math.min(1, pop + (shown === now ? dt * 3 : -dt * 5))); if (pop === 0 || still) shown = now;
      const q = PLACES[shown], isEarth = q.ball === "earth";
      d += (depth(p.well) - d) * k; s += (p.size - s) * k; up += (p.up - up) * k; shape(d, s);
      earth.visible = isEarth; plain.visible = !isEarth; halo.visible = !!q.glow;
      if (!isEarth) { plain.material.color.set(q.ball); plain.material.emissive.set(q.glow ? q.ball : "#000"); plain.material.emissiveIntensity = 0.55; halo.material.color.set(q.ball); halo.scale.setScalar(4.2); }
      const y = sag(0, d, s) + s * 0.75; ball.position.y = y; ball.scale.setScalar(Math.max(0.001, s * pop * (2 - pop)));
      if (!still) spin += dt * 0.35; earth.rotation.y = plain.rotation.y = spin;
      yaw += (yawGoal - yaw) * Math.min(1, dt * 7);
      const orbit = up > 0.05 ? spin * 2.2 : 0, lift = s + 0.13 + up;
      you.position.set(Math.sin(orbit) * up * 0.9, y + s * 1 + 0.13 + up * 0.25, Math.cos(orbit) * up * 0.9 + (up > 0.05 ? Math.min(up, 0.5) : 0));
      if (up > 0.05) { you.position.sub(ball.position).normalize().multiplyScalar(lift).add(ball.position); }
      stem.visible = up > 0.05; stem.geometry.setFromPoints([ball.position, you.position]);
      const wide = cam.aspect > 1 ? 1 : 1.2, a = yaw + (still ? 0 : Math.sin(spin * 0.4) * 0.25), aim = y * 0.62;
      cam.position.set(Math.sin(a) * 14.5 * wide, 7.4 * wide + aim * 0.3, Math.cos(a) * 14.5 * wide); cam.lookAt(0, aim + 0.3, 0); cam.updateMatrixWorld();
      gl.render(scene, cam);
      v.copy(you.position).project(cam); tag.style.transform = `translate(${(v.x + 1) / 2 * canvas.clientWidth}px,${(1 - v.y) / 2 * canvas.clientHeight - 14}px) translate(-50%,-100%)`;
    };
  }
  let last = 0;
  requestAnimationFrame(function frame(t) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (t - last) / 1000), b = box.getBoundingClientRect(); last = t;
    if (b.bottom < 2 || b.top > innerHeight - 2 || document.hidden) return;
    if (!touched && b.top < innerHeight * 0.4) { wait += dt; if (wait > 6.5) { if (now === PLACES.length - 1) touched = true; else pick(now + 1); } } // plays through once, until someone clicks
    draw(dt);
  });
  box.test = (i) => { touched = true; pick(i); };
  pick(0);
})();
