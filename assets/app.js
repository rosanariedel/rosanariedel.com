/* Rosana Riedel — a nuvem viva
 *
 * content/tags.json  → as palavras (áreas, sub-tags, cores, posições preferidas)
 * content/index.json → os projetos, cada um com estrelas por tag (1 a 5)
 *
 * O tamanho de cada palavra = soma das estrelas que ela recebeu nos projetos.
 * As palavras moram em pontos de uma rede neural em 3D, que respira, reage ao cursor
 * e dispara impulsos pelas conexões.
 */
(async function () {
  "use strict";

  // ?edit = modo de edição: tudo parado, palavras arrastáveis, botão de salvar posições
  // só no seu computador (o site no ar nunca entra em modo de edição)
  const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const EDIT = LOCAL && new URLSearchParams(location.search).has("edit");
  let band = null; // linha "elástico" enquanto você puxa uma conexão no modo edição
  const reduceMotion = EDIT || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const touchOnly = matchMedia("(hover: none)").matches;
  const cloud = document.getElementById("cloud");
  const canvas = document.getElementById("field");
  const ctx = canvas.getContext("2d");
  const hint = document.getElementById("hint");
  const stage = document.getElementById("stage");

  /* ---- idioma: PT / EN ---- */
  const UI = {
    pt: { hint: "passe o mouse · clique numa palavra", hintTouch: "toque numa palavra · toque de novo para abrir",
          soon: (n) => `Trabalhos de <b>${n}</b> chegando em breve ✦`, example: "em breve", here: "em breve",
          phText: "Este trabalho chega em breve por aqui.", open: "clique no do meio para abrir ✦", openTouch: "toque no do meio para abrir ✦", works: "trabalho(s)", close: "Fechar", mkoPlay: "clique no do meio para assistir ▶", mkoPlayTouch: "toque no do meio para assistir ▶", seeWork: "ver o trabalho completo →", zoom: "ver a imagem maior", sound: "ligar ou desligar o som",
          prev: "Anterior", next: "Próxima", play: "Tocar vídeo", image: "imagem", sound: "Ligar ou desligar o som" },
    en: { hint: "hover around · click a word", hintTouch: "tap a word · tap again to open",
          soon: (n) => `<b>${n}</b> work coming soon ✦`, example: "coming soon", here: "coming soon",
          phText: "This work is coming soon.", open: "click the center one to open ✦", openTouch: "tap the center one to open ✦", works: "project(s)", close: "Close", mkoPlay: "click the center one to watch ▶", mkoPlayTouch: "tap the center one to watch ▶", seeWork: "see the full project →", zoom: "see the image larger", sound: "turn the sound on or off",
          prev: "Previous", next: "Next", play: "Play video", image: "image", sound: "Sound on or off" },
  };
  let lang = (() => {
    try { const s = localStorage.getItem("site-lang"); if (s === "pt" || s === "en") return s; } catch (e) { /* sem storage */ }
    return "en"; // inglês é o idioma principal
  })();
  const u = (k) => UI[lang][k];
  const L = (n) => (lang === "pt" && n.label_pt) || n.label;
  const L1 = (n) => L(n).replace("\n", " ");
  const pT = (p, k) => (lang === "en" && p[k + "_en"]) || p[k] || "";
  function setUIText() {
    document.documentElement.lang = lang === "pt" ? "pt-BR" : "en";
    hint.textContent = touchOnly ? u("hintTouch") : u("hint");
    document.querySelectorAll(".lang button").forEach((b) => b.classList.toggle("on", b.dataset.l === lang));
  }
  setUIText();

  const noCache = { cache: "no-cache" };
  const [tree, index, about] = await Promise.all([
    fetch("content/tags.json", noCache).then((r) => r.json()),
    fetch("content/index.json", noCache).then((r) => r.json()),
    fetch("content/about.json", noCache).then((r) => r.json()).catch(() => null),
  ]);
  const projects = index.projects;

  /* ================= palavras ================= */
  const nodes = [];
  const byId = {};
  const add = (n, kind) => {
    const node = { ...n, kind, parents: (n.parents || []).slice(), children: [] };
    nodes.push(node);
    byId[node.id] = node;
  };
  tree.areas.forEach((a) => add(a, "area"));
  (tree.special || []).forEach((s) => add(s, "special"));
  tree.tags.forEach((t) => add(t, "sub"));
  const areas = nodes.filter((n) => n.kind === "area");
  nodes.forEach((n) => (n.parents = n.parents.filter((p) => byId[p] && byId[p].kind === "area")));
  nodes.forEach((n) => n.parents.forEach((p) => byId[p].children.push(n.id)));

  const colorsOf = (n) =>
    n.kind === "area" ? [n.color] : n.kind === "special" ? areas.map((a) => a.color) : n.parents.length ? n.parents.map((p) => byId[p].color) : ["#8a8a90"];
  const gradOf = (cs) => `linear-gradient(90deg, ${cs.length > 1 ? cs.join(", ") : cs[0] + ", " + cs[0]})`;

  /* ---- relevância: estrelas ---- */
  const MKO = "mko";
  function relevance(n, p) {
    const t = p.tags;
    if (n.id === MKO && !t[MKO] && p.videos.some((v) => v.mko)) return 2; // vídeo marcado como making of entra sozinho
    if (n.kind === "sub") return t[n.id] || 0;
    if (n.kind === "area") return t[n.id] || 0; // só aparece na área se o trabalho tiver estrela nela
    return 0;
  }
  const hasMedia = (p) => p.images.length + p.videos.length > 0;
  const soonP = (p) => p.placeholder || !hasMedia(p);
  const real = projects.filter((p) => !p.placeholder && hasMedia(p));
  for (const n of nodes) {
    if (n.kind === "special") {
      const byYear = (a, b) => (b.year || 0) - (a.year || 0);
      n.projects =
        n.auto === "awards" ? real.filter((p) => p.award).sort((a, b) => (b.hearts || 0) - (a.hearts || 0) || byYear(a, b))
        : n.auto === "hearts" ? real.filter((p) => p.hearts > 0).sort((a, b) => b.hearts - a.hearts || byYear(a, b)).slice(0, n.count || 5)
        : real.slice().sort((a, b) => byYear(a, b) || (b.hearts || 0) - (a.hearts || 0)).slice(0, n.count || 4);
      n.score = 0;
      continue;
    }
    const scored = projects.map((p) => [p, relevance(n, p)]).filter(([, r]) => r > 0);
    // ❤ primeiro (os mais importantes ficam no meio do carrossel), depois estrelas, depois o mais novo
    scored.sort((a, b) => (a[0].placeholder - b[0].placeholder) || (b[0].hearts || 0) - (a[0].hearts || 0) || b[1] - a[1] || (b[0].year || 0) - (a[0].year || 0));
    n.projects = scored.map(([p]) => p);
    n.score = scored.reduce((s, [, r]) => s + r, 0);
  }
  for (const n of nodes) {
    if (n.kind !== "special") continue;
    n.rel = new Set();
    for (const p of n.projects)
      for (const t of Object.keys(p.tags)) {
        if (!byId[t]) continue;
        n.rel.add(t);
        byId[t].parents.forEach((a) => n.rel.add(a));
      }
  }
  const maxArea = Math.max(1, ...areas.map((n) => n.score));
  const maxSub = Math.max(1, ...nodes.filter((n) => n.kind === "sub").map((n) => n.score));
  for (const n of nodes) {
    n.w = n.kind === "special" ? 0.6 : Math.sqrt(n.score / (n.kind === "area" ? maxArea : maxSub));
    n.seed = n.kind === "sub" && n.score === 0;
    n.grad = gradOf(colorsOf(n));
    n.f1 = 0.7 + Math.random() * 0.6;
    n.f2 = 0.7 + Math.random() * 0.6;
    n.p1 = Math.random() * 6.28;
    n.p2 = Math.random() * 6.28;
    n.base = n.kind === "area" ? 420 : n.kind === "special" ? 700 : 320;
    n.wg = n.base;
    n.sc = 1;
    n.born = 0;
  }

  nodes.forEach((n) => {
    const el = document.createElement("button");
    el.className = `word ${n.kind}${n.seed ? " seed" : ""}${n.kind === "special" ? " sp-" + n.id : ""}`;
    el.textContent = L(n);
    el.style.setProperty("--c", colorsOf(n)[0]);
    el.style.setProperty("--g", n.grad);
    el.setAttribute("aria-label", `${L1(n)} — ${n.projects.length} ${u("works")}`);
    el.dataset.id = n.id;
    el.style.opacity = "0";
    cloud.appendChild(el);
    n.el = el;
  });

  /* ---- conexões palavra ↔ área ---- */
  const links = [];
  function buildLinks() {
    links.length = 0;
    for (const n of nodes) {
      if (n.kind !== "sub" || !n.parents.length) continue;
      const ps = n.parents.map((p) => byId[p]);
      if (ps.length === 1) links.push({ a: ps[0], s: n, b: null });
      else for (let i = 0; i < ps.length - 1; i++) links.push({ a: ps[i], s: n, b: ps[i + 1] });
    }
    // 'related' = fios extras entre tags (ou entre áreas) que você puxa no modo edição
    for (const n of nodes) {
      n.related = (n.related || []).filter((r) => byId[r] && byId[r].kind !== "special" && r !== n.id);
      for (const r of n.related) links.push({ a: byId[r], s: n, b: null });
    }
    for (const l of links) {
      l.bend1 = (Math.random() - 0.5) * 1.2;
      l.bend2 = (Math.random() - 0.5) * 1.2;
      l.ph = Math.random() * 6.28;
      l.on = 0; // 0..1 suavizado
    }
  }
  buildLinks();
  // NEW se liga a todas as áreas por fios finíssimos
  const newNode = nodes.find((n) => n.kind === "special");

  /* ================= espaço 3D ================= */
  let W, H, S, vertical, dpr, D, F, cx, cy, lay;
  let neurons = [], mesh = [];

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (x) => x * x * (3 - 2 * x);
  const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

  function layout() {
    W = innerWidth;
    H = innerHeight;
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    vertical = W / H < 0.85;
    S = vertical ? Math.min(W / 1100, H / 1600) * 1.25 : Math.min(W / 1600, H / 900);
    cx = W / 2;
    cy = H / 2;
    D = Math.min(W, H) * 0.55; // profundidade
    F = Math.max(W, H) * 1.5; // perspectiva

    const padX = W * (vertical ? 0.06 : 0.04);
    const padTop = vertical ? 70 : 56;
    const eb = EDIT && document.querySelector(".editbar");
    const padBot = (vertical ? 50 : 44) + (eb ? eb.offsetHeight + 12 : 0); // no modo edição, a nuvem fica acima da barra
    const mode = vertical ? "v" : "h";
    const yk = vertical ? 1 / 0.9 : 1;
    const place = (p) => [padX + p[0] * (W - 2 * padX), padTop + Math.min(1, p[1] * yk) * (H - padTop - padBot)];
    lay = { padX, padTop, padBot, yk, mode };

    for (const n of nodes) {
      const px =
        n.kind === "area" ? S * (38 + 76 * n.w) : n.kind === "special" ? S * 78 * (n.size || 1) : n.seed ? S * 9.5 : S * (9.5 + 40 * n.w * n.w + 4 * n.w);
      n.fs = Math.max(n.kind === "sub" ? 9 : 20, px * (n.scale || 1));
      n.el.style.fontSize = n.fs.toFixed(1) + "px";
    }
    let k = 0;
    for (const n of nodes) {
      const pos = n.pos && n.pos[mode];
      if (pos) [n.ax, n.ay] = place(pos);
      else n.ax = n.ay = null;
    }
    for (const n of nodes) {
      if (n.ax != null) continue;
      const ps = n.parents.map((p) => byId[p]);
      const r = Math.min(W, H) * (0.12 + 0.05 * (k % 3));
      const ang = k++ * 2.39996;
      if (ps.length) {
        const mx = ps.reduce((s, p) => s + p.ax, 0) / ps.length;
        const my = ps.reduce((s, p) => s + p.ay, 0) / ps.length;
        const f = ps.length > 1 ? 0.4 : 1;
        n.ax = mx + Math.cos(ang) * r * f;
        n.ay = my + Math.sin(ang) * r * f;
      } else {
        n.ax = W * (0.15 + 0.7 * ((k * 0.618) % 1));
        n.ay = H * (0.2 + 0.6 * ((k * 0.382) % 1));
      }
    }
    for (const n of nodes) {
      n.bw = n.el.offsetWidth;
      n.bh = n.el.offsetHeight;
    }
    relax(padTop, padBot); // no modo edição também: você começa do mesmo desenho que o site mostra

    // profundidade: o que é mais relevante vem pra frente
    for (const n of nodes) {
      const jitter = (Math.sin(n.p1 * 7.3) * 0.5 + 0.5) * 0.25;
      n.z = EDIT ? 0 : n.kind === "special" ? -0.35 : n.kind === "area" ? -0.15 + jitter * 0.6 : 0.45 - n.w * 0.7 + jitter;
      if (n.x == null) {
        n.x = n.ax;
        n.y = n.ay;
        n.vx = n.vy = 0;
      }
    }
    buildNeurons();
  }

  function relax(padTop, padBot) {
    const fit = (n) => {
      n.ax = clamp(n.ax, n.bw / 2 + 10, W - n.bw / 2 - 10);
      n.ay = clamp(n.ay, n.bh / 2 + padTop * 0.6, H - n.bh / 2 - padBot * 0.6);
    };
    nodes.forEach(fit);
    for (let it = 0; it < 500; it++) {
      let moved = false;
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i], b = nodes[j];
          const dx = b.ax - a.ax, dy = b.ay - a.ay;
          const ox = (a.bw + b.bw) / 2 + 18 - Math.abs(dx);
          const oy = (a.bh + b.bh) / 2 + 8 - Math.abs(dy);
          if (ox <= 0 || oy <= 0) continue;
          moved = true;
          const m = (n) => (n.kind === "sub" ? 1 : 6);
          const ka = m(b) / (m(a) + m(b)), kb = m(a) / (m(a) + m(b));
          if (ox / (a.bw + b.bw) < oy / (a.bh + b.bh)) {
            const s = Math.sign(dx || Math.random() - 0.5) * ox * 0.5;
            a.ax -= s * ka; b.ax += s * kb;
          } else {
            const s = Math.sign(dy || Math.random() - 0.5) * oy * 0.5;
            a.ay -= s * ka; b.ay += s * kb;
          }
        }
      }
      nodes.forEach(fit);
      if (!moved) break;
    }
  }

  /* ---- neurônios: pontinhos no espaço, coloridos pela área mais próxima ---- */
  function areaMix(x, y) {
    let wsum = 0, rgb = [0, 0, 0], best = null, bestW = 0;
    for (const a of areas) {
      const d2 = (x - a.ax) ** 2 + (y - a.ay) ** 2 + 1;
      const w = 1 / (d2 * d2);
      const c = hexRgb(a.color);
      rgb = rgb.map((v, i) => v + c[i] * w);
      wsum += w;
      if (w > bestW) { bestW = w; best = a; }
    }
    return { rgb: rgb.map((v) => Math.round(v / wsum)), area: best };
  }

  function buildNeurons() {
    const N = EDIT ? 0 : Math.round(clamp((W * H) / 3600, 140, 380));
    neurons = [];
    const rx = W * 0.5, ry = H * 0.47;
    for (let i = 0; i < N; i++) {
      // forma orgânica: elipse com bordas onduladas (um "cérebro" sem ser literal)
      const th = Math.random() * Math.PI * 2;
      const lump = 1 + 0.08 * Math.sin(3 * th + 1.3) + 0.05 * Math.sin(5 * th + 0.4);
      const r = Math.sqrt(Math.random()) * lump;
      const sx = cx + Math.cos(th) * r * rx;
      const sy = cy + Math.sin(th) * r * ry;
      const m = areaMix(sx, sy);
      neurons.push({
        X: sx - cx, Y: sy - cy, Z: (Math.random() * 2 - 1) * D * 0.8 * Math.sqrt(1 - r * r * 0.6),
        rgb: m.rgb, area: m.area, size: 0.6 + Math.random() * 1.3,
        ph: Math.random() * 6.28, sp: 0.5 + Math.random(), nb: [], glow: 0, x: sx, y: sy, k: 1,
      });
    }
    // cada neurônio se liga aos 3 vizinhos mais próximos
    mesh = [];
    const seen = new Set();
    neurons.forEach((a, i) => {
      const near = neurons
        .map((b, j) => [j, (a.X - b.X) ** 2 + (a.Y - b.Y) ** 2 + (a.Z - b.Z) ** 2])
        .filter(([j]) => j !== i)
        .sort((p, q) => p[1] - q[1])
        .slice(0, 3);
      for (const [j] of near) {
        const key = i < j ? i + "-" + j : j + "-" + i;
        if (seen.has(key)) continue;
        seen.add(key);
        const b = neurons[j];
        const rgb = a.rgb.map((v, c) => (v + b.rgb[c]) >> 1);
        mesh.push({ a, b, rgb: `${rgb[0]},${rgb[1]},${rgb[2]}` });
        a.nb.push(b);
        b.nb.push(a);
      }
    });
    // cada palavra se apoia em 2 neurônios próximos
    for (const n of nodes) {
      n.syn = neurons
        .map((q) => [q, (q.X + cx - n.ax) ** 2 + (q.Y + cy - n.ay) ** 2])
        .sort((p, q) => p[1] - q[1])
        .slice(0, n.kind === "sub" ? 2 : 4)
        .map(([q]) => q);
    }
    pulses.length = 0;
  }

  /* ---- câmera ---- */
  let yaw = 0, pitch = 0;
  function project(X, Y, Z) {
    const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const x1 = X * cyw + Z * syw;
    const z1 = -X * syw + Z * cyw;
    const y2 = Y * cp - z1 * sp;
    const z2 = Y * sp + z1 * cp;
    const k = F / (F + z2);
    return [cx + x1 * k, cy + y2 * k, k];
  }

  /* ================= foco ================= */
  let focus = null;
  function related(n, f) {
    if (!f) return false;
    if (n === f) return true;
    if (f.kind === "area") return f.children.includes(n.id) || (f.related || []).includes(n.id) || (n.related || []).includes(f.id);
    if (f.kind === "special") return f.rel.has(n.id);
    if (f.kind === "sub") return f.parents.includes(n.id) || (f.related || []).includes(n.id) || (n.related || []).includes(f.id);
    return false;
  }
  function setFocus(f) {
    if (f === focus) return;
    focus = f;
    document.body.classList.toggle("focusing", !!f);
    for (const n of nodes) {
      n.el.classList.toggle("rel", related(n, f));
      n.el.classList.toggle("hot", n === f);
    }
    if (f) {
      hint.classList.add("gone");
      fireFrom(f, 6);
    }
  }

  /* ================= ponteiro ================= */
  let mx = -9999, my = -9999, pointerIn = false, lastType = "mouse", leaveTimer = 0;
  let camX = 0, camY = 0;
  addEventListener("pointermove", (e) => {
    mx = e.clientX;
    my = e.clientY;
    pointerIn = e.pointerType === "mouse" || e.buttons > 0;
  });
  addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") pointerIn = false; });
  document.addEventListener("pointerleave", () => (pointerIn = false));
  addEventListener("pointerdown", (e) => {
    lastType = e.pointerType;
    mx = e.clientX;
    my = e.clientY;
    if (e.pointerType !== "mouse") pointerIn = true;
  }, true);

  // no celular: arrastar o dedo pela nuvem gira a rede como um elástico firme; ao soltar, ela volta balançando
  let fdrag = null, dragDist = 0;
  const spring = { x: 0, y: 0, vx: 0, vy: 0 };
  stage.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" || EDIT || !viewer.hidden) return;
    fdrag = { x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    dragDist = 0;
  });
  addEventListener("pointermove", (e) => {
    if (!fdrag) return;
    fdrag.dx = e.clientX - fdrag.x;
    fdrag.dy = e.clientY - fdrag.y;
    dragDist = Math.max(dragDist, Math.hypot(fdrag.dx, fdrag.dy));
  });
  const endFdrag = () => { fdrag = null; };
  addEventListener("pointerup", endFdrag);
  addEventListener("pointercancel", endFdrag);
  // quanto mais longe o dedo vai, mais duro fica (nunca passa de ~0.8)
  const rubber = (v) => Math.sign(v) * (1 - Math.exp(-Math.abs(v) * 2.4)) * 0.8;
  function elastic() {
    const gx = fdrag ? rubber(fdrag.dx / W) : 0;
    const gy = fdrag ? rubber(fdrag.dy / H) : 0;
    spring.vx = (spring.vx + (gx - spring.x) * 0.09) * 0.8;
    spring.vy = (spring.vy + (gy - spring.y) * 0.09) * 0.8;
    spring.x += spring.vx;
    spring.y += spring.vy;
  }

  cloud.addEventListener("pointerover", (e) => {
    const el = e.target.closest(".word");
    if (!el || e.pointerType !== "mouse") return;
    clearTimeout(leaveTimer);
    setFocus(byId[el.dataset.id]);
  });
  cloud.addEventListener("pointerout", (e) => {
    const el = e.target.closest(".word");
    if (!el || e.pointerType !== "mouse") return;
    leaveTimer = setTimeout(() => setFocus(null), 180);
  });
  cloud.addEventListener("focusin", (e) => {
    const el = e.target.closest(".word");
    if (el) setFocus(byId[el.dataset.id]);
  });
  cloud.addEventListener("focusout", () => setFocus(null));
  cloud.addEventListener("click", (e) => {
    const el = e.target.closest(".word");
    if (!el || EDIT) return;
    if (lastType !== "mouse" && dragDist > 12) return; // foi um arrasto na nuvem, não um toque na palavra
    const n = byId[el.dataset.id];
    if (lastType === "touch" && focus !== n) return setFocus(n);
    openTag(n);
  });
  stage.addEventListener("click", (e) => {
    if (e.target.closest(".word")) return;
    if (lastType === "touch" && dragDist <= 12) setFocus(null);
  });
  addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (band) { band = null; return; }
    const solo = document.querySelector("#viewer .solo");
    if (solo) solo.remove();
    else if (!viewer.hidden) closeViewer();
    else setFocus(null);
  });

  /* ================= impulsos (sinapses) ================= */
  const pulses = [];
  function firePulse(from, to, rgb, hops) {
    pulses.push({ from, to, t: 0, sp: 0.012 + Math.random() * 0.012, rgb, hops });
  }
  function fireFrom(n, count) {
    if (reduceMotion || !n.syn) return;
    for (let i = 0; i < count; i++) {
      const q = n.syn[i % n.syn.length];
      const to = q.nb[(Math.random() * q.nb.length) | 0];
      if (to) firePulse(q, to, hexRgb(colorsOf(n)[i % colorsOf(n).length]).join(","), 5 + ((Math.random() * 4) | 0));
    }
  }

  /* ================= desenho ================= */
  function edgePoint(n, tx, ty) {
    const dx = tx - n.x, dy = ty - n.y;
    const hw = (n.bw * n.sc) / 2 + 4, hh = (n.bh * n.sc) / 2 + 1;
    const k = 1 / Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh, 1e-6);
    return [n.x + dx * k, n.y + dy * k];
  }
  const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  function curve(P, Q, b1, b2) {
    const dx = Q[0] - P[0], dy = Q[1] - P[1];
    const L = Math.hypot(dx, dy) || 1;
    const [u1x, u1y] = rot(dx / L, dy / L, b1);
    const [u2x, u2y] = rot(dx / L, dy / L, b2);
    const k = L * 0.45;
    return [P, [P[0] + u1x * k, P[1] + u1y * k], [Q[0] - u2x * k, Q[1] - u2y * k], Q];
  }
  const bez = (c, t) => {
    const u = 1 - t;
    return [0, 1].map((i) => u * u * u * c[0][i] + 3 * u * u * t * c[1][i] + 3 * u * t * t * c[2][i] + t * t * t * c[3][i]);
  };

  let t0 = performance.now();
  let lastSpawn = 0;
  function tick(now) {
    const t = now - t0;
    const motion = reduceMotion ? 0 : 1;
    const R = Math.max(180, Math.min(W, H) * 0.32); // raio (invisível) de influência do cursor

    // câmera: balanço lento + paralaxe com o cursor
    const tx = pointerIn ? (mx / W - 0.5) : 0;
    const ty = pointerIn ? (my / H - 0.5) : 0;
    camX += (tx - camX) * 0.03;
    camY += (ty - camY) * 0.03;
    elastic();
    // o elástico responde ao dedo mesmo com "reduzir movimento" ligado: é a pessoa que está mexendo
    yaw = motion * (Math.sin(t * 0.00009) * 0.07 + camX * 0.32) + spring.x * 0.75;
    pitch = motion * (Math.cos(t * 0.00007) * 0.05 + camY * 0.22) - spring.y * 0.6;

    /* ---- palavras ---- */
    for (const n of nodes) {
      const birth = n.kind === "area" ? 500 : n.kind === "special" ? 900 : 700 + (1 - n.w) * 1400;
      n.born = reduceMotion ? 1 : clamp((t - birth) / 900, 0, 1);
      const [px, py, k] = project(n.ax - cx, n.ay - cy, n.z * D);
      const Dd = (n.kind === "area" ? 5 : 9) * motion;
      let gx = px + Math.sin(t * 0.00032 * n.f1 + n.p1) * Dd;
      let gy = py + Math.cos(t * 0.00027 * n.f2 + n.p2) * Dd * 0.8;
      let prox = 0;
      if (pointerIn) {
        const dx = mx - gx, dy = my - gy;
        const d = Math.hypot(dx, dy) || 1;
        if (d < R) {
          prox = smooth(1 - d / R);
          // a rede se inclina de leve na direção do cursor
          const pull = prox * (n.kind === "area" ? 10 : 16) * motion;
          gx += (dx / d) * pull;
          gy += (dy / d) * pull;
        }
      }
      n.vx = (n.vx + (gx - n.x) * 0.06) * 0.8;
      n.vy = (n.vy + (gy - n.y) * 0.06) * 0.8;
      n.x += n.vx;
      n.y += n.vy;
      if (EDIT) { n.x = gx; n.y = gy; }
      n.k = k;
      const target = n === focus ? 820 : n.base + prox * 300;
      n.wg += (target - n.wg) * 0.12;
      const sT = k * (n === focus ? 1.07 : 1 + prox * 0.05);
      n.sc += (sT - n.sc) * 0.15;
      const depthA = n.kind === "sub" ? clamp(0.5 + (k - 0.85) * 3, 0.5, 1) : 1;
      const a = n.born * depthA;
      if (Math.abs(a - (n.aApplied || 0)) > 0.01) {
        n.el.style.opacity = a.toFixed(2);
        n.aApplied = a;
      }
      n.el.style.transform = `translate(${(n.x - n.bw / 2).toFixed(1)}px, ${(n.y - n.bh / 2).toFixed(1)}px) scale(${n.sc.toFixed(3)})`;
      const wr = Math.round(n.wg / 10) * 10;
      if (wr !== n.wApplied) {
        n.el.style.fontVariationSettings = `"wght" ${wr}`;
        n.wApplied = wr;
      }
    }

    // com o movimento e a profundidade, palavras vizinhas se empurram de leve pra nunca encavalar
    if (!EDIT) for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const ox = (a.bw * a.sc + b.bw * b.sc) / 2 + 6 - Math.abs(dx);
        const oy = (a.bh * a.sc + b.bh * b.sc) / 2 + 2 - Math.abs(dy);
        if (ox <= 0 || oy <= 0) continue;
        const ma = a.kind === "sub" ? 1 : 5, mb = b.kind === "sub" ? 1 : 5;
        const ka = mb / (ma + mb), kb = ma / (ma + mb);
        if (ox < oy) { const s = Math.sign(dx || 1) * ox * 0.25; a.x -= s * ka; b.x += s * kb; }
        else { const s = Math.sign(dy || 1) * oy * 0.25; a.y -= s * ka; b.y += s * kb; }
      }
    }

    /* ---- canvas ---- */
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const fieldIn = reduceMotion ? 1 : clamp(t / 1200, 0, 1);

    for (const q of neurons) {
      const wob = motion * 6;
      const [x, y, k] = project(q.X + Math.sin(t * 0.0004 * q.sp + q.ph) * wob, q.Y + Math.cos(t * 0.00035 * q.sp + q.ph) * wob, q.Z);
      let nx = x, ny = y, prox = 0;
      if (pointerIn) {
        const dx = mx - x, dy = my - y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < R) {
          prox = smooth(1 - d / R);
          nx += (dx / d) * prox * 10 * motion;
          ny += (dy / d) * prox * 10 * motion;
        }
      }
      q.x = nx; q.y = ny; q.k = k;
      q.prox = prox;
      q.glow *= 0.94;
      q.depth = clamp((k - 0.75) * 2.2, 0.15, 1);
      q.focusMul = focus ? (focus.kind === "area" ? (q.area === focus ? 1.6 : 0.35) : focus.kind === "special" ? 1.3 : 0.5) : 1;
    }

    // malha fininha
    ctx.lineWidth = 0.5;
    for (const e of mesh) {
      const pa = (e.a.prox + e.b.prox) / 2;
      const al = fieldIn * Math.min(e.a.depth, e.b.depth) * (0.16 + pa * 0.45 + (e.a.glow + e.b.glow) * 0.4) * Math.min(e.a.focusMul, e.b.focusMul);
      if (al < 0.01) continue;
      ctx.strokeStyle = `rgba(${e.rgb},${al.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(e.a.x, e.a.y);
      ctx.lineTo(e.b.x, e.b.y);
      ctx.stroke();
    }
    // palavras presas à rede
    for (const n of nodes) {
      if (!n.syn) continue;
      const rgb = hexRgb(colorsOf(n)[0]).join(",");
      for (const q of n.syn) {
        const al = fieldIn * n.born * 0.18 * q.depth * (focus ? (related(n, focus) ? 2.5 : 0.3) : 1);
        ctx.strokeStyle = `rgba(${n.kind === "sub" ? "150,150,160" : rgb},${al.toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(n.x, n.y);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
      }
    }
    // pontos
    for (const q of neurons) {
      const al = fieldIn * q.depth * (0.55 + q.prox * 0.5 + q.glow) * q.focusMul;
      const r = q.size * q.k * (1 + q.prox * 0.6 + q.glow * 1.5);
      ctx.fillStyle = `rgba(${q.rgb[0]},${q.rgb[1]},${q.rgb[2]},${Math.min(1, al).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(q.x, q.y, r, 0, 6.283);
      ctx.fill();
    }

    // fios entre tags e áreas: finos, em gradiente de uma cor para a outra
    for (const l of links) {
      const on = focus && (l.a === focus || l.b === focus || l.s === focus) ? 1 : 0;
      l.on += (on - l.on) * 0.08;
      const w1 = l.bend1 + Math.sin(t * 0.0004 + l.ph) * 0.4 * motion;
      const w2 = l.bend2 + Math.cos(t * 0.00033 + l.ph) * 0.4 * motion;
      const c1 = curve(edgePoint(l.a, l.s.x, l.s.y), edgePoint(l.s, l.a.x, l.a.y), w1, -w2);
      const c2 = l.b ? curve(edgePoint(l.s, l.b.x, l.b.y), edgePoint(l.b, l.s.x, l.s.y), -w2, w1) : null;
      l.c1 = c1;
      l.c2 = c2;
      const born = Math.min(l.a.born, l.s.born);
      const base = focus ? 0.06 : 0.32;
      const al = born * (base + l.on * (0.9 - base));
      if (al < 0.01) continue;
      const end = l.b || l.s;
      const g = ctx.createLinearGradient(l.a.x, l.a.y, end.x, end.y);
      g.addColorStop(0, colorsOf(l.a)[0]);
      g.addColorStop(1, l.b ? colorsOf(l.b)[0] : l.a.kind === "area" && l.s.kind === "sub" ? "#9c9ca3" : colorsOf(l.s)[0]);
      ctx.strokeStyle = g;
      ctx.globalAlpha = al;
      ctx.lineWidth = 0.7 + l.on * 0.6;
      ctx.beginPath();
      ctx.moveTo(...c1[0]);
      ctx.bezierCurveTo(...c1[1], ...c1[2], ...c1[3]);
      if (c2) {
        ctx.moveTo(...c2[0]);
        ctx.bezierCurveTo(...c2[1], ...c2[2], ...c2[3]);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // impulsos: pontinhos de luz correndo pela rede
    if (!reduceMotion && t > 1500 && now - lastSpawn > (focus ? 90 : 220)) {
      lastSpawn = now;
      if (focus) fireFrom(focus, 1);
      else if (neurons.length) {
        const q = neurons[(Math.random() * neurons.length) | 0];
        if (q.nb.length) firePulse(q, q.nb[0], q.rgb.join(","), 4 + ((Math.random() * 5) | 0));
      }
      if (focus && focus.kind !== "special") {
        // e também pelos fios da palavra em foco
        const mine = links.filter((l) => l.a === focus || l.b === focus || l.s === focus);
        const l = mine[(Math.random() * mine.length) | 0];
        if (l) pulses.push({ link: l, t: 0, sp: 0.02, rgb: hexRgb(colorsOf(l.a)[0]).join(",") });
      }
    }
    ctx.globalCompositeOperation = "lighter";
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i];
      p.t += p.sp;
      let x, y;
      if (p.link) {
        if (p.t >= 1 || !p.link.c1) { pulses.splice(i, 1); continue; }
        const both = p.link.c2;
        const tt = both ? p.t * 2 : p.t;
        [x, y] = tt < 1 ? bez(p.link.c1, tt) : bez(p.link.c2, tt - 1);
      } else {
        if (p.t >= 1) {
          p.to.glow = Math.min(1, p.to.glow + 0.6);
          const next = p.to.nb.filter((q) => q !== p.from);
          if (--p.hops > 0 && next.length) {
            p.from = p.to;
            p.to = next[(Math.random() * next.length) | 0];
            p.t = 0;
          } else { pulses.splice(i, 1); continue; }
        }
        x = p.from.x + (p.to.x - p.from.x) * p.t;
        y = p.from.y + (p.to.y - p.from.y) * p.t;
      }
      const g = ctx.createRadialGradient(x, y, 0, x, y, 7);
      g.addColorStop(0, `rgba(${p.rgb},0.9)`);
      g.addColorStop(1, `rgba(${p.rgb},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, 6.283);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";

    // nenhuma linha passa por cima das palavras: apaga o fundo sob cada uma
    // proteção suave: uma "névoa" que apaga as linhas atrás da palavra, com borda esfumada
    ctx.globalCompositeOperation = "destination-out";
    for (const n of nodes) {
      if (n.born < 0.05) continue;
      const big = n.kind !== "sub";
      const w = n.bw * n.sc * 0.92, h = n.bh * n.sc * (big ? 0.72 : 0.6);
      ctx.save();
      // a sombra também "apaga": vira uma borda esfumada que some no transparente
      ctx.shadowColor = "rgba(0,0,0,1)";
      ctx.shadowBlur = (big ? 22 : 12) * dpr;
      ctx.fillStyle = `rgba(0,0,0,${big ? 0.85 : 0.75})`;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(n.x - w / 2, n.y - h / 2, w, h, h / 2);
      else ctx.rect(n.x - w / 2, n.y - h / 2, w, h);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalCompositeOperation = "source-over";

    if (band) {
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = band.target ? "#ffffff" : "rgba(255,255,255,.6)";
      ctx.beginPath();
      ctx.moveTo(band.n.x, band.n.y);
      ctx.lineTo(band.target ? band.target.x : band.x, band.target ? band.target.y : band.y);
      ctx.stroke();
      ctx.restore();
    }
    requestAnimationFrame(tick);
  }

  /* ================= visualizador: coverflow + grade ================= */
  // Clicar numa palavra abre um carrossel infinito (tipo CoverFlow do iPod) com os trabalhos da tag,
  // os mais importantes (❤) no meio. Clicar no do meio abre o trabalho: as imagens/vídeos dele
  // também num carrossel, ou numa grade de vídeos tocando juntos (projetos com "grade").
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const viewer = document.createElement("div");
  viewer.id = "viewer";
  viewer.hidden = true;
  viewer.innerHTML = `<div class="vw-back"></div>
    <div class="vw-inner">
      <div class="vw-head"><button class="vw-up" hidden></button><span class="vw-crumb"></span><button class="vw-x" aria-label="">×</button></div>
      <div class="vw-stage"></div>
      <div class="vw-info"></div>
    </div>`;
  document.body.appendChild(viewer);
  const vStage = viewer.querySelector(".vw-stage"), vInfo = viewer.querySelector(".vw-info");
  const vUp = viewer.querySelector(".vw-up"), vCrumb = viewer.querySelector(".vw-crumb");
  let vState = null; // { node, project, cf }

  function projectColors(p) {
    const cs = [];
    for (const [t] of Object.entries(p.tags).sort((a, b) => b[1] - a[1])) {
      const n = byId[t];
      if (n) for (const c of colorsOf(n)) if (!cs.includes(c)) cs.push(c);
    }
    return cs.length ? cs : ["#555555"];
  }
  const startOf = (v) => Math.max(0, parseInt(v.start, 10) || 0);
  const ytSrc = (v, extra) => `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.id)}?rel=0&playsinline=1&start=${startOf(v)}${extra}`;
  const vmSrc = (v, extra) => `https://player.vimeo.com/video/${encodeURIComponent(v.id)}?title=0&byline=0${extra}#t=${startOf(v)}s`;
  const posterOf = (v) => v.poster || v.thumbnail || (v.platform === "youtube" ? `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg` : "");
  const mainVideos = (p) => p.videos.filter((v) => !v.mko || p.mko_show);
  const coverOf = (p) => {
    if (p.cover) return p.cover;
    const vs = mainVideos(p);
    return p.images[0] && !vs.length ? p.images[0] : vs[0] ? posterOf(vs[0]) : p.images[0] || "";
  };
  const nameOf = (p) => (p.placeholder ? L1(byId[Object.entries(p.tags).sort((a, b) => b[1] - a[1]).find(([t]) => byId[t])?.[0]] || { label: "" }).replace(/^./, (c) => c.toUpperCase()) : pT(p, "title"));
  const awardOf = (p) => (lang === "en" && p.award_en) || p.award || "";

  /* ---- carrossel ---- */
  function Coverflow(el, items, opts) {
    let { render, onCenter, onActivate, wide } = opts;
    const n = items.length;
    el.innerHTML = "";
    el.className = "cf" + (wide ? " wide" : "");
    const cards = items.map((it, i) => {
      const c = document.createElement("div");
      c.className = "cf-card";
      c.appendChild(render(it, i));
      el.appendChild(c);
      return c;
    });
    // abre com o mais importante no meio e nada à esquerda; o lado esquerdo (o giro infinito) aparece quando a pessoa começa a girar
    let leftOpen = false;
    let pos = 0, target = 0, cur = -1, drag = null, raf = 0, wheelAcc = 0, wheelLock = 0, wheelIdle = 0, wheelLast = 0;
    const wrap = (d) => (n > 2 ? ((((d + n / 2) % n) + n) % n) - n / 2 : d);
    const cw = () => cards[0] ? cards[0].offsetWidth : 300;
    function paint() {
      const w = cw();
      cards.forEach((c, i) => {
        const d = wrap(i - pos), a = Math.abs(d), s = Math.sign(d);
        const x = a < 1 ? d * w * 0.62 : s * (w * 0.62 + (a - 1) * w * 0.26);
        const rot = -s * Math.min(1, a) * 58;
        const z = -Math.min(1, a) * w * 0.42 - a * 24;
        c.style.transform = `translate(-50%, -50%) translateX(${x.toFixed(1)}px) translateZ(${z.toFixed(1)}px) rotateY(${rot.toFixed(2)}deg)`;
        c.style.zIndex = String(100 - Math.round(a * 4));
        const hideLeft = !leftOpen && d < -0.5;
        c.style.opacity = hideLeft || a > 4.2 ? "0" : a > 3.2 ? String(4.2 - a) : "1";
        c.style.pointerEvents = hideLeft || a > 3.5 ? "none" : "";
        c.classList.toggle("center", a < 0.5);
      });
      const ci = ((Math.round(pos) % n) + n) % n;
      if (ci !== cur) { cur = ci; if (onCenter) onCenter(ci); }
    }
    function loop() {
      if (!leftOpen && Math.abs(target) >= 0.5) { leftOpen = true; el.classList.add("open-left"); }
      const d = target - pos;
      pos += reduceMotion ? d : d * 0.16;
      if (Math.abs(d) < 0.001) pos = target;
      paint();
      if (raf === -1) return;
      raf = pos !== target || drag ? requestAnimationFrame(loop) : 0;
    }
    const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
    const go = (i) => { // vai pelo caminho mais curto até o índice i
      const d = wrap(i - target);
      target = Math.round(target + d); kick();
    };
    const step = (k) => { target = Math.round(target) + k; kick(); };
    el.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || e.target.closest("button, a, iframe, video[controls]")) return;
      // no dedo, um card por ~70% da largura dele (antes: um card a cada 100px, e o "peteleco" pulava vários)
      const pc = cw() * (e.pointerType === "mouse" ? 0.42 : 0.7);
      drag = { x: e.clientX, p: target, t: performance.now(), moved: false, v: 0, lx: e.clientX, pc, card: e.target.closest(".cf-card") };
      try { el.setPointerCapture(e.pointerId); } catch (_) { /* toque já terminou */ }
      kick();
    });
    el.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      if (Math.abs(dx) > 6) drag.moved = true;
      const now = performance.now();
      const inst = (e.clientX - drag.lx) / Math.max(1, now - drag.t);
      drag.v = drag.v * 0.6 + inst * 0.4; // velocidade suavizada (um único movimento brusco não decide sozinho)
      drag.lx = e.clientX; drag.t = now;
      if (n > 1) target = drag.p - dx / drag.pc;
      pos = target;
    });
    const end = (e) => {
      if (!drag) return;
      const was = drag; drag = null;
      if (!was.moved) {
        target = was.p;
        const card = was.card; // com o "capture" do ponteiro, o soltar chega no carrossel, não no card
        if (!card) return closeViewer(); // clicou no vazio em volta dos cards: sai
        const i = card ? cards.indexOf(card) : -1;
        if (i >= 0) {
          if (i === cur && Math.abs(wrap(i - pos)) < 0.5) onActivate && onActivate(i, card);
          else go(i);
        }
      } else {
        // soltou: continua um pouquinho na direção do gesto (no máximo 2 cards a mais) e assenta no card mais próximo
        const v = performance.now() - was.t > 90 ? 0 : was.v; // parou o dedo antes de soltar = sem embalo
        const fling = Math.max(-2, Math.min(2, (-v * 160) / was.pc));
        let r = Math.round(target + fling);
        const moved = target - was.p;
        if (r === Math.round(was.p) && Math.abs(moved) > 0.15) r = Math.round(was.p) + Math.sign(moved); // um empurrãozinho já passa um
        target = r;
      }
      kick();
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("wheel", (e) => {
      if (n < 2) return;
      const dlt = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      e.preventDefault();
      // o trackpad continua mandando "rolagem" por inércia depois que o dedo sai:
      // anda um card por gesto e só libera de novo quando a rolagem para (ou um gesto novo e mais forte começa)
      const now = performance.now(), mag = Math.abs(dlt);
      clearTimeout(wheelIdle);
      wheelIdle = setTimeout(() => { wheelLock = 0; wheelAcc = 0; }, 140);
      if (wheelLock) {
        const fresh = now - wheelLock > 420 && mag > wheelLast * 1.6 && mag > 12;
        wheelLast = mag;
        if (!fresh) return;
        wheelLock = 0; wheelAcc = 0;
      }
      wheelLast = mag;
      wheelAcc += dlt;
      if (Math.abs(wheelAcc) > 40) { step(Math.sign(wheelAcc)); wheelAcc = 0; wheelLock = now; }
    }, { passive: false });
    requestAnimationFrame(() => { paint(); kick(); });
    return { step, go, get index() { return cur; }, cards, repaint: paint, destroy() { cancelAnimationFrame(raf); raf = -1; onCenter = null; } };
  }

  /* ---- abrir / fechar ---- */
  function showViewer() {
    if (!viewer.hidden) return;
    viewer.hidden = false;
    document.body.classList.add("viewing");
    requestAnimationFrame(() => viewer.classList.add("on"));
  }
  function closeViewer() {
    if (viewer.hidden) return;
    stopMedia();
    viewer.classList.remove("on");
    document.body.classList.remove("viewing");
    vState = null;
    setTimeout(() => { if (!vState) { viewer.hidden = true; vStage.innerHTML = vInfo.innerHTML = ""; } }, 300);
  }
  const closeAll = () => closeViewer();
  function stopMedia() {
    if (vState && vState.cf) vState.cf.destroy();
    viewer.querySelectorAll("video").forEach((v) => v.pause());
    viewer.querySelectorAll("iframe").forEach((f) => f.remove());
    const s = viewer.querySelector(".solo"); if (s) s.remove();
    const lb = document.querySelector(".lightbox"); if (lb) lb.remove();
    viewer.classList.remove("is-scroll");
    vInfo.hidden = false;
  }
  viewer.querySelector(".vw-back").onclick = closeViewer;
  // clicar em qualquer espaço vazio (fora das imagens, vídeos e textos) também fecha
  viewer.querySelector(".vw-inner").addEventListener("click", (e) => {
    const t = e.target;
    if (t.matches(".vw-inner, .vw-head, .vw-crumb, .vw-stage, .vgrid, .vrow, .vw-info")) closeViewer();
  });
  viewer.querySelector(".vw-x").onclick = closeViewer;
  vUp.onclick = () => vState && vState.node && openTag(vState.node, vState.fromIndex);

  function setHead(node, p) {
    viewer.style.setProperty("--g", p ? gradOf(projectColors(p)) : node ? node.grad : gradOf(areas.map((a) => a.color)));
    viewer.querySelector(".vw-x").setAttribute("aria-label", u("close"));
    const multi = p && node && node.projects.length > 1;
    vUp.hidden = !multi;
    vUp.textContent = multi ? `← ${L1(node)}` : "";
    vCrumb.textContent = !multi && node ? L1(node) : "";
  }

  function chipsHTML(p) {
    return Object.entries(p.tags).sort((a, b) => b[1] - a[1]).filter(([t]) => byId[t] && byId[t].kind !== "special")
      .map(([t, s]) => `<button class="chip" data-id="${t}" style="--c:${colorsOf(byId[t])[0]}">#${esc(L1(byId[t]))}<i>${"★".repeat(s)}</i></button>`).join("");
  }
  function infoHTML(p, short) {
    const aw = awardOf(p);
    const text = p.placeholder ? u("phText") : pT(p, "text");
    return `${aw ? `<p class="award">🏆 ${esc(aw)}</p>` : ""}
      <h2 class="vi-title">${esc(nameOf(p))}${p.year ? ` <span class="vi-year">${p.year}</span>` : ""}${soonP(p) ? ` <span class="badge">${u("example")}</span>` : ""}</h2>
      ${short ? (text ? `<p class="vi-text short">${esc(text.split("\n")[0])}</p>` : "") + `<p class="vi-open">${touchOnly ? u("openTouch") : u("open")}</p>`
        : `<div class="chips">${chipsHTML(p)}</div>${text ? `<p class="vi-text">${esc(text)}</p>` : ""}
           ${p.links.length ? `<ul class="vi-links">${p.links.map((l) => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.text || l.url)}</a></li>`).join("")}</ul>` : ""}`}`;
  }
  function wireChips() {
    vInfo.querySelectorAll(".chip").forEach((c) => (c.onclick = () => openTag(byId[c.dataset.id])));
  }

  // nível 1: os trabalhos de uma tag
  // conta no Umami o que a pessoa faz (só no site no ar; sem cookies)
  function track(name, data) { try { if (window.umami) umami.track(name, data); } catch (_) { /* ok */ } }
  addEventListener("click", (e) => { const a = e.target.closest && e.target.closest('a[href^="mailto:"]'); if (a) track("email"); }, true);

  function openTag(node, startAt = 0) {
    if (!node) return;
    track("palavra", { palavra: node.id });
    setFocus(node);
    // na tag "making of", o vídeo de making of entra direto no carrossel (sem abrir o trabalho todo)
    const list = node.id === MKO
      ? node.projects.flatMap((p) => { const vs = p.videos.filter((v) => v.mko); return vs.length ? vs.map((v) => ({ p, v })) : [{ p }]; })
      : node.projects.map((p) => ({ p }));
    if (list.length === 1 && !list[0].v) return openProject(list[0].p, null);
    stopMedia();
    showViewer();
    vState = { node, project: null };
    viewer.classList.remove("is-grid");
    setHead(node, null);
    vCrumb.textContent = L1(node);
    if (!list.length) {
      vStage.className = "vw-stage";
      vStage.innerHTML = `<div class="cf"><div class="cf-card center solo-card" style="transform:translate(-50%,-50%)"><div class="ph" style="--g:${node.grad}">${u("here")}</div></div></div>`;
      vInfo.innerHTML = `<p class="empty-msg">${u("soon")(esc(L1(node)))}</p>`;
      return;
    }
    vStage.className = "vw-stage";
    const cfEl = document.createElement("div");
    vStage.innerHTML = ""; vStage.appendChild(cfEl);
    const cf = Coverflow(cfEl, list, {
      render: ({ p, v }) => {
        const d = document.createElement("div");
        d.className = "cover" + (p.look === "product" && !v ? " product" : "") + (v ? " mko" : "");
        d.style.setProperty("--g", gradOf(projectColors(p)));
        const src = v ? posterOf(v) : coverOf(p);
        d.innerHTML = (src && !p.placeholder ? `<img src="${esc(src)}" alt="" loading="lazy" draggable="false">` : `<div class="ph">${u("here")}</div>`)
          + (v ? `<span class="play" aria-hidden="true"></span>` : awardOf(p) ? `<span class="ribbon">🏆</span>` : "")
          + `<span class="cover-title">${esc(nameOf(p))}</span>`;
        return d;
      },
      onCenter: (i) => {
        if (!vState || vState.node !== node || vState.project) return;
        const { p, v } = list[i];
        vInfo.innerHTML = v
          ? `<p class="vi-kicker">making of</p><h2 class="vi-title">${esc(nameOf(p))}${p.year ? ` <span class="vi-year">${p.year}</span>` : ""}</h2>
             <p class="vi-open">${touchOnly ? u("mkoPlayTouch") : u("mkoPlay")}</p><p><button class="vi-goto">${u("seeWork")}</button></p>`
          : infoHTML(p, true);
        const g = vInfo.querySelector(".vi-goto");
        if (g) g.onclick = () => openProject(p, node, i);
        vInfo.style.setProperty("--g", gradOf(projectColors(p)));
        vState.fromIndex = i;
      },
      onActivate: (i) => (list[i].v ? showSolo(list[i].v, startOf(list[i].v)) : openProject(list[i].p, node, i)),
    });
    vInfo.classList.add("tagmode");
    if (startAt) cf.go(startAt);
    vState.cf = cf;
  }

  // nível 2: um trabalho
  function openProject(p, node, fromIndex) {
    track("trabalho", { trabalho: p.slug, palavra: node ? node.id : "" });
    stopMedia();
    showViewer();
    vState = { node, project: p, fromIndex: fromIndex || 0 };
    vInfo.classList.remove("tagmode");
    setHead(node, p);
    vInfo.innerHTML = infoHTML(p, false);
    wireChips();
    vStage.className = "vw-stage";
    vStage.innerHTML = "";
    viewer.classList.toggle("is-grid", isGrid(p));
    if (isGrid(p)) return buildGrid(vStage, p);
    return buildScroll(p);
    const items = [...mainVideos(p).map((v) => ({ type: "video", ...v })), ...p.images.map((src) => ({ type: "image", src }))];
    if (!items.length) {
      vStage.innerHTML = `<div class="cf"><div class="cf-card center solo-card" style="transform:translate(-50%,-50%)"><div class="cover"><div class="ph" style="--g:${gradOf(projectColors(p))}">${u("here")}</div></div></div></div>`;
      return;
    }
    const cfEl = document.createElement("div");
    vStage.appendChild(cfEl);
    let playing = null;
    const unplay = () => {
      if (!playing) return;
      const { box, html } = playing; playing = null;
      box.innerHTML = html;
    };
    const cf = Coverflow(cfEl, items, {
      wide: true,
      render: (it) => {
        const d = document.createElement("div");
        d.className = "media" + (p.look === "product" ? " product" : "");
        if (it.type === "image") d.innerHTML = `<img src="${esc(it.src)}" alt="" loading="lazy" draggable="false">`;
        else {
          const po = posterOf(it);
          d.innerHTML = `${po ? `<img src="${esc(po)}" alt="" loading="lazy" draggable="false">` : ""}<span class="play" aria-hidden="true"></span><span class="vid-title">${esc(it.title || "")}</span>`;
        }
        return d;
      },
      onCenter: () => unplay(),
      onActivate: (i, card) => {
        const it = items[i];
        if (it.type !== "video") return;
        unplay();
        const box = card.querySelector(".media");
        playing = { box, html: box.innerHTML };
        box.innerHTML = playerHTML(it, startOf(it), true);
        const v = box.querySelector("video");
        if (v) v.addEventListener("loadedmetadata", () => { v.currentTime = startOf(it); v.play().catch(() => {}); }, { once: true });
      },
    });
    vState.cf = cf;
  }

  /* ---- trabalho aberto: um painel que rola, vídeos primeiro, depois o texto e as imagens ---- */
  function buildScroll(p) {
    viewer.classList.add("is-scroll");
    vInfo.hidden = true;
    const vids = mainVideos(p), imgs = p.images;
    const col = document.createElement("div");
    col.className = "vp";
    const vidHTML = (v, i) => `<div class="vp-video" data-i="${i}" style="--r:${ratioOf(v).toFixed(4)}">
        ${posterOf(v) ? `<img src="${esc(posterOf(v))}" alt="" draggable="false">` : ""}<span class="play" aria-hidden="true"></span>
        ${v.title && vids.length > 1 ? `<span class="vid-title">${esc(v.title)}</span>` : ""}</div>`;
    col.innerHTML = (vids[0] ? vidHTML(vids[0], 0) : "")
      + `<div class="vp-info">${infoHTML(p, false)}</div>`
      + vids.slice(1).map((v, i) => vidHTML(v, i + 1)).join("")
      + (imgs.length ? `<div class="vp-mosaic">${imgs.map((src, i) => {
        const lv = (p.img_vid || [])[i];
        if (lv) return `<button class="vp-img vp-loop" data-i="${i}" aria-label="${u("sound")}"><video ${vSrc(lv)} muted loop playsinline preload="none" poster="${esc(lv.poster || "")}"></video><span class="snd" aria-hidden="true"></span></button>`;
        return `<button class="vp-img${p.look === "product" ? " product" : ""}" data-i="${i}" aria-label="${u("zoom")}"><img src="${esc(src)}" alt="" loading="${i < 6 ? "eager" : "lazy"}" draggable="false"></button>`;
      }).join("")}</div>` : "")
      + (!vids.length && !imgs.length ? `<div class="vp-ph"><div class="ph" style="--g:${gradOf(projectColors(p))}">${u("here")}</div></div>` : "");
    vStage.appendChild(col);
    vStage.scrollTop = 0;
    col.querySelectorAll(".chip").forEach((c) => (c.onclick = () => openTag(byId[c.dataset.id])));
    // vídeo: toca ali mesmo, com som (um por vez)
    col.querySelectorAll(".vp-video").forEach((box) => (box.onclick = () => {
      if (box.classList.contains("on")) return;
      col.querySelectorAll(".vp-video.on").forEach((o) => { o.classList.remove("on"); o.innerHTML = o._html; });
      const v = vids[+box.dataset.i];
      box._html = box.innerHTML; box.classList.add("on");
      box.innerHTML = playerHTML(v, startOf(v), true);
      track("video", { trabalho: p.slug, video: v.title || v.src || v.id || "" });
      const el = box.querySelector("video");
      if (el) el.addEventListener("loadedmetadata", () => { if (startOf(v)) el.currentTime = startOf(v); el.play().catch(() => {}); }, { once: true });
    }));
    // imagem: abre grande
    // (os vídeos do mosaico ficam fora da imagem grande)
    const still = imgs.map((src, i) => ((p.img_vid || [])[i] ? null : src));
    const stillList = still.filter(Boolean);
    col.querySelectorAll(".vp-img").forEach((b) => {
      const k = +b.dataset.i, wh = (p.img_wh || [])[k] || [4, 3];
      b._r = wh[0] / wh[1];
      if (b.classList.contains("vp-loop")) {
        // vídeo do mosaico: toca mudo quando aparece na tela; clicar liga/desliga o som
        const el = b.querySelector("video");
        b.onclick = () => {
          const on = el.muted;
          col.querySelectorAll(".vp-loop video").forEach((o) => { o.muted = true; o.parentNode.classList.remove("loud"); });
          if (on) { el.muted = false; b.classList.add("loud"); el.play().catch(() => {}); track("video", { trabalho: p.slug, video: imgs[k].split("/").pop() }); }
        };
        loopSeen.observe(el);
      } else b.onclick = () => lightbox(stillList, still.slice(0, k).filter(Boolean).length, p.look === "product");
    });
    const m = col.querySelector(".vp-mosaic");
    if (m) { layoutMosaic(m); vState.fit = () => layoutMosaic(m); }
  }

  const loopSeen = new IntersectionObserver((es) => es.forEach((e) => {
    const el = e.target;
    if (e.isIntersecting) { if (el.preload === "none") el.preload = "auto"; el.play().catch(() => {}); }
    else el.pause();
  }), { threshold: 0.25 });

  // mosaico em fileiras justificadas: cada fileira tem uma altura só, as imagens mantêm o formato
  // (nada é cortado) e juntas ocupam a largura toda; a última fileira não estica
  function layoutMosaic(box) {
    const W = box.clientWidth - 1;
    if (W <= 0) return;
    const phone = W < 520, gap = phone ? 4 : 6;
    const H = phone ? 150 : Math.min(300, Math.max(200, W / 4));
    let row = [], sum = 0;
    const flush = (last) => {
      let h = (W - gap * (row.length - 1)) / sum;
      if (last && h > H * 1.3) h = H;
      row.forEach((el) => { el.style.width = Math.floor(el._r * h * 100) / 100 + "px"; el.style.height = Math.floor(h * 100) / 100 + "px"; });
      row = []; sum = 0;
    };
    for (const el of box.children) {
      row.push(el); sum += el._r;
      if (sum * H + gap * (row.length - 1) >= W) flush(false);
    }
    if (row.length) flush(true);
  }

  // imagem em tela cheia: setas, arrastar para os lados, Esc ou × para fechar
  function lightbox(list, i, product) {
    track("imagem", { trabalho: vState && vState.project ? vState.project.slug : "", n: i + 1 });
    const old = document.querySelector(".lightbox"); if (old) old.remove();
    const lb = document.createElement("div");
    lb.className = "lightbox" + (product ? " product" : "");
    lb.innerHTML = `<img alt="" draggable="false"><button class="vw-x lb-x" aria-label="${u("close")}">×</button>`
      + (list.length > 1 ? `<button class="lb-nav prev" aria-label="←">‹</button><button class="lb-nav next" aria-label="→">›</button><span class="lb-n"></span>` : "");
    document.body.appendChild(lb);
    const img = lb.querySelector("img"), n = lb.querySelector(".lb-n");
    const show = (k) => { i = (k + list.length) % list.length; img.src = list[i]; if (n) n.textContent = `${i + 1} / ${list.length}`; };
    const close = () => { lb.remove(); removeEventListener("keydown", key, true); };
    const key = (e) => {
      if (e.key === "Escape") { e.stopPropagation(); close(); }
      else if (e.key === "ArrowRight") { e.stopPropagation(); show(i + 1); }
      else if (e.key === "ArrowLeft") { e.stopPropagation(); show(i - 1); }
    };
    addEventListener("keydown", key, true);
    lb.querySelector(".lb-x").onclick = close;
    if (list.length > 1) { lb.querySelector(".prev").onclick = () => show(i - 1); lb.querySelector(".next").onclick = () => show(i + 1); }
    let x0 = null, y0 = 0, multi = false;
    lb.addEventListener("touchstart", (e) => { multi = e.touches.length > 1; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    lb.addEventListener("touchend", (e) => {
      if (x0 === null || multi) return;
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) && list.length > 1) show(i + (dx < 0 ? 1 : -1));
    });
    lb.addEventListener("click", (e) => { if (e.target === lb) close(); });
    show(i);
    requestAnimationFrame(() => lb.classList.add("on"));
  }

  // vídeo que já está no Bunny toca de lá (a qualidade se ajusta à internet); senão, o arquivo do site
  const vSrc = (v, frag = "") => (v.hls ? `data-hls="${esc(v.hls)}" data-src="${esc(v.src)}${frag}"` : `src="${esc(v.src)}${frag}"`);
  function hlsOn(el) {
    if (el._hls || el.getAttribute("src")) return;
    const url = el.dataset.hls;
    // Safari e iPhone tocam esse formato sozinhos (mais confiável lá); os outros usam o hls.js
    if (el.canPlayType("application/vnd.apple.mpegurl") && !/chrome|android|firefox/i.test(navigator.userAgent)) el.src = url;
    else if (window.Hls && Hls.isSupported()) {
      const h = new Hls({ capLevelToPlayerSize: true, startLevel: -1, abrEwmaDefaultEstimate: 4e6 });
      h.on(Hls.Events.ERROR, (_, d) => { if (d.fatal) { h.destroy(); el._hls = null; el.src = el.dataset.src; } });
      h.loadSource(url); h.attachMedia(el); el._hls = h;
    } else if (el.canPlayType("application/vnd.apple.mpegurl")) el.src = url;
    else el.src = el.dataset.src;
  }
  new MutationObserver((muts) => {
    for (const m of muts) {
      for (const n of m.addedNodes) if (n.nodeType === 1) (n.matches("video[data-hls]") ? [n] : n.querySelectorAll("video[data-hls]")).forEach(hlsOn);
      for (const n of m.removedNodes) if (n.nodeType === 1) (n.matches("video") ? [n] : n.querySelectorAll("video")).forEach((el) => { if (el._hls) { el._hls.destroy(); el._hls = null; } });
    }
  }).observe(document.documentElement, { childList: true, subtree: true });

  // player com som (vídeo do site, YouTube ou Vimeo)
  function playerHTML(v, t, controls) {
    if (v.platform === "file")
      return `<video ${vSrc(v, `#t=${t.toFixed(2)}`)} ${controls ? "controls" : ""} autoplay loop playsinline preload="auto" poster="${esc(v.poster || "")}"></video>`;
    const src = v.platform === "youtube"
      ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.id)}?rel=0&playsinline=1&autoplay=1&loop=1&playlist=${encodeURIComponent(v.id)}&start=${Math.floor(t)}`
      : `https://player.vimeo.com/video/${encodeURIComponent(v.id)}?title=0&byline=0&autoplay=1&loop=1#t=${Math.floor(t)}s`;
    return `<iframe src="${src}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="${esc(v.title || "")}"></iframe>`;
  }

  /* ---- grade: tudo tocando junto, sem som; clicar abre o vídeo sozinho, maior e com som ---- */
  const isGrid = (p) => p.view === "grid" && mainVideos(p).length > 1;
  const ytTime = new Map(); // janela do iframe -> segundos (o YouTube conta onde está)
  addEventListener("message", (e) => {
    if (typeof e.data !== "string" || !e.data.includes("infoDelivery")) return;
    try { const d = JSON.parse(e.data); if (d.info && typeof d.info.currentTime === "number") ytTime.set(e.source, d.info.currentTime); } catch (_) { /* outro iframe */ }
  });
  function rowsFor(p) {
    const n = mainVideos(p).length;
    if (p.rows && p.rows.length && p.rows.reduce((a, b) => a + b, 0) === n) return p.rows;
    const r = Math.ceil(n / 5), out = [];
    for (let i = 0, left = n; i < r; i++) { const k = Math.ceil(left / (r - i)); out.push(k); left -= k; }
    return out;
  }
  // proporção de cada vídeo (largura/altura): vídeo em pé fica em pé na grade
  const ratioOf = (v) => (v.w && v.h ? v.w / v.h : 16 / 9);
  // no celular a grade do computador fica minúscula: 2 por fileira (o 1º sozinho e maior se sobrar um), e a tela rola
  const phoneGrid = () => innerWidth <= 640;
  function rowsForPhone(vids) {
    const n = vids.length, out = [];
    let left = n;
    if (n % 2 && ratioOf(vids[0]) >= 1) { out.push(1); left--; }
    while (left > 0) { const k = Math.min(2, left); out.push(k); left -= k; }
    return out;
  }
  function buildGrid(box, p) {
    const vids = mainVideos(p);
    const phone = phoneGrid();
    const rows = phone ? rowsForPhone(vids) : rowsFor(p);
    box.classList.toggle("phone-grid", phone);
    const rowRatios = [];
    let k = 0;
    const tiles = [];
    const g = document.createElement("div");
    g.className = "vgrid";
    for (const count of rows) {
      const row = document.createElement("div");
      row.className = "vrow";
      let sum = 0;
      for (let j = 0; j < count; j++, k++) {
        const v = vids[k], t = document.createElement("button");
        const r = ratioOf(v); sum += r;
        t.className = "tile" + (r < 1 ? " tall" : ""); t.dataset.i = k;
        t.style.setProperty("--r", r.toFixed(4));
        t.setAttribute("aria-label", `${v.title || ""} — ${u("play")}`);
        if (v.platform === "file") t.innerHTML = `<video ${vSrc(v)} poster="${esc(v.poster || "")}" muted autoplay loop playsinline preload="metadata"></video>`;
        else {
          const src = v.platform === "youtube"
            ? ytSrc(v, `&autoplay=1&mute=1&controls=0&loop=1&playlist=${encodeURIComponent(v.id)}&enablejsapi=1&modestbranding=1&cc_load_policy=0&iv_load_policy=3`)
            : vmSrc(v, "&autoplay=1&muted=1&loop=1&background=1");
          t.innerHTML = `<iframe src="${src}" allow="autoplay; fullscreen" title="${esc(v.title || "")}" tabindex="-1"></iframe>`;
          const f = t.querySelector("iframe");
          f.addEventListener("load", () => { try { f.contentWindow.postMessage(JSON.stringify({ event: "listening", id: k }), "*"); } catch (_) { /* ok */ } });
        }
        t.insertAdjacentHTML("beforeend", `<span class="vid-title">${esc(v.title || "")}</span><span class="snd" aria-hidden="true">🔊</span>`);
        const vid = t.querySelector("video");
        if (vid) vid.addEventListener("loadedmetadata", () => { if (startOf(v)) vid.currentTime = startOf(v); }, { once: true });
        t.onclick = () => openSolo(vids, k2(t), t);
        row.appendChild(t); tiles.push(t);
      }
      rowRatios.push(sum);
      g.appendChild(row);
    }
    const k2 = (t) => +t.dataset.i;
    box.appendChild(g);
    // no celular só tocam os vídeos que estão na tela (economiza bateria e internet)
    if (phone && "IntersectionObserver" in window) {
      const io = new IntersectionObserver((es) => es.forEach((en) => {
        const v = en.target.querySelector("video");
        if (v) en.isIntersecting ? v.play().catch(() => {}) : v.pause();
      }), { root: box, threshold: 0.15 });
      tiles.forEach((t) => io.observe(t));
    }
    // a grade cabe inteira na tela: a largura sai da altura disponível
    // cada fileira tem altura = (largura - espaços) / soma das proporções; acha a largura em que tudo cabe na altura
    const fit = () => {
      if (phoneGrid() !== phone) return openProject(p, vState.node, vState.fromIndex); // girou o celular: monta de novo
      if (phone) { g.style.width = ""; return; } // largura da tela; a altura rola
      const W = Math.min(box.clientWidth * 0.96, 1180), Hh = box.clientHeight - 8, gap = 6;
      const sumInv = rowRatios.reduce((s, a) => s + 1 / a, 0);
      const gapTerm = rows.reduce((s, c, i) => s + (gap * (c - 1)) / rowRatios[i], 0);
      const w = Math.min(W, (Hh - gap * (rows.length - 1) + gapTerm) / sumInv);
      g.style.width = Math.max(240, w) + "px";
    };
    fit();
    vState.fit = fit;
  }
  function openSolo(vids, i, tile) {
    const v = vids[i];
    const tv = tile.querySelector("video"), tf = tile.querySelector("iframe");
    showSolo(v, tv ? tv.currentTime : (tf && ytTime.get(tf.contentWindow)) || startOf(v));
  }
  function showSolo(v, t) {
    track("video", { trabalho: vState && vState.project ? vState.project.slug : "making-of", video: v.title || v.src || v.id || "" });
    const old = viewer.querySelector(".solo"); if (old) old.remove();
    const s = document.createElement("div");
    s.className = "solo" + (ratioOf(v) < 1 ? " tall" : "");
    s.style.setProperty("--r", ratioOf(v).toFixed(4));
    s.innerHTML = `<div class="solo-back"></div><div class="solo-box"><div class="solo-bar"><span>${esc(v.title || "")}</span><button class="vw-x" aria-label="${u("close")}">×</button></div><div class="solo-media">${playerHTML(v, t, true)}</div></div>`;
    viewer.querySelector(".vw-inner").appendChild(s);
    const sv = s.querySelector("video");
    if (sv) {
      const seek = () => { if (Math.abs(sv.currentTime - t) > 0.5) sv.currentTime = t; sv.play().catch(() => {}); };
      if (sv.readyState >= 1) seek(); else sv.addEventListener("loadedmetadata", seek, { once: true });
    }
    const close = () => { if (sv) sv.pause(); s.remove(); };
    s.querySelector(".solo-back").onclick = close;
    s.querySelector(".vw-x").onclick = close;
  }

  // as coisas flutuam de leve e seguem o cursor bem menos que as palavras
  const wm = { x: innerWidth / 2, y: innerHeight / 2, sx: 0, sy: 0 };
  addEventListener("pointermove", (e) => { wm.x = e.clientX; wm.y = e.clientY; }, { passive: true });
  const vInner = viewer.querySelector(".vw-inner");
  function floatViewer(now) {
    if (viewer.classList.contains("is-scroll")) vStage.style.translate = "";
    else if (!viewer.hidden && !reduceMotion && innerWidth > 640) {
      const t = now / 1000;
      wm.sx += ((wm.x / innerWidth - 0.5) - wm.sx) * 0.03;
      wm.sy += ((wm.y / innerHeight - 0.5) - wm.sy) * 0.03;
      vStage.style.translate = `${(Math.sin(t * 0.45) * 3 + wm.sx * 10).toFixed(2)}px ${(Math.cos(t * 0.37) * 3 + wm.sy * 6).toFixed(2)}px`;
    }
    requestAnimationFrame(floatViewer);
  }
  requestAnimationFrame(floatViewer);

  addEventListener("keydown", (e) => {
    if (viewer.hidden) return;
    if (e.key === "ArrowRight" && vState && vState.cf) vState.cf.step(1);
    if (e.key === "ArrowLeft" && vState && vState.cf) vState.cf.step(-1);
    if (e.key === "Enter" && vState && vState.cf && document.activeElement === document.body) {
      const c = vState.cf.cards[vState.cf.index]; if (c) c.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    }
  });
  addEventListener("resize", () => { if (vState && vState.cf) vState.cf.repaint(); if (vState && vState.fit) vState.fit(); });

  // easter egg: digite "claude" (ou "claudia") em qualquer lugar do site
  let egg = "";
  addEventListener("keydown", (e) => {
    if (e.key.length !== 1 || /input|textarea/i.test(document.activeElement?.tagName || "")) return;
    egg = (egg + e.key.toLowerCase()).slice(-7);
    if (!/claude$|claudia$/.test(egg)) return;
    egg = "";
    const n = document.createElement("div");
    n.className = "egg";
    n.textContent = lang === "pt" ? "✦ feito a quatro mãos com a Cláudia (a.k.a. Claude) · obrigada! ✦" : "✦ made four-handed with Cláudia (a.k.a. Claude) · thank you! ✦";
    document.body.appendChild(n);
    setTimeout(() => n.classList.add("bye"), 3800);
    setTimeout(() => n.remove(), 4600);
  });

  document.getElementById("about-btn").addEventListener("click", () => {
    if (!about) return;
    track("sobre");
    stopMedia();
    showViewer();
    vState = { node: null, project: null };
    setHead(null, null);
    vCrumb.textContent = "";
    vStage.className = "vw-stage about";
    vStage.innerHTML = "";
    vInfo.innerHTML = `<h2 class="vi-title">${esc(about.title)}</h2><p class="vi-text">${esc((lang === "en" && about.text_en) || about.text).replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, (m) => `<a href="mailto:${m}">${m}</a>`)}</p>`;
  });


  /* ================= trocar idioma ================= */
  document.querySelectorAll(".lang button").forEach((b) =>
    b.addEventListener("click", () => {
      if (b.dataset.l === lang) return;
      lang = b.dataset.l;
      track("idioma", { idioma: lang });
      try { localStorage.setItem("site-lang", lang); } catch (e) { /* sem storage */ }
      setUIText();
      closeAll(true);
      for (const n of nodes) {
        n.el.textContent = L(n);
        n.el.setAttribute("aria-label", `${L1(n)} — ${n.projects.length} ${u("works")}`);
      }
      layout(); // as palavras mudam de tamanho: a nuvem se reacomoda
    })
  );
  setUIText();

  /* ================= modo edição ================= */
  if (EDIT) {
    document.body.classList.add("editing");
    const bar = document.createElement("div");
    bar.className = "editbar";
    bar.innerHTML = `<span class="em">Modo edição · arraste as palavras</span>
      <button data-a="link" class="toggle">🔗 Conectar linhas</button>
      <button data-a="phone">Editar versão celular</button>
      <button data-a="reset">Desfazer (recarregar)</button>
      <button data-a="save" class="primary">Salvar posições</button>`;
    document.body.appendChild(bar);
    const em = bar.querySelector(".em");
    let drag = null, dirty = false, linking = false;
    const linkBtn = bar.querySelector('[data-a="link"]');
    const markDirty = (t) => { dirty = true; em.textContent = t || "Alterações não salvas"; };
    const setLinking = (on) => {
      linking = on;
      linkBtn.classList.toggle("on", on);
      document.body.classList.toggle("linking", on);
      em.textContent = on ? "Puxe de uma palavra até outra · puxar de novo desfaz" : dirty ? "Alterações não salvas" : "Modo edição · arraste as palavras";
    };
    const refreshColors = (n) => {
      n.grad = gradOf(colorsOf(n));
      n.el.style.setProperty("--c", colorsOf(n)[0]);
      n.el.style.setProperty("--g", n.grad);
    };
    function toggleLink(a, b) {
      if (a === b) return;
      if (a.kind === "special" || b.kind === "special") return (em.textContent = `${L1(newNode)} não tem linhas — ele mostra os trabalhos mais recentes`);
      let on;
      if ((a.kind === "area") !== (b.kind === "area")) {
        // tag ↔ área: a tag passa a fazer parte da área (ou sai dela)
        const [t, ar] = a.kind === "area" ? [b, a] : [a, b];
        if (t.parents.includes(ar.id)) {
          t.parents = t.parents.filter((p) => p !== ar.id);
          ar.children = ar.children.filter((c) => c !== t.id);
          on = false;
        } else {
          t.parents.push(ar.id);
          ar.children.push(t.id);
          on = true;
        }
        refreshColors(t);
      } else {
        // tag ↔ tag, ou área ↔ área: um fio extra
        if ((a.related || []).includes(b.id) || (b.related || []).includes(a.id)) {
          a.related = (a.related || []).filter((r) => r !== b.id);
          b.related = (b.related || []).filter((r) => r !== a.id);
          on = false;
        } else {
          (a.related = a.related || []).push(b.id);
          on = true;
        }
      }
      buildLinks();
      const f = focus; focus = null; setFocus(f);
      markDirty(`${on ? "Ligado" : "Desligado"}: ${L1(a)} ↔ ${L1(b)} · não esqueça de salvar`);
    }
    cloud.addEventListener("pointerdown", (e) => {
      const el = e.target.closest(".word");
      if (!el) return;
      const n = byId[el.dataset.id];
      if (linking) {
        band = { n, x: e.clientX, y: e.clientY, target: null };
        el.setPointerCapture(e.pointerId);
        e.preventDefault();
        return;
      }
      drag = { n, ox: n.ax - e.clientX, oy: n.ay - e.clientY };
      el.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    cloud.addEventListener("pointermove", (e) => {
      if (band) {
        band.x = e.clientX;
        band.y = e.clientY;
        const over = document.elementFromPoint(e.clientX, e.clientY);
        const w = over && over.closest(".word");
        band.target = w && byId[w.dataset.id] !== band.n ? byId[w.dataset.id] : null;
        setFocus(band.target || band.n);
        return;
      }
      if (!drag) return;
      drag.n.ax = clamp(e.clientX + drag.ox, 0, W);
      drag.n.ay = clamp(e.clientY + drag.oy, 0, H);
      if (!dirty) markDirty();
    });
    const end = (e) => {
      if (band) {
        const from = band.n, to = band.target;
        band = null;
        if (to) toggleLink(from, to);
      }
      drag = null;
      // ao soltar fora da palavra, apaga o destaque (a captura do arraste esconde o "saiu da palavra")
      const over = e && document.elementFromPoint(e.clientX, e.clientY);
      if (!over || !over.closest(".word")) setFocus(null);
    };
    addEventListener("pointermove", (e) => {
      if (!drag && !band && focus && !e.target.closest(".word")) setFocus(null);
    });
    cloud.addEventListener("pointerup", end);
    cloud.addEventListener("pointercancel", end);
    addEventListener("beforeunload", (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });
    bar.addEventListener("click", async (e) => {
      const a = e.target.dataset.a;
      if (a === "link") return setLinking(!linking);
      if (a === "phone") window.open(location.pathname + "?edit", "celular", "width=400,height=820");
      if (a === "reset") { dirty = false; location.reload(); }
      if (a !== "save") return;
      const { padX, padTop, padBot, yk, mode } = lay;
      const pos = {};
      for (const n of nodes) {
        const x = (n.ax - padX) / (W - 2 * padX);
        const y = (n.ay - padTop) / (H - padTop - padBot) / yk;
        pos[n.id] = [+clamp(x, 0, 1).toFixed(3), +clamp(y, 0, 1).toFixed(3)];
      }
      try {
        const r = await fetch("/api/positions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode, pos, links: Object.fromEntries(nodes.filter((n) => n.kind !== "special").map((n) => [n.id, { parents: n.parents, related: n.related || [] }])) }) });
        if (!r.ok) throw new Error((await r.json()).error);
        dirty = false;
        em.textContent = `Salvo! ✦ (${mode === "h" ? "versão computador" : "versão celular"})`;
      } catch (err) {
        em.textContent = "Não consegui salvar — o site foi aberto pelo Abrir Site.command?";
      }
    });
  }

  /* ================= início ================= */
  await document.fonts.ready;
  layout();
  let rt;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(layout, 150); });
  t0 = performance.now();
  requestAnimationFrame(tick);
  setTimeout(() => document.body.classList.remove("intro"), reduceMotion ? 0 : 2200);
})();
