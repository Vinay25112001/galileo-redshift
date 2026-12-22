"use strict";
/* The scroll-through 3D scene. One unit is 1,000 km. Earth and the orbits are to
   scale and come from ESA positions; satellites, clock faces and the Sun are not. */
(() => {
  const T = window.THREE, S = window.GALILEO.scene, SUN = window.GALILEO.sun.E18, YEAR = window.GALILEO.year.days;
  const story = document.getElementById("story"), canvas = document.getElementById("scene");
  const steps = [...story.querySelectorAll(".step")], still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas, antialias: true }); }
  catch { story.classList.add("flat"); return; }
  T.ColorManagement.legacyMode = false; // treat colours as sRGB, so they come out as chosen
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

  const SLOW = new T.Color("#ffb13d"), FAST = new T.Color("#45d3e6"), MID = new T.Color("#8b98a8");
  const C18 = "#ff8a4d", WHITE = "#eef3f8";
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(40, 1, 0.1, 2000);
  scene.background = new T.Color("#070b12");
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const place = ([p, q, h]) => V(p, h, -q); // orbit axes -> scene, orbit lying flat
  const clamp = (x) => Math.min(1, Math.max(0, x)), ease = (x) => x * x * (3 - 2 * x), mix = (a, b, f) => a + (b - a) * f;

  /* light, stars, Sun */
  const sunDay = place(S.sun).normalize(), sunNow = sunDay.clone();
  const sunlight = new T.DirectionalLight("#fff6e6", 2.6);
  scene.add(sunlight, new T.AmbientLight("#a9bfdd", 0.75));
  {
    const pts = [], n = 1600;
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) { const z = rnd() * 2 - 1, a = rnd() * 6.2832, r = Math.sqrt(1 - z * z); pts.push(700 * r * Math.cos(a), 700 * z, 700 * r * Math.sin(a)); }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
    scene.add(new T.Points(g, new T.PointsMaterial({ color: "#aebdd0", size: 1.5, sizeAttenuation: false, transparent: true, opacity: 0.7 })));
  }
  const glow = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const x = c.getContext("2d"), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "#fffdf5"); g.addColorStop(0.16, "#fff0c4"); g.addColorStop(0.24, "rgba(255,205,110,.45)"); g.addColorStop(1, "rgba(255,170,60,0)");
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false }));
    s.scale.setScalar(26); return s;
  })();
  scene.add(glow);

  /* Earth, tilted as it really was relative to this orbit */
  const [P, Q, H] = S.axes, col = (i) => place([P[i], Q[i], H[i]]);
  const earth = new T.Group();
  earth.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(col(0), col(2), col(1).negate()));
  const map = new T.TextureLoader().load(window.EARTH_IMAGE, () => { dirty = true; });
  map.encoding = T.sRGBEncoding; map.anisotropy = 8;
  renderer.outputEncoding = T.sRGBEncoding;
  const globe = new T.Mesh(new T.SphereGeometry(6.371, 96, 64), new T.MeshStandardMaterial({ map, roughness: 0.85 }));
  earth.add(globe); scene.add(earth);
  scene.add(new T.Mesh(new T.SphereGeometry(6.75, 64, 48), new T.ShaderMaterial({
    transparent: true, side: T.BackSide, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: "varying vec3 n;void main(){n=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: "varying vec3 n;void main(){float a=pow(clamp(.18-dot(n,vec3(0.,0.,1.)),0.,1.),2.);gl_FragColor=vec4(.35,.62,1.,1.)*a*1.6;}",
  })));

  /* orbit data */
  const N = S.sats.E14.pqh.length - 1;
  const orbit = {};
  for (const s in S.sats) {
    const d = S.sats[s], pts = d.pqh.slice(0, N).map(place), rate = [];
    for (let i = 0; i < N; i++) rate.push((d.ns[(i + 1) % N] - d.ns[(i - 1 + N) % N]) / (2 * S.period_s / N) * 3600);
    orbit[s] = { pts, rate, ns: d.ns.slice(0, N), read: d.read.slice(0, N) };
  }
  const at = (a, f) => { f = ((f % N) + N) % N; const i = Math.floor(f), k = f - i, u = a[i], v = a[(i + 1) % N]; return u.isVector3 ? u.clone().lerp(v, k) : u + (v - u) * k; };
  const rateColor = (r, out = new T.Color()) => r < 0 ? out.copy(MID).lerp(SLOW, clamp(-r / 200)) : out.copy(MID).lerp(FAST, clamp(r / 150));

  /* A closed tube through points, with a colour for each point. */
  function tube(points, colors, radius, sides = 10) {
    const n = points.length, pos = new Float32Array(n * sides * 3), colr = new Float32Array(n * sides * 3), nor = new Float32Array(n * sides * 3), idx = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < sides; j++) { const a = i * sides + j, b = i * sides + (j + 1) % sides, c = ((i + 1) % n) * sides + j, d = ((i + 1) % n) * sides + (j + 1) % sides; idx.push(a, c, b, b, c, d); }
    const g = new T.BufferGeometry();
    g.setIndex(idx);
    g.setAttribute("position", new T.BufferAttribute(pos, 3)); g.setAttribute("normal", new T.BufferAttribute(nor, 3)); g.setAttribute("color", new T.BufferAttribute(colr, 3));
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true }));
    m.frustumCulled = false;
    const u = V(), t = V(), e = V(), up = V(0, 1, 0);
    m.shape = (pts, cols) => {
      for (let i = 0; i < n; i++) {
        t.copy(pts[(i + 1) % n]).sub(pts[(i - 1 + n) % n]).normalize(); u.crossVectors(t, up).normalize(); e.crossVectors(u, t);
        for (let j = 0; j < sides; j++) {
          const a = j / sides * 6.28319, k = (i * sides + j) * 3, cu = Math.cos(a), ce = Math.sin(a);
          pos[k] = pts[i].x + radius * (u.x * cu + e.x * ce); pos[k + 1] = pts[i].y + radius * (u.y * cu + e.y * ce); pos[k + 2] = pts[i].z + radius * (u.z * cu + e.z * ce);
          const c = cols[i]; colr[k] = c.r; colr[k + 1] = c.g; colr[k + 2] = c.b;
        }
      }
      g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
    };
    m.shape(points, colors);
    return m;
  }
  const fade = (o, a) => { o.visible = a > 0.01; o.traverse((m) => { if (m.material) { m.material.opacity = a * (m.userData.alpha ?? 1); m.material.transparent = true; } }); };

  const track = tube(orbit.E14.pts, orbit.E14.rate.map((r) => rateColor(r)), 0.16);
  const planned = (() => { // the usual Galileo orbit, 29,600 km from Earth's centre
    const pts = []; for (let i = 0; i <= 200; i++) pts.push(V(29.6 * Math.cos(i / 200 * 6.28319), 0, 29.6 * Math.sin(i / 200 * 6.28319)));
    const l = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineDashedMaterial({ color: WHITE, dashSize: 1, gapSize: 0.8 }));
    l.computeLineDistances(); return l;
  })();
  scene.add(track, planned);

  /* Einstein's prediction as a wave above and below the orbit; real readings as beads on it */
  const LIFT = 10 / 383, wave = new T.Group(), raised = orbit.E14.pts.map((p, i) => p.clone().setY(p.y + orbit.E14.ns[i] * LIFT));
  {
    const white = orbit.E14.ns.map(() => new T.Color("#ffffff"));
    wave.add(tube(raised, white, 0.11));
    const pos = [], c = [], idx = [];
    raised.forEach((p, i) => {
      const q = orbit.E14.pts[i], k = orbit.E14.ns[i] < 0 ? SLOW : FAST;
      pos.push(q.x, q.y, q.z, p.x, p.y, p.z); c.push(k.r, k.g, k.b, k.r, k.g, k.b);
      const a = i * 2, b = ((i + 1) % N) * 2; idx.push(a, b, a + 1, a + 1, b, b + 1);
    });
    const g = new T.BufferGeometry(); g.setIndex(idx);
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new T.Float32BufferAttribute(c, 3));
    const curtain = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, depthWrite: false }));
    curtain.userData.alpha = 0.2; wave.add(curtain);
    const ball = new T.SphereGeometry(0.62, 18, 12), mat = new T.MeshStandardMaterial({ color: "#5aa2ff", emissive: "#1d58ad", roughness: 0.45 });
    for (let i = 0; i < N; i += 8) { const b = new T.Mesh(ball, mat); b.position.copy(orbit.E14.pts[i]); b.position.y += orbit.E14.read[i] * LIFT; wave.add(b); }
    scene.add(wave);
  }

  /* E18's leftover error over a year: the fitted Sun-locked pattern, hugely exaggerated */
  const err = tube(orbit.E18.pts, orbit.E18.pts.map(() => new T.Color(C18)), 0.2), base = new T.Line(new T.BufferGeometry().setFromPoints([...orbit.E18.pts, orbit.E18.pts[0]]), new T.LineBasicMaterial({ color: "#7f8da0" }));
  scene.add(err, base);
  const lag = SUN.lag_deg * Math.PI / 180, ecc = (() => { // angle round the orbit, measured from the ellipse's centre
    const r = orbit.E18.pts.map((p) => p.length()), a = (Math.max(...r) + Math.min(...r)) / 2, e = Math.max(...r) / a - 1;
    return orbit.E18.pts.map((p) => Math.atan2(-p.z / Math.sqrt(1 - e * e), p.x + a * e));
  })();
  function yearAt(f) { // f in 0..1 -> date text, Sun direction, error shape
    const x = clamp(f) * (YEAR.length - 1), i = Math.min(YEAR.length - 2, Math.floor(x)), k = x - i, [b0, a0] = S.sun_angles[i], [b1, a1] = S.sun_angles[i + 1];
    const b = mix(b0, b1, k), a = a0 + k * Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
    const d = new Date(Date.parse(YEAR[i]) + k * 864e6);
    return { b, a, date: d, dir: place([Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)]) };
  }
  const errPts = orbit.E18.pts.map((p) => p.clone()), errCol = orbit.E18.pts.map(() => new T.Color(C18));
  function shapeError(y) {
    orbit.E18.pts.forEach((p, i) => { const ps = -SUN.sun_ps * Math.cos(y.b) * Math.cos(ecc[i] - y.a - lag); errPts[i].copy(p).multiplyScalar(1 + ps / 150 * 5 / p.length()); });
    err.shape(errPts, errCol);
  }

  /* satellites with a clock face each */
  function satellite(name) {
    const g = new T.Group(), body = new T.Group();
    const cells = document.createElement("canvas"); cells.width = 256; cells.height = 64;
    const x = cells.getContext("2d"); x.fillStyle = "#16306a"; x.fillRect(0, 0, 256, 64); x.strokeStyle = "#7f9bd6"; x.lineWidth = 2;
    for (let i = 0; i <= 12; i++) { x.beginPath(); x.moveTo(i * 21.3, 0); x.lineTo(i * 21.3, 64); x.stroke(); }
    for (let i = 0; i <= 3; i++) { x.beginPath(); x.moveTo(0, i * 21.3); x.lineTo(256, i * 21.3); x.stroke(); }
    const pm = new T.MeshStandardMaterial({ map: new T.CanvasTexture(cells), color: "#9fb2cc", roughness: 1, metalness: 0, emissive: "#1b3570", emissiveIntensity: 0.6 });
    body.add(new T.Mesh(new T.BoxGeometry(1, 1.15, 1), new T.MeshStandardMaterial({ color: "#d9a441", roughness: 0.35, metalness: 0.55, emissive: "#5b3d0b", emissiveIntensity: 0.6 })));
    for (const s of [-1, 1]) { const w = new T.Mesh(new T.BoxGeometry(3, 0.95, 0.06), pm); w.position.x = s * 2.2; body.add(w); }
    const dish = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 0.12, 28), new T.MeshStandardMaterial({ color: "#e8edf3", roughness: 0.6 }));
    dish.rotation.x = Math.PI / 2; dish.position.z = 0.56; body.add(dish);
    g.add(body);
    const face = new T.Group(), ink = new T.MeshBasicMaterial({ color: "#0b1220" });
    const rim = new T.Mesh(new T.CircleGeometry(1.75, 64), new T.MeshBasicMaterial({ color: "#fff" }));
    const dial = new T.Mesh(new T.CircleGeometry(1.5, 64), new T.MeshBasicMaterial({ color: "#f6f9fc" })); dial.position.z = 0.02;
    face.add(rim, dial);
    for (let i = 0; i < 12; i++) { const m = new T.Mesh(new T.PlaneGeometry(i % 3 ? 0.06 : 0.12, i % 3 ? 0.18 : 0.3), ink), a = i / 12 * 6.28319; m.position.set(1.26 * Math.sin(a), 1.26 * Math.cos(a), 0.04); m.rotation.z = -a; face.add(m); }
    const hand = new T.Group(), h = new T.Mesh(new T.PlaneGeometry(0.15, 1.25), ink); h.position.y = 0.5; hand.add(h); hand.position.z = 0.06;
    const hub = new T.Mesh(new T.CircleGeometry(0.16, 24), ink); hub.position.z = 0.07; face.add(hand, hub);
    g.add(face); scene.add(g);
    return { name, g, body, face, rim, hand, angle: 0 };
  }
  const sats = [satellite("E14"), satellite("E18")];

  /* labels drawn as HTML so they stay sharp */
  const labels = {};
  const label = (id, cls) => { const e = document.createElement("div"); e.className = "tag " + (cls || ""); story.querySelector(".stage").append(e); return (labels[id] = { e, on: 0 }); };
  for (const id of ["E14", "E18", "near", "far", "planned", "sun", "ahead", "behind"]) label(id, id === "E14" || id === "E18" ? "sat" : "");
  labels.near.e.innerHTML = "Closest<br>17,000 km up"; labels.far.e.innerHTML = "Farthest<br>26,000 km up";
  labels.planned.e.textContent = "The orbit they were meant to have"; labels.sun.e.textContent = "Sun";
  labels.ahead.e.textContent = "Clock ahead"; labels.behind.e.textContent = "Clock behind";
  const tmp = V();
  function pin(id, p, a, dy = 0) {
    const l = labels[id], w = canvas.clientWidth, h = canvas.clientHeight;
    tmp.copy(p).project(camera);
    const x = (tmp.x + 1) / 2 * w, y = (1 - tmp.y) / 2 * h + dy, half = l.e.offsetWidth / 2 + 8, show = a > 0.02 && tmp.z < 1 && x > -40 && x < w + 40;
    l.e.style.opacity = show ? a : 0;
    l.e.style.transform = `translate(${Math.min(w - half, Math.max(half, x))}px,${y}px) translate(-50%,-50%)`;
  }

  /* camera for each step: direction angles round the orbit, height, distance, target */
  const VIEWS = [
    { a: -62, e: 22, d: 94, t: [-3, 1, 0] },
    { a: -90, e: 50, d: 112, t: [-3, 0, 0] },
    { a: 0, e: 24, d: 26, follow: 1, t: [0, 0, 0] },
    { a: -68, e: 16, d: 98, t: [-4, 0, 0] },
    { a: -90, e: 62, d: 150, wide: 1.35, t: [-1, 0, 0] },
    { a: -50, e: 20, d: 108, t: [-3, 0, 0] },
  ];
  let yaw = 0, yawGoal = 0, time = 0.95 * N, playing = !still, yearF = 0, last = 0, dirty = true;
  const camUp = V(), pos = V(), goal = V(), look = V(), camPos = [V(), V()], camLook = [V(), V()];
  function view(i, narrow, outP, outL, sat) {
    const v = VIEWS[i], r = Math.PI / 180, far = narrow ? (v.follow ? 1.5 : 2) * (v.wide ? 1.1 : 1) : 1;
    if (v.follow) { // ride just outside the satellite, with Earth behind it
      const out = sat.clone().normalize(), side = V(0, 1, 0).cross(out);
      outL.copy(sat).multiplyScalar(0.8).addScaledVector(V(0, 1, 0), narrow ? -1.5 : 0.6);
      outP.copy(sat).addScaledVector(out, 19 * far).addScaledVector(side, -9).addScaledVector(V(0, 1, 0), 7);
      return;
    }
    const a = v.a * r + yaw, e = v.e * r, d = v.d * far;
    outL.set(...v.t); outP.set(Math.cos(e) * Math.cos(a), Math.sin(e), -Math.cos(e) * Math.sin(a)).multiplyScalar(d).add(outL);
  }

  /* which step are we on: 0..5, held steady while its card is on screen */
  function progress() {
    const h = innerHeight, top = -story.getBoundingClientRect().top / h, i = Math.min(steps.length - 1, Math.max(0, Math.floor(top))), f = clamp(top - i);
    return Math.min(steps.length - 1, i + ease(clamp((f - 0.45) / 0.5)));
  }
  const near = (s, i) => clamp(1 - Math.abs(s - i) * 1.6);

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; dirty = true;
  }
  new ResizeObserver(resize).observe(canvas);

  function draw(t) {
    requestAnimationFrame(draw);
    const dt = Math.min(0.1, (t - last) / 1000); last = t;
    const box = story.getBoundingClientRect();
    if (box.bottom < 2 || document.hidden) return;
    const s = progress(), narrow = camera.aspect < 0.9, w = canvas.clientWidth, h = canvas.clientHeight;
    // one orbit in 26 s, slower while riding along
    if (playing) time += dt * N / (26 + 14 * near(s, 2));
    yaw += (yawGoal - yaw) * Math.min(1, dt * 7);

    const inYear = ease(near(s, 4));
    if (playing && s > 3.5) yearF = (yearF + dt / 16) % 1.06;
    const y = yearAt(yearF);
    if (inYear > 0.01) { shapeError(y); document.getElementById("year-date").textContent = y.date.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }); }
    sunNow.copy(sunDay).lerp(y.dir, inYear).normalize();
    sunlight.position.copy(sunNow).multiplyScalar(100);
    const sunDist = mix(260, 45, inYear);
    glow.position.copy(sunNow).multiplyScalar(sunDist); glow.scale.setScalar(mix(44, 19, inYear));

    const f = time, period = S.period_s;
    globe.rotation.y = 7.292115e-5 * (f / N) * period;

    const vis = [1, 1, 1, 1, 0, 1].map((v, i) => v * near(s, i)), trackA = clamp(vis.reduce((a, b) => a + b, 0));
    fade(track, trackA * (1 - 0.55 * near(s, 3)));
    fade(planned, ease(near(s, 1)) * 0.75);
    fade(wave, ease(near(s, 3)));
    fade(err, inYear); fade(base, inYear * 0.8);

    const p14 = at(orbit.E14.pts, f), i = Math.min(4, Math.floor(s)), k = s - i;
    view(i, narrow, camPos[0], camLook[0], p14); view(i + 1, narrow, camPos[1], camLook[1], p14);
    goal.lerpVectors(camPos[0], camPos[1], k); look.lerpVectors(camLook[0], camLook[1], k);
    pos.copy(goal); camera.position.copy(pos); camera.lookAt(look);
    // leave room for the text card: beside it on wide screens, above it on phones
    if (narrow) camera.setViewOffset(w, h, 0, h * 0.17, w, h); else camera.setViewOffset(w, h, -w * 0.2, 0, w, h);
    camera.updateMatrixWorld(true);

    for (const q of sats) {
      const o = orbit[q.name], p = at(o.pts, f), r = at(o.rate, f);
      const raise = ease(near(s, 3)) * at(o.ns, f) * LIFT;
      q.g.position.copy(p); if (q.name === "E14") q.g.position.y += raise;
      const close = ease(near(s, 2)), size = mix(narrow ? 1.5 : 1.15, 0.85, close);
      q.g.scale.setScalar(size);
      q.body.lookAt(0, 0, 0);
      camUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
      q.face.position.copy(camUp).multiplyScalar(3.1); q.face.quaternion.copy(camera.quaternion);
      if (playing) q.angle += dt * 2.2 * (1 + r / 240 * (r < 0 ? 0.85 : 1.1));
      q.hand.rotation.z = -q.angle;
      rateColor(r, q.rim.material.color);
      const showSat = q.name === "E14" ? 1 - inYear : (1 - ease(near(s, 3))) * (1 - 0 * inYear);
      q.g.visible = showSat > 0.05;
      if (q.g.visible) q.g.scale.multiplyScalar(clamp(showSat));
      const plain = inYear > 0.5 || near(s, 3) > 0.5 || (narrow && near(s, 1) > 0.5);
      q.face.visible = inYear < 0.5 && near(s, 3) < 0.5;
      const word = r < -25 ? "running slow" : r > 25 ? "running fast" : "average";
      labels[q.name].e.innerHTML = plain ? `<b>${q.name}</b>` : `<b>${q.name}</b> ${word}`;
      labels[q.name].e.style.setProperty("--c", inYear > 0.5 ? C18 : "#" + rateColor(r).getHexString());
      tmp.copy(q.g.position).addScaledVector(camUp, (q.face.visible ? 5.9 : 2.2) * size);
      const at2 = tmp.clone();
      pin(q.name, at2, showSat > 0.5 ? 1 : 0, -4);
    }
    const a1 = ease(near(s, 1));
    pin("near", V(15.5, 0, 0), a1); pin("far", V(-22.5, 0, 0), a1);
    pin("planned", V(0, 0, 29.6), a1, 24);
    pin("sun", glow.position, inYear, 44);
    const a3 = ease(near(s, 3)), hi = orbit.E14.ns.indexOf(Math.max(...orbit.E14.ns)), lo = orbit.E14.ns.indexOf(Math.min(...orbit.E14.ns));
    pin("ahead", raised[hi], a3, -22); pin("behind", raised[lo], a3, 24);

    const r14 = at(orbit.E14.rate, f), up = Math.round((p14.length() - 6.371) * 10) * 100;
    document.getElementById("ride").textContent = `${up.toLocaleString("en-US")} km up, ${Math.abs(r14) < 5 ? "keeping average time" : `${r14 < 0 ? "losing" : "gaining"} ${Math.abs(r14).toFixed(0)} nanoseconds an hour`}`;
    document.getElementById("ride-mark").style.left = `${clamp((r14 + 225) / 385) * 100}%`;
    renderer.render(scene, camera);
    story.dataset.ready = "1";
  }

  /* drag sideways to look around */
  let drag = null;
  const stage = story.querySelector(".stage");
  story.addEventListener("pointerdown", (e) => { if (!e.target.closest("a,button")) drag = { x: e.clientX, yaw: yawGoal }; });
  addEventListener("pointermove", (e) => { if (drag) yawGoal = drag.yaw - (e.clientX - drag.x) / 220; });
  for (const n of ["pointerup", "pointercancel", "blur"]) addEventListener(n, () => { drag = null; });

  const button = document.getElementById("pause");
  const setPlaying = (p) => { playing = p; button.textContent = p ? "Pause" : "Play"; };
  button.onclick = () => setPlaying(!playing);
  setPlaying(playing);
  story.at = (step, orbitF, yearFrac) => { if (orbitF != null) time = orbitF * N; if (yearFrac != null) yearF = yearFrac; scrollTo({ top: story.offsetTop + step * innerHeight, behavior: "instant" }); }; // used by the page's own tests
  resize();
  requestAnimationFrame(draw);
})();
