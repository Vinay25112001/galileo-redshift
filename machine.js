"use strict";
/* The time machine: a ship hovering near a non-spinning black hole.
   Lengths are in units of the hole's radius (its horizon). A clock hovering at r
   runs at sqrt(1 - 1/r) of the rate of one far away, so G = 1 / sqrt(1 - 1/r)
   years pass at home for each year on board. Light paths are traced through the
   same Schwarzschild geometry, pixel by pixel. */
(() => {
  const box = document.getElementById("machine"), $ = (id) => document.getElementById(id);
  const canvas = $("hole"), slider = $("depth"), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const G_MIN = 1.04, G_MAX = 61362; // the top end is one hour on board to seven years at home
  const HOUR = 1 / 8766, STAYS = { hour: [HOUR, "an hour"], month: [1 / 12, "a month"], year: [1, "a year"] };
  let stay = "year", G = G_MIN, seen = false;
  const radius = (g) => 1 / (1 - 1 / (g * g));
  // finer control where the picture changes most: cubic in log G
  const L = Math.log(G_MAX / G_MIN), fromSlider = (x) => G_MIN * Math.exp(L * x ** 2.2), toSlider = (g) => (Math.log(g / G_MIN) / L) ** (1 / 2.2);

  const n = (x) => x.toLocaleString("en-US", { maximumFractionDigits: 0 });
  function span(y) { // years -> words
    const say = (v, u) => { const t = v < 9.95 ? String(+v.toFixed(1)) : n(v); return `${t} ${u}${t === "1" ? "" : "s"}`; };
    if (y >= 0.9995) return say(y, "year");
    const d = y * 365.25; if (d >= 60) return say(d / 30.4375, "month");
    if (d >= 1.95) return say(d, "day");
    const h = d * 24; return h >= 0.9995 ? say(h, "hour") : say(h * 60, "minute");
  }
  function age() { const a = Math.round(+$("age").value); return a >= 1 && a <= 110 ? a : 25; }
  function trip() {
    const [mine, words] = STAYS[stay], home = mine * G, a = age();
    return { mine, words, home, you: Math.floor(a + mine + 1e-9), twin: Math.floor(a + home + 1e-9), year: Math.floor(new Date().getFullYear() + new Date().getMonth() / 12 + home) };
  }
  function show() {
    const t = trip(), r = radius(G), gap = r - 1;
    $("home-time").textContent = span(t.home);
    $("you-age").textContent = n(t.you); $("twin-age").textContent = n(t.twin);
    $("mine-time").textContent = span(t.mine);
    $("trip-more").textContent = t.twin > 122 ? `You land in the year ${t.year > 9999 ? n(t.year) : t.year}. Your twin is long gone.`
      : t.twin === t.you ? `You land in ${t.year}. No birthday apart yet. Go closer.`
      : `You land in ${t.year}. Your twin is ${t.twin - t.you} ${t.twin - t.you === 1 ? "year" : "years"} older than you.`;
    const where = gap >= 0.1 ? `${+gap.toFixed(1)} times its radius above the edge` : gap >= 1e-4 ? `${+(gap * 100).toPrecision(1)}% of its radius above the edge` : "a hair above the edge";
    $("where").textContent = where;
    $("milestone").textContent = r > 3 ? "You could still switch off the engines and orbit safely here."
      : r > 1.5 ? "Too close for a steady orbit. Engines off, and you'd spiral in."
      : G < 12 ? "You're below the height where light itself can circle the hole."
      : G < 1000 ? `Your calls home arrive slowed down ${n(G)} times. A one-minute message takes ${span(G / 525960)} to play.`
      : "Ordinary starlight now hits you as X-rays. Don't stay long.";
    slider.setAttribute("aria-valuetext", `${where}. ${span(t.mine)} on board is ${span(t.home)} at home.`);
    $("film").setAttribute("aria-pressed", String(G > G_MAX * 0.99 && stay === "hour"));
    dirty = true;
  }
  function setG(g) { G = Math.min(G_MAX, Math.max(G_MIN, g)); slider.value = toSlider(G); show(); }
  function setStay(s) { stay = s; for (const b of box.querySelectorAll("[data-stay]")) b.setAttribute("aria-pressed", String(b.dataset.stay === s)); show(); }
  let dirty = true, glide = null;
  const go = (g) => { if (still) { setG(g); return; } glide = { from: toSlider(G), to: toSlider(g), t: 0 }; };
  const pins = [...box.querySelectorAll(".pin")], explain = (on) => { box.classList.toggle("explained", on); $("explain").setAttribute("aria-pressed", String(on)); };
  const hands = () => { glide = null; seen = true; if (innerWidth > 820) explain(false); };
  $("explain").onclick = () => explain(!box.classList.contains("explained"));
  explain(innerWidth > 820);
  slider.addEventListener("input", () => { hands(); G = fromSlider(+slider.value); show(); });
  $("age").addEventListener("input", show);
  for (const b of box.querySelectorAll("[data-stay]")) b.onclick = () => { seen = true; setStay(b.dataset.stay); };
  $("film").onclick = () => { hands(); setStay("hour"); go(G_MAX); };
  $("copy").onclick = async () => {
    const t = trip(), link = location.protocol.startsWith("http") ? ` ${location.origin}${location.pathname}#machine` : "";
    const text = `I spent ${t.words} beside a black hole. ${span(t.home)} went by on Earth. I'm ${n(t.you)}, my twin ${t.twin > 122 ? "is long gone" : `is ${t.twin}`}.${link}`;
    let ok = true;
    try { await navigator.clipboard.writeText(text); }
    catch { const a = document.createElement("textarea"); a.value = text; document.body.append(a); a.select(); ok = document.execCommand("copy"); a.remove(); }
    $("copy").textContent = ok ? "Copied" : "Couldn't copy";
    setTimeout(() => { $("copy").textContent = "Copy my trip"; }, 1800);
  };

  /* two clocks: yours ticks normally, home's races */
  const mineHand = $("mine-hand"), homeHand = $("home-hand"), blur = $("home-blur");
  let mineA = 0, homeA = 0;
  function tick(dt) {
    mineA = (mineA + dt * 36) % 360; homeA = (homeA + dt * 36 * Math.min(G, 28)) % 360;
    mineHand.setAttribute("transform", `rotate(${mineA})`); homeHand.setAttribute("transform", `rotate(${homeA})`);
    blur.style.opacity = Math.min(1, Math.max(0, (G - 8) / 25)); homeHand.style.opacity = 1 - 0.75 * blur.style.opacity;
  }

  /* 3D */
  const T = window.THREE;
  let gl = null;
  try { gl = new T.WebGLRenderer({ canvas, antialias: true }); } catch { box.classList.add("flat"); }
  let drawScene = () => {};
  if (gl) {
    gl.autoClear = false; gl.outputEncoding = T.sRGBEncoding; gl.setPixelRatio(Math.min(devicePixelRatio, 2));
    const D = 21, uni = { res: { value: new T.Vector2() }, mid: { value: new T.Vector2() }, zoom: { value: 1 }, cam: { value: new T.Vector3() }, view: { value: new T.Matrix3() }, time: { value: 0 } };
    const full = "varying vec2 uvv;void main(){uvv=uv;gl_Position=vec4(position.xy,0.,1.);}";
    const trace = new T.ShaderMaterial({ uniforms: uni, vertexShader: full, depthTest: false, depthWrite: false, fragmentShader: `
      precision highp float;
      varying vec2 uvv; uniform vec2 res, mid; uniform float zoom, time; uniform vec3 cam; uniform mat3 view;
      float h1(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
      float vn(vec2 p,float per){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        float a=mod(i.y,per),b=mod(i.y+1.,per);
        return mix(mix(h1(vec3(i.x,a,1.)),h1(vec3(i.x+1.,a,1.)),f.x),mix(h1(vec3(i.x,b,1.)),h1(vec3(i.x+1.,b,1.)),f.x),f.y);}
      vec3 sky(vec3 d){
        vec3 c=vec3(.0012,.002,.005);
        float band=exp(-pow(dot(d,normalize(vec3(.35,.86,.38)))*3.2,2.));
        c+=vec3(.009,.011,.019)*band;
        for(int k=0;k<2;k++){float s=k==0?34.:70.;vec3 p=d*s,i=floor(p);
          float r=h1(i+float(k)*17.);
          if(r>.90-.05*band){vec3 o=vec3(h1(i+3.1),h1(i+7.7),h1(i+11.3))*.6+.2;
            float q=length(p-i-o);float m=pow(h1(i+21.),5.)*1.6+.18;
            c+=mix(vec3(1.,.82,.62),vec3(.72,.84,1.),h1(i+5.))*m*smoothstep(k==0?.10:.17,.0,q);}}
        return c;}
      // gas on circular orbits: brighter and bluer where it moves towards us
      vec4 disc(vec3 p,float Lz){
        float r=length(p.xz); if(r<3.||r>11.)return vec4(0.);
        float w=sqrt(.5/(r*r*r)),g=sqrt(1.-1.5/r)/max(.05,1.-w*Lz);
        float ang=atan(p.z,p.x)/6.2831853,tw=0.,wt=0.;
        for(int k=0;k<2;k++){float ph=fract(time/36.+float(k)*.5),a=ang+w*(ph-.5)*36.*2.2/6.2831853;
          float m=1.-abs(2.*ph-1.);
          float x=vn(vec2(r*2.6,fract(a)*18.),18.)*.55+vn(vec2(r*7.,fract(a+.37)*36.),36.)*.3+vn(vec2(r*17.,fract(a+.71)*60.),60.)*.15;
          tw+=m*x;wt+=m;}
        float tex=tw/max(wt,.001);
        float heat=pow(3./r,2.1)*pow(max(0.,1.-sqrt(2.9/r)),.35)*3.;
        float edge=smoothstep(3.,3.25,r)*(1.-smoothstep(7.,11.,r));
        float I=heat*pow(g,3.)*(.25+1.9*tex*tex);
        float hot=clamp((g*pow(3./r,.75)-.35)*1.35,0.,1.);
        vec3 c=mix(vec3(1.,.26,.05),mix(vec3(1.,.62,.26),vec3(1.,.93,.84),smoothstep(.45,1.,hot)),smoothstep(0.,.5,hot));
        return vec4(c*I*2.3,edge*clamp(.45+tex*.75,0.,1.));}
      void main(){
        vec2 s=(uvv*res-mid*res)/res.y*2./zoom;
        vec3 d=view*normalize(vec3(s,-1.)),p=cam;
        float r0=length(p),f0=1.-1./r0;vec3 er=p/r0;
        d+=er*dot(d,er)*(sqrt(f0)-1.);               // what a hovering camera sees
        vec3 hv=cross(p,d);float h2=dot(hv,hv),Lz=hv.y/sqrt(f0);
        vec3 col=vec3(0.);float left=1.;bool out_=false;
        for(int i=0;i<190;i++){
          float r=length(p);
          if(r<1.){out_=true;break;}
          if(r>30.&&dot(p,d)>0.)break;
          float dt=(r<3.5?.045*r:clamp(.16*(r-2.5),.1,1.6))/max(.3,length(d));
          if(abs(p.y)<.5&&r<12.)dt=min(dt,.35);
          vec3 a=-1.5*h2*p/pow(r,5.);
          vec3 dm=d+a*dt*.5,q=p+dm*dt;float rq=length(q);
          d=dm-1.5*h2*q/pow(max(rq,.6),5.)*dt*.5;
          if(p.y*q.y<0.){vec4 c=disc(mix(p,q,p.y/(p.y-q.y)),Lz);col+=left*c.a*c.rgb;left*=1.-c.a;if(left<.02)break;}
          p=q;}
        if(!out_)col+=left*sky(normalize(d));
        col=1.-exp(-col*1.25);
        gl_FragColor=vec4(pow(col,vec3(1./2.2)),1.);}` });
    const quad = (m) => { const s = new T.Scene(), q = new T.Mesh(new T.PlaneGeometry(2, 2), m); q.frustumCulled = false; s.add(q); return s; };
    const target = new T.WebGLRenderTarget(4, 4, { depthBuffer: false }), flat = new T.Camera(), tracing = quad(trace);
    const copy = quad(new T.ShaderMaterial({ uniforms: { t: { value: target.texture } }, vertexShader: full, depthTest: false, depthWrite: false, fragmentShader: "varying vec2 uvv;uniform sampler2D t;void main(){gl_FragColor=texture2D(t,uvv);}" }));

    /* the ship, engine towards the hole */
    const over = new T.Scene(), camera = new T.PerspectiveCamera(40, 1, 0.1, 100), ship = new T.Group();
    const key = new T.DirectionalLight("#fff", 2.4), amb = new T.AmbientLight("#fff", 0.7); key.position.set(-3, 4, 5); over.add(key, amb, ship);
    const hull = new T.MeshStandardMaterial({ color: "#eef3f8", roughness: 0.45, metalness: 0.1 }), trim = new T.MeshStandardMaterial({ color: "#2f7de0", roughness: 0.5 });
    const prof = [[0, 1.7], [0.16, 1.5], [0.36, 1.05], [0.46, 0.5], [0.46, -0.6], [0.34, -0.95], [0, -0.95]].map(([x, y]) => new T.Vector2(x, y));
    ship.add(new T.Mesh(new T.LatheGeometry(prof, 32), hull));
    const pane = new T.Mesh(new T.SphereGeometry(0.2, 20, 14), new T.MeshStandardMaterial({ color: "#0d2038", emissive: "#45d3e6", emissiveIntensity: 0.5, roughness: 0.2 })); pane.position.set(0, 0.65, 0.33); ship.add(pane);
    for (let i = 0; i < 3; i++) { const f = new T.Mesh(new T.BoxGeometry(0.07, 0.75, 0.6), trim), a = i / 3 * 6.283 + 0.5; f.position.set(Math.sin(a) * 0.62, -0.65, Math.cos(a) * 0.62); f.rotation.y = a; ship.add(f); }
    const flameMat = new T.MeshBasicMaterial({ color: "#8fdcff", transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false });
    const flame = new T.Mesh(new T.ConeGeometry(0.26, 1, 24, 1, true), flameMat); flame.rotation.x = Math.PI; const jet = new T.Group(); flame.position.y = -0.5; jet.add(flame); jet.position.y = -0.95; ship.add(jet);

    /* where the ship appears: its light bends too, so find the ray that reaches it */
    function reach(b, psi) { // 1/r after turning through psi, for a ray from the camera
      let u = 1 / D, v = Math.sqrt(Math.max(0, 1 / (b * b) - u * u * (1 - u))); const m = 160, k = psi / m, acc = (x) => 1.5 * x * x - x;
      for (let i = 0; i < m; i++) { const w = v + acc(u) * k / 2; u += w * k; if (u >= 1) return 2; v = w + acc(u) * k / 2; }
      return u;
    }
    function appear(r, psi) { let lo = 1e-3, hi = D / Math.sqrt(1 - 1 / D) - 1e-6; for (let i = 0; i < 34; i++) { const b = (lo + hi) / 2; if (reach(b, psi) > 1 / r) lo = b; else hi = b; } return Math.asin(Math.min(1, lo * Math.sqrt(1 - 1 / D) / D)); }

    const V = (x, y, z) => new T.Vector3(x, y, z), tag = $("ship-tag"), shipDir = V(Math.cos(0.72) * 0.94, Math.sin(0.72), Math.cos(0.72) * 0.34).normalize();
    let quality = 0.75, W = 0, H = 0, slowFor = 0, fastFor = 0;
    let yaw = 0, lift = 0.15, yawGoal = 0, liftGoal = 0.15, drag = null;
    const fit = () => { target.setSize(Math.max(2, Math.round(W * quality)), Math.max(2, Math.round(H * quality))); uni.res.value.set(W, H); };
    const size = () => { W = canvas.clientWidth; H = canvas.clientHeight; gl.setSize(W, H, false); camera.aspect = W / H; fit(); dirty = true; };
    new ResizeObserver(size).observe(canvas); size();
    box.addEventListener("pointerdown", (e) => { if (!e.target.closest("a,button,input,label")) drag = { x: e.clientX, y: e.clientY, yaw: yawGoal, lift: liftGoal }; });
    addEventListener("pointermove", (e) => { if (!drag) return; yawGoal = Math.max(-0.9, Math.min(0.9, drag.yaw - (e.clientX - drag.x) / 400)); liftGoal = Math.max(0.04, Math.min(1.1, drag.lift + (e.clientY - drag.y) / 400)); });
    for (const k of ["pointerup", "pointercancel", "blur"]) addEventListener(k, () => { drag = null; });

    drawScene = (dt, moving) => {
      yaw += (yawGoal - yaw) * Math.min(1, dt * 7); lift += (liftGoal - lift) * Math.min(1, dt * 7);
      // drop the picture's resolution if this machine can't keep up, raise it if it can
      if (moving) { if (dt > 0.026) { slowFor += dt; fastFor = 0; } else { fastFor += dt; slowFor = Math.max(0, slowFor - dt); }
        if (slowFor > 0.6 && quality * Math.sqrt(W * H) > 380) { quality *= 0.8; slowFor = 0; fastFor = -20; fit(); } else if (fastFor > 2.5 && quality < 1) { quality = Math.min(1, quality * 1.15); fastFor = 0; fit(); } }
      const phone = W <= 820 || W / H < 0.9, push = Math.min(1, Math.log(G) / 5), zoom = phone ? 1.9 * Math.min(1, W / H / 0.62) : 2.25 + 0.75 * push, mx = phone ? 0.5 : 0.69, my = phone ? 0.52 : 0.5;
      const eye = V(Math.sin(yaw) * Math.cos(lift), Math.sin(lift), Math.cos(yaw) * Math.cos(lift)).multiplyScalar(D);
      camera.position.copy(eye); camera.lookAt(0, 0, 0); camera.fov = 2 * Math.atan(1 / zoom) * 180 / Math.PI;
      camera.setViewOffset(W, H, (0.5 - mx) * W, (my - 0.5) * H, W, H); camera.updateMatrixWorld(true);
      uni.cam.value.copy(eye); uni.view.value.setFromMatrix4(camera.matrixWorld); uni.zoom.value = zoom; uni.mid.value.set(mx, my);
      if (moving) uni.time.value += dt;

      const r = Math.min(8.5, radius(G)), to = eye.clone().normalize(), psi = to.angleTo(shipDir), al = appear(r, psi);
      const perp = shipDir.clone().addScaledVector(to, -shipDir.dot(to)).normalize();
      ship.position.copy(eye).addScaledVector(to, -D * Math.cos(al) * 0.8).addScaledVector(perp, D * Math.sin(al) * 0.8);
      ship.scale.setScalar(phone ? 0.62 : 0.5); ship.quaternion.setFromUnitVectors(V(0, 1, 0), perp); 
      const g = 1 / G, red = new T.Color(1, Math.pow(g, 1.1), Math.pow(g, 1.9)), dim = Math.max(0.05, Math.pow(g, 0.7));
      key.color.copy(red); amb.color.copy(red); key.intensity = 2.4 * dim; amb.intensity = 0.7 * dim; pane.material.emissiveIntensity = 0.5 * dim;
      flameMat.color.set("#8fdcff").multiply(red); flameMat.opacity = 0.85 * dim;
      jet.scale.set(1, 0.6 + 0.9 * (1 - g) + 0.08 * Math.sin(uni.time.value * 31), 1);

      gl.setRenderTarget(target); gl.render(tracing, flat); gl.setRenderTarget(null); gl.render(copy, flat); gl.clearDepth(); gl.render(over, camera);
      const s = ship.position.clone().addScaledVector(perp, phone ? 1.5 : 1.25).project(camera);
      const half = tag.offsetWidth / 2 + 8, x = Math.min(W - half, Math.max(half, (s.x + 1) / 2 * W)), y = Math.max(phone ? 60 : 76, (1 - s.y) / 2 * H);
      tag.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`;
      tag.innerHTML = G > 6 ? "<b>Your ship</b><br>its light fades to red" : "<b>Your ship</b>";
      if (box.classList.contains("explained")) { // point at features: [target x,y, label x,y] in picture units
        const at = phone ? 0 : 1, u = H / 2 * zoom, X = (x) => mx * W + x * u, Y = (y) => (1 - my) * H - y * u; let lines = "";
        [[-0.05, 0.2, -0.16, 0.35], [-0.055, 0.06, -0.3, 0.2], [0.21, 0.0, 0.3, -0.24], [-0.03, -0.155, -0.12, -0.31]].forEach(([a, b, c, d], i) => {
          const px = X(at ? c : a), py = Y(at ? d : b); pins[i].style.transform = `translate(${px}px,${py}px) translate(-50%,-50%)`;
          if (at) lines += `<path d="M${X(a)} ${Y(b)}L${X(c)} ${Y(d)}"/><circle cx="${X(a)}" cy="${Y(b)}" r="4"/>`; });
        $("leads").innerHTML = lines; }
      box.dataset.quality = quality.toFixed(2);
    };
  }

  let last = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (t - last) / 1000), b = box.getBoundingClientRect(); last = t;
    if (b.bottom < 2 || b.top > innerHeight - 2 || document.hidden) return;
    if (!seen && !still && b.top < innerHeight * 0.35) { seen = true; go(3); } // show what the slider does, once
    if (glide) { glide.t = Math.min(1, glide.t + dt / 3.2); const e = glide.t * glide.t * (3 - 2 * glide.t); G = fromSlider(glide.from + (glide.to - glide.from) * e); slider.value = toSlider(G); show(); if (glide.t === 1) glide = null; }
    if (!still) tick(dt);
    if (!still || dirty || !still) drawScene(dt, !still);
  }
  box.fly = (g) => { hands(); setStay("year"); go(g); };
  box.test = (g) => { hands(); setG(g); };
  setG(still ? 3 : G_MIN); setStay("year");
  requestAnimationFrame(frame);
})();
