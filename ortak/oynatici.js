/* =========================================================
   Veri Yapıları 2 — ortak oynatıcı, çizim, simülatör ve quiz
   Bağımlılık: btree.js ve/veya rbtree.js bu dosyadan önce yüklenir.
   ========================================================= */
(function (g) {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs = {}, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  const h = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const esc = s => String(s).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  const reduceMotion = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------------- ortak SVG katmanları ---------------- */
  class BaseView {
    constructor(svg) {
      this.svg = svg; svg.innerHTML = "";
      const defs = el("defs", {}, svg);
      const mk = el("marker", { id: "arw" + (BaseView.n = (BaseView.n || 0) + 1), viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto-start-reverse" }, defs);
      el("path", { d: "M0,0 L10,5 L0,10 z", class: "arrowhead" }, mk);
      this.arrowId = mk.id;
      this.gEdges = el("g", { class: "edges" }, svg);
      this.gLinks = el("g", { class: "links" }, svg);
      this.gNodes = el("g", { class: "nodes" }, svg);
      this.nodes = new Map(); this.edges = new Map(); this.links = new Map();
      this.W = 300; this.H = 160;
    }
    setDur(ms) { this.svg.style.setProperty("--dur", (reduceMotion ? 0 : ms) + "ms"); }
    fit(frames) {
      /* Alt sınır: küçük ağaçlar tuvali doldurmak için aşırı büyümesin (düğümler okunur boyutta kalsın). */
      let W = 560, H = 230;
      for (const f of frames) { const L = this.layout(f); W = Math.max(W, L.w); H = Math.max(H, L.h); }
      this.W = W; this.H = H;
      const P = 26;
      this.svg.setAttribute("viewBox", `${-P} ${-P} ${W + 2 * P} ${H + 2 * P}`);
    }
    sync(map, layer, key, make, fresh) {
      let e = map.get(key);
      if (!e) { e = make(); layer.appendChild(e); map.set(key, e); fresh.add(key); }
      return e;
    }
    sweep(map, alive) {
      for (const [k, e] of map) if (!alive.has(k)) { map.delete(k); e.classList.add("gone"); setTimeout(() => e.remove(), 260); }
    }
    path(e, d, fresh) {
      if (fresh) { e.style.transition = "none"; e.style.d = `path("${d}")`; e.setAttribute("d", d); void e.getBoundingClientRect(); e.style.transition = ""; }
      else { e.style.d = `path("${d}")`; e.setAttribute("d", d); }
    }
    move(e, x, y, fresh) {
      const t = `translate(${x}px, ${y}px)`;
      if (fresh) { e.style.transition = "none"; e.style.transform = t; void e.getBoundingClientRect(); e.style.transition = ""; }
      else e.style.transform = t;
    }
  }

  /* ---------------- çok yollu ağaç (B, 2-3-4, B+) ---------------- */
  const CW = 36, NH = 34, LV = 84;
  class MultiView extends BaseView {
    constructor(svg, opts = {}) { super(svg); this.plus = !!opts.plus; this.label234 = !!opts.label234; svg.classList.add("mv"); }
    layout(frame) {
      const tree = frame.tree, out = [];
      if (!tree) return { nodes: out, w: 0, h: 0 };
      const measure = n => {
        n._w = Math.max(1, n.keys.length) * CW;
        if (n.leaf || !n.kids.length) return (n._span = n._w);
        let s = 0; n.kids.forEach((c, i) => { s += measure(c) + (i ? (c.leaf ? 16 : 34) : 0); });
        n._cs = s; return (n._span = Math.max(n._w, s));
      };
      const place = (n, left, d) => {
        n._x = left + n._span / 2; n._y = d * LV; out.push(n);
        if (n.leaf || !n.kids.length) return;
        let x = left + (n._span - n._cs) / 2;
        n.kids.forEach((c, i) => { if (i) x += c.leaf ? 16 : 34; place(c, x, d + 1); x += c._span; });
      };
      measure(tree); place(tree, 0, 0);
      const depth = Math.max(...out.map(n => n._y));
      return { nodes: out, w: tree._span, h: depth + NH };
    }
    render(frame) {
      const L = this.layout(frame), off = (this.W - L.w) / 2;
      const marks = frame.marks || { n: {}, k: {} }, aliveN = new Set(), aliveE = new Set(), aliveL = new Set(), fresh = new Set();
      const leaves = [];
      for (const n of L.nodes) {
        aliveN.add(n.id);
        const gEl = this.sync(this.nodes, this.gNodes, n.id, () => el("g", { class: "bn" }), fresh);
        const x = off + n._x - n._w / 2, y = n._y;
        gEl.setAttribute("class", "bn" + (n.leaf ? " leaf" : "") + (this.plus && n.leaf ? " data" : "") + (marks.n[n.id] ? " m-" + marks.n[n.id] : ""));
        gEl.innerHTML = "";
        el("rect", { class: "box", x: 0, y: 0, width: n._w, height: NH, rx: 9 }, gEl);
        const km = (marks.k && marks.k[n.id]) || {};
        n.keys.forEach((k, i) => {
          if (km[k]) el("rect", { class: "kh k-" + km[k], x: i * CW + 3, y: 3, width: CW - 6, height: NH - 6, rx: 6 }, gEl);
          if (i) el("line", { class: "sep", x1: i * CW, y1: 5, x2: i * CW, y2: NH - 5 }, gEl);
          const t = el("text", { x: i * CW + CW / 2, y: NH / 2 + 1, class: "kt" }, gEl); t.textContent = k;
        });
        if (!n.keys.length) { const t = el("text", { x: CW / 2, y: NH / 2 + 1, class: "kt empty" }, gEl); t.textContent = "∅"; }
        if (this.label234 && n.keys.length) { const t = el("text", { x: n._w / 2, y: -7, class: "tag234" }, gEl); t.textContent = (n.keys.length + 1) + "-düğüm"; }
        this.move(gEl, x, y, fresh.has(n.id));
        if (!n.leaf) {
          const len = n.keys.length;
          n.kids.forEach((c, i) => {
            const px = x + 6 + (len ? i * (n._w - 12) / len : (n._w - 12) / 2);
            const cx = off + c._x, d = `M${px},${y + NH} L${cx},${c._y}`;
            aliveE.add(c.id);
            const e = this.sync(this.edges, this.gEdges, c.id, () => el("path", { class: "edge" }), fresh);
            this.path(e, d, fresh.has(c.id));
          });
        } else leaves.push({ n, x });
      }
      if (this.plus) {
        leaves.sort((a, b) => a.x - b.x);
        for (let i = 0; i + 1 < leaves.length; i++) {
          const a = leaves[i], b = leaves[i + 1], key = "ln" + a.n.id, y = a.n._y + NH / 2;
          aliveL.add(key);
          const e = this.sync(this.links, this.gLinks, key, () => el("path", { class: "link", "marker-end": `url(#${this.arrowId})` }), fresh);
          this.path(e, `M${a.x + a.n._w + 2},${y} L${b.x - 3},${y}`, fresh.has(key));
        }
      }
      this.sweep(this.nodes, aliveN); this.sweep(this.edges, aliveE); this.sweep(this.links, aliveL);
    }
  }

  /* ---------------- kırmızı-siyah (ikili) ağaç ---------------- */
  const R = 18, RLV = 66;
  class RBView extends BaseView {
    constructor(svg, opts = {}) { super(svg); this.nil = !!opts.nil; svg.classList.add("rbv"); }
    layout(frame) {
      const out = []; let cur = 0, depth = 0;
      const walk = (n, d, parent, side) => {
        if (!n) {
          if (this.nil && parent) { const w = 22; out.push({ nil: true, id: `nil-${parent.id}-${side}`, x: cur + w / 2, y: d * RLV - 8, pid: parent.id, side }); cur += w + 6; depth = Math.max(depth, d); }
          return;
        }
        walk(n.l, d + 1, n, "l");
        const me = { id: n.id, key: n.key, c: n.c, x: cur + R, y: d * RLV, pid: parent ? parent.id : null, side };
        out.push(me); cur += 2 * R + 10; depth = Math.max(depth, d);
        walk(n.r, d + 1, n, "r");
      };
      walk(frame.tree, 0, null, null);
      return { nodes: out, w: Math.max(0, cur - 10), h: depth * RLV + 2 * R };
    }
    render(frame) {
      const L = this.layout(frame), off = (this.W - L.w) / 2, marks = frame.marks || { n: {} };
      const pos = new Map(L.nodes.map(n => [n.id, n])), aliveN = new Set(), aliveE = new Set(), fresh = new Set();
      for (const n of L.nodes) {
        aliveN.add(n.id);
        const x = off + n.x, y = n.y + R;
        const gEl = this.sync(this.nodes, this.gNodes, n.id, () => el("g", { class: "rn" }), fresh);
        gEl.innerHTML = "";
        if (n.nil) {
          gEl.setAttribute("class", "rn nil");
          el("rect", { x: -11, y: -7, width: 22, height: 14, rx: 3 }, gEl);
          const t = el("text", { y: 1 }, gEl); t.textContent = "NIL";
        } else {
          const m = marks.n[n.id];
          gEl.setAttribute("class", "rn " + (n.c === "R" ? "red" : "black") + (m ? " m-" + m : ""));
          if (m) el("circle", { class: "ring", r: R + 5 }, gEl);
          el("circle", { class: "body", r: R }, gEl);
          const t = el("text", { y: 1 }, gEl); t.textContent = n.key;
          if (marks.db === n.id) { el("circle", { class: "db", r: R + 4 }, gEl); el("circle", { class: "db", r: R + 8 }, gEl); }
        }
        this.move(gEl, x, y, fresh.has(n.id));
        if (n.pid) {
          const p = pos.get(n.pid), d = `M${off + p.x},${p.y + R} L${x},${y}`;
          aliveE.add(n.id);
          const e = this.sync(this.edges, this.gEdges, n.id, () => el("path", { class: "edge" }), fresh);
          this.path(e, d, fresh.has(n.id));
        }
      }
      // NIL çizilmiyorsa çift siyah NIL'i ebeveynin altında hayalet olarak göster
      const ghostKey = "dbghost";
      if (marks.dbNil && !this.nil) {
        const p = pos.get(marks.dbNil[0]);
        if (p) {
          aliveN.add(ghostKey);
          const gEl = this.sync(this.nodes, this.gNodes, ghostKey, () => el("g", { class: "rn nil dbnil" }), fresh);
          gEl.innerHTML = "";
          el("rect", { x: -13, y: -8, width: 26, height: 16, rx: 3 }, gEl);
          const t = el("text", { y: 1 }, gEl); t.textContent = "NIL";
          el("rect", { class: "db", x: -17, y: -12, width: 34, height: 24, rx: 5 }, gEl);
          const x = off + p.x + (marks.dbNil[1] === "l" ? -30 : 30), y = p.y + R + RLV - 10;
          this.move(gEl, x, y, fresh.has(ghostKey));
        }
      } else if (marks.dbNil && this.nil) {
        const ge = this.nodes.get(`nil-${marks.dbNil[0]}-${marks.dbNil[1]}`);
        if (ge) { ge.classList.add("dbnil"); el("rect", { class: "db", x: -15, y: -11, width: 30, height: 22, rx: 5 }, ge); }
      }
      this.sweep(this.nodes, aliveN); this.sweep(this.edges, aliveE);
    }
  }

  /* ---------------- oynatıcı ---------------- */
  const ICON = { play: "▶ Oynat", pause: "❚❚ Duraklat", again: "↻ Tekrar" };
  class Player {
    /* opts: view ("multi"|"rb"), plus, nil, label234, factory, steps, speed, onFrame, minH */
    constructor(root, opts) {
      this.o = Object.assign({ speed: 1 }, opts);
      root.classList.add("player");
      root.innerHTML = `
        <div class="pl-body${this.o.steps ? " with-steps" : ""}">
          <div class="pl-main"><svg class="board" role="img" aria-label="${esc(this.o.label || "Ağaç animasyonu")}" preserveAspectRatio="xMidYMid meet"></svg><div class="msg" aria-live="polite"></div></div>
          ${this.o.steps ? '<ol class="steps"></ol>' : ""}
        </div>
        <div class="ctrl">
          <button class="btn sm ghost" data-a="prev" aria-label="Önceki adım">◀</button>
          <button class="btn sm primary" data-a="play">${ICON.play}</button>
          <button class="btn sm ghost" data-a="next" aria-label="Sonraki adım">▶|</button>
          <button class="btn sm ghost" data-a="reset" aria-label="Baştan başlat">↺</button>
          <label class="speed-l">Hız <input type="range" min="0.4" max="3" step="0.1" value="${this.o.speed}" aria-label="Animasyon hızı"></label>
          <span class="counter"></span>
        </div>`;
      this.root = root; this.svg = $(".board", root); this.msg = $(".msg", root); this.list = $(".steps", root);
      this.btnPlay = $('[data-a="play"]', root); this.counter = $(".counter", root); this.speedIn = $(".speed-l input", root);
      if (this.o.minH) this.svg.style.minHeight = this.o.minH + "px";
      this.view = this.o.view === "rb" ? new RBView(this.svg, this.o) : new MultiView(this.svg, this.o);
      this.frames = []; this.i = 0; this.timer = null;
      root.querySelectorAll("[data-a]").forEach(b => b.addEventListener("click", () => this.act(b.dataset.a)));
      this.speedIn.addEventListener("input", () => { this.view.setDur(this.dur()); if (this.timer) { this.stop(); this.play(); } });
      if (this.list) this.list.addEventListener("click", e => { const li = e.target.closest("li"); if (li) { this.stop(); this.go(+li.dataset.j); } });
      this.view.setDur(this.dur());
      if (this.o.factory) this.reload(false);
    }
    speed() { return +this.speedIn.value; }
    dur() { return 520 / this.speed(); }
    delay() { return 1250 / this.speed(); }
    reload(play) { this.load(this.o.factory(), play); }
    load(frames, play) {
      this.stop(); this.frames = frames.length ? frames : [{ tree: null, msg: "Boş ağaç.", marks: {} }];
      this.view.fit(this.frames);
      if (this.list) this.list.innerHTML = this.frames.map((f, j) => `<li data-j="${j}" class="${f.tag === "op" ? "op" : ""}">${f.msg}</li>`).join("");
      this.go(0);
      if (play) this.play();
    }
    go(i) {
      this.i = Math.max(0, Math.min(i, this.frames.length - 1));
      const f = this.frames[this.i];
      this.view.render(f);
      this.msg.innerHTML = f.msg;
      this.counter.textContent = `Adım ${this.i + 1} / ${this.frames.length}`;
      if (this.list) {
        this.list.querySelectorAll("li").forEach((li, j) => li.classList.toggle("on", j === this.i));
        const on = this.list.children[this.i];
        if (on) this.list.scrollTop = on.offsetTop - this.list.clientHeight / 2 + on.clientHeight / 2;
      }
      if (this.o.onFrame) this.o.onFrame(f, this);
      this.syncBtn();
    }
    syncBtn() { this.btnPlay.textContent = this.timer ? ICON.pause : this.i >= this.frames.length - 1 && this.frames.length > 1 ? ICON.again : ICON.play; }
    play() {
      if (this.i >= this.frames.length - 1) this.go(0);
      this.timer = setInterval(() => {
        if (this.i >= this.frames.length - 1) { this.stop(); if (this.onEnd) this.onEnd(); return; }
        this.go(this.i + 1);
      }, this.delay());
      this.syncBtn();
    }
    stop() { clearInterval(this.timer); this.timer = null; this.syncBtn(); }
    act(a) {
      if (a === "play") this.timer ? this.stop() : this.play();
      else if (a === "next") { this.stop(); this.go(this.i + 1); }
      else if (a === "prev") { this.stop(); this.go(this.i - 1); }
      else if (a === "reset") { this.stop(); if (this.o.factory) this.reload(false); else this.go(0); }
    }
  }

  /* Tek karelik, kontrolsüz çizim (kartlardaki küçük şemalar için). */
  function staticTree(svgEl, frame, opts = {}) {
    const v = opts.view === "rb" ? new RBView(svgEl, opts) : new MultiView(svgEl, opts);
    v.setDur(0); v.fit([frame]); v.render(frame);
    return v;
  }

  /* ---------------- simülatör ---------------- */
  const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
  function parseKey(raw) {
    raw = String(raw).trim();
    if (/^[a-z]$/i.test(raw)) return raw.toUpperCase();
    if (/^-?\d{1,3}$/.test(raw)) return Number(raw);
    return null;
  }
  const kindOf = k => (typeof k === "string" ? "harf" : "sayı");

  /* cfg: type "btree"|"rb", plus, orders [..], order, topDownOpt, nilOpt, view234Opt */
  function Simulator(root, cfg) {
    const isB = cfg.type === "btree";
    const orderSel = isB && cfg.orders ? `<label class="opt">Derece (m) <select class="s-order">${cfg.orders.map(o => `<option value="${o}"${o === cfg.order ? " selected" : ""}>${o}</option>`).join("")}</select></label>` : "";
    root.classList.add("sim");
    root.innerHTML = `
      <div class="sim-bar">
        <input class="s-key" type="text" maxlength="4" autocomplete="off" spellcheck="false" placeholder="Sayı ya da harf (42, K)" aria-label="Anahtar: sayı ya da harf">
        <button class="btn sm primary" data-op="insert">＋ Ekle</button>
        <button class="btn sm teal" data-op="search">⌕ Ara</button>
        <button class="btn sm danger" data-op="remove">✕ Sil</button>
        ${cfg.plus ? '<input class="s-key2" type="text" maxlength="4" autocomplete="off" placeholder="bitiş" aria-label="Aralık bitişi"><button class="btn sm amber" data-op="range">⇢ Aralık</button>' : ""}
        <span class="grow"></span>
        <button class="btn sm ghost s-rand">Rastgele 5</button>
        <button class="btn sm ghost s-seq">Sıralı 1–12</button>
        <button class="btn sm ghost s-alpha">Harfler A–L</button>
        <button class="btn sm ghost s-clear">Temizle</button>
      </div>
      <div class="sim-opts">
        ${orderSel}
        ${cfg.topDownOpt ? '<label class="opt"><input type="checkbox" class="s-td" checked> Yukarıdan aşağı bölme</label>' : ""}
        ${cfg.nilOpt ? '<label class="opt"><input type="checkbox" class="s-nil"> NIL yaprakları göster</label>' : ""}
        ${cfg.view234Opt ? '<label class="opt"><input type="checkbox" class="s-234"> 2-3-4 karşılığını göster</label>' : ""}
        <label class="opt"><input type="checkbox" class="s-step"> Adım adım (otomatik oynatma)</label>
        <span class="hint">Enter: ekle · Shift+Enter: sil</span>
      </div>
      <div class="sim-body">
        <div class="sim-main"><div class="s-player"></div>${cfg.view234Opt ? '<div class="s-234box" hidden><div class="box-title">Eşdeğer 2-3-4 ağacı</div><svg class="board small" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Eşdeğer 2-3-4 ağacı"></svg></div>' : ""}</div>
        <aside class="sim-side">
          <div class="stats"></div>
          <div class="side-title">İşlem geçmişi</div>
          <ol class="log"></ol>
        </aside>
      </div>`;
    const q = s => root.querySelector(s);
    const input = q(".s-key"), log = q(".log"), stats = q(".stats");
    let order = cfg.order || 4;
    const make = () => isB ? new BTree({ order, plus: cfg.plus, topDown: cfg.topDownOpt ? q(".s-td").checked : false }) : new RBTree();
    let tree = make();
    const playerEl = q(".s-player");
    let player;
    const mountPlayer = () => {
      player = new Player(playerEl, { view: isB ? "multi" : "rb", plus: cfg.plus, nil: cfg.nilOpt && q(".s-nil").checked, steps: false, minH: 300, speed: 1.4, label: "Simülatör ağacı",
        onFrame: f => { if (view234 && !q(".s-234box").hidden && f.tag === "done") renderAux(); } });
    };
    let view234 = null;
    const renderAux = () => {
      if (!view234) view234 = new MultiView(q(".s-234box svg"), { label234: true });
      const fr = { tree: g.rbTo234(tree.snap()), marks: { n: {}, k: {} } };
      view234.setDur(0); view234.fit([fr]); view234.render(fr);
    };
    mountPlayer();
    const say = html => { player.msg.innerHTML = html; };
    const addLog = html => { const li = document.createElement("li"); li.innerHTML = html; log.prepend(li); while (log.children.length > 40) log.lastChild.remove(); };
    const showStats = () => {
      const items = isB
        ? [["anahtar", tree.count()], ["düğüm", tree.nodes()], ["yükseklik", tree.height()], ["bölünme", tree.stats.splits], ["birleştirme", tree.stats.merges], ["ödünç", tree.stats.borrows]]
        : [["düğüm", tree.count()], ["yükseklik", tree.height()], ["siyah yük.", tree.blackHeight()], ["döndürme", tree.stats.rotations], ["renk değ.", tree.stats.recolors]];
      stats.innerHTML = items.map(([l, v]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join("");
      if (view234 && !q(".s-234box").hidden) renderAux();
    };
    const firstKey = () => { const ks = tree.keys(); return ks.length ? ks[0] : null; };
    const bad = m => { input.classList.remove("shake"); void input.offsetWidth; input.classList.add("shake"); say(m); };
    const LIMIT = 45;
    function run(op) {
      const key = parseKey(input.value);
      if (key === null) return bad("Lütfen −999 ile 999 arasında bir <b>tam sayı</b> ya da tek bir <b>harf</b> (A–Z) girin.");
      const fk = firstKey();
      if (fk !== null && kindOf(fk) !== kindOf(key)) return bad(`Bu ağaçta <b>${kindOf(fk)}</b> anahtarlar var; ${kindOf(key)} ile karşılaştırılamaz. Önce <b>Temizle</b>'ye basın.`);
      if (op === "insert" && !tree.has(key) && tree.count() >= LIMIT) return bad(`Okunabilirlik için en fazla ${LIMIT} anahtar ekleyebilirsiniz.`);
      let res;
      if (op === "range") {
        const k2 = parseKey(q(".s-key2").value);
        if (k2 === null || kindOf(k2) !== kindOf(key)) return bad("Aralık için ikinci kutuya aynı türde bir bitiş değeri yazın.");
        const [a, b] = key <= k2 ? [key, k2] : [k2, key];
        res = tree.range(a, b);
        addLog(`<b>Aralık(${a}…${b})</b>: ${res.length ? res.join(", ") : "boş"}`);
      } else {
        res = tree[op](key);
        const name = { insert: "Ekle", search: "Ara", remove: "Sil" }[op];
        const out = op === "insert" ? (res ? "eklendi" : "zaten vardı") : op === "search" ? (res ? "bulundu" : "yok") : (res ? "silindi" : "yoktu");
        addLog(`<b>${name}(${key})</b>: ${out}`);
      }
      player.load(tree.take(), !q(".s-step").checked);
      showStats();
      input.select();
    }
    root.querySelectorAll("[data-op]").forEach(b => b.addEventListener("click", () => run(b.dataset.op)));
    input.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); run(e.shiftKey ? "remove" : "insert"); } });
    const rebuild = (keys, msg, logMsg) => {
      tree = make(); tree.rec = false; keys.forEach(k => tree.insert(k)); tree.rec = true;
      if (isB) tree.stats = { splits: 0, merges: 0, borrows: 0 }; else tree.stats = { rotations: 0, recolors: 0 };
      tree.emit(msg, isB ? g.bmk() : { n: {} }, "done");
      player.load(tree.take(), false); showStats(); if (logMsg) addLog(logMsg);
    };
    q(".s-rand").addEventListener("click", () => {
      const letters = typeof firstKey() === "string", added = [];
      tree.rec = false;
      for (let tries = 0; added.length < 5 && tries < 200 && tree.count() < LIMIT; tries++) {
        const k = letters ? LETTERS[Math.floor(Math.random() * 26)] : 1 + Math.floor(Math.random() * 99);
        if (!tree.has(k)) { tree.insert(k); added.push(k); }
      }
      tree.rec = true; tree.emit(`Rastgele eklendi (animasyonsuz): <b>${added.join(", ") || "—"}</b>.`, isB ? g.bmk() : { n: {} }, "done");
      player.load(tree.take(), false); showStats(); addLog(`<b>Rastgele</b>: ${added.join(", ")}`);
    });
    q(".s-seq").addEventListener("click", () => rebuild(Array.from({ length: 12 }, (_, i) => i + 1), "1–12 sırayla eklendi. Sıralı eklemede bile ağacın dengeli kaldığına dikkat edin.", "<b>Sıralı 1–12</b>"));
    q(".s-alpha").addEventListener("click", () => rebuild(LETTERS.slice(0, 12), "A–L harfleri sırayla eklendi. Harfler alfabe sırasıyla karşılaştırılır.", "<b>Harfler A–L</b>"));
    q(".s-clear").addEventListener("click", () => rebuild([], "Ağaç temizlendi. Bir anahtar yazıp <b>Ekle</b>'ye basın.", "<b>Temizle</b>"));
    const keepKeys = msg => rebuild(tree.keys(), msg);
    if (q(".s-order")) q(".s-order").addEventListener("change", e => { order = +e.target.value; keepKeys(`Derece m = ${order} oldu: düğüm başına en fazla <b>${order - 1}</b>, (kök dışında) en az <b>${Math.ceil(order / 2) - 1}</b> anahtar. Mevcut anahtarlarla ağaç yeniden kuruldu.`); });
    if (q(".s-td")) q(".s-td").addEventListener("change", e => keepKeys(e.target.checked ? "Yukarıdan aşağı bölme: inerken karşılaşılan her 4-düğüm önceden bölünür." : "Aşağıdan yukarı bölme: önce yaprağa eklenir, taşma olursa yukarı doğru bölünür."));
    if (q(".s-nil")) q(".s-nil").addEventListener("change", () => { const fr = player.frames, i = player.i; mountPlayer(); player.load(fr, false); player.go(i); });
    if (q(".s-234")) q(".s-234").addEventListener("change", e => { q(".s-234box").hidden = !e.target.checked; if (e.target.checked) renderAux(); });
    rebuild(cfg.start || [], cfg.startMsg || "Hazır. Bir anahtar yazıp <b>Ekle</b>'ye basın.");
  }

  /* ---------------- quiz ---------------- */
  function quiz(root, items) {
    root.classList.add("quiz");
    let score = 0, answered = 0;
    root.innerHTML = items.map((it, qi) => `
      <div class="q card" data-q="${qi}">
        <p class="q-text"><b>${qi + 1}.</b> ${it.q}</p>
        <div class="q-opts">${it.opts.map((o, oi) => `<button class="q-opt" data-o="${oi}">${o}</button>`).join("")}</div>
        <p class="q-why" hidden></p>
      </div>`).join("") + `<div class="q-score" aria-live="polite"></div>`;
    root.querySelectorAll(".q").forEach(card => {
      const it = items[+card.dataset.q];
      card.querySelectorAll(".q-opt").forEach(b => b.addEventListener("click", () => {
        if (card.classList.contains("done")) return;
        card.classList.add("done"); answered++;
        const ok = +b.dataset.o === it.a; if (ok) score++;
        b.classList.add(ok ? "right" : "wrong");
        card.querySelectorAll(".q-opt")[it.a].classList.add("right");
        const why = card.querySelector(".q-why"); why.hidden = false; why.innerHTML = (ok ? "✔ Doğru. " : "✘ Yanlış. ") + it.why;
        root.querySelector(".q-score").textContent = `Puan: ${score} / ${answered}${answered === items.length ? " — tamamlandı!" : ""}`;
      }));
    });
  }

  /* ---------------- sayfa: menü vurgusu ---------------- */
  function scrollspy() {
    const links = [...document.querySelectorAll('.nav-links a[href^="#"]')];
    if (!links.length || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) links.forEach(a => a.classList.toggle("active", a.getAttribute("href") === "#" + e.target.id));
    }), { rootMargin: "-40% 0px -55% 0px" });
    document.querySelectorAll("main section[id]").forEach(s => io.observe(s));
  }

  /* Kahraman alanı: rastgele işlemlerle sürekli oynayan küçük demo. */
  function heroLoop(elm, make, opts, pick) {
    const p = new Player(elm, Object.assign({ speed: 1.6, minH: 220 }, opts));
    elm.classList.add("hero-player");
    let t = make();
    const next = () => {
      const op = pick(t);
      if (!op) { t = make(); return next(); }
      t[op[0]](op[1]);
      p.load(t.take().filter(f => f.tag !== "op"), true);
    };
    p.onEnd = () => setTimeout(next, 1300);
    setTimeout(next, 700);
    return p;
  }

  /* Senaryo: sessizce kur (build, sonra pre ile sil), ardından ops adımlarını kaydet.
     ops öğeleri: ["insert", k] · ["remove", k] · ["search", k] · ["range", a, b] · ["note", "metin"] */
  function scenario(cfg) {
    return () => {
      const rb = cfg.type === "rb";
      const t = rb ? new RBTree() : new BTree(cfg.opts || {});
      const none = () => (rb ? { n: {} } : g.bmk());
      t.rec = false;
      (cfg.build || []).forEach(k => t.insert(k));
      (cfg.pre || []).forEach(k => t.remove(k));
      t.rec = true;
      t.stats = rb ? { rotations: 0, recolors: 0 } : { splits: 0, merges: 0, borrows: 0 };
      if (cfg.intro) t.emit(cfg.intro, none(), "op");
      for (const op of cfg.ops || []) {
        if (op[0] === "note") t.emit(op[1], none(), "op");
        else t[op[0]](...op.slice(1));
      }
      if (cfg.outro) t.emit(cfg.outro, none(), "done");
      return t.take();
    };
  }
  /* Bir .example kartının içindeki .player öğesine adım listeli oynatıcı bağlar. */
  function example(id, cfg) {
    const card = document.getElementById(id);
    if (!card) return null;
    const el = card.querySelector(".player");
    return new Player(el, Object.assign({
      view: cfg.type === "rb" ? "rb" : "multi", plus: cfg.opts && cfg.opts.plus, nil: cfg.nil,
      steps: true, minH: cfg.minH || 260, label: card.querySelector("h3") ? card.querySelector("h3").textContent : "Örnek",
      factory: scenario(cfg)
    }, cfg.player || {}));
  }

  g.VY = { Player, MultiView, RBView, staticTree, Simulator, quiz, scrollspy, heroLoop, parseKey, h, scenario, example };
})(window);
