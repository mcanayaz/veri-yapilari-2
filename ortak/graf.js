/* =========================================================
   Graf motoru: graf tanımı, algoritmalar (kare üreticileri),
   SVG görünümü, adım adım oynatıcı ve deneme alanı.
   Her algoritma, animasyon karelerinden oluşan bir dizi döndürür:
   { msg, tag, n: {düğüm: sınıf}, e: {kenar: sınıf}, col: {düğüm: renk},
     lab: {düğüm: etiket}, ew: {kenar: ağırlık metni}, aux: html, g: graf }
   ========================================================= */
(function (g) {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const INF = Infinity;
  const R = 20, S = 70;
  const PAL = ["#ef4444", "#3b82f6", "#22c55e", "#f59e0b", "#a855f7", "#06b6d4", "#ec4899", "#84cc16"];
  const CNAME = ["kırmızı", "mavi", "yeşil", "turuncu", "mor", "camgöbeği", "pembe", "açık yeşil"];
  const fmt = x => x === INF ? "∞" : x === -INF ? "−∞" : String(x).replace("-", "−");
  const el = (t, a, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
  const byId = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

  /* ---------------- Graf tanımı ----------------
     GR.graph({ nodes: "A 0 1, B 2 0", edges: "A B 4, B C 2", directed: false })
     Koordinatlar ızgara birimidir (1 birim = 70 px). Ağırlık yazılmazsa graf ağırlıksızdır. */
  function graph(spec) {
    const nodes = spec.nodes.split(",").map(s => s.trim().split(/\s+/)).map(([id, x, y]) => ({ id, x: +x * S, y: +y * S }));
    const raw = (spec.edges || "").split(",").map(s => s.trim()).filter(Boolean).map(s => s.split(/\s+/));
    const edges = raw.map(([u, v, w]) => ({ u, v, w: w === undefined ? 1 : +w }));
    return { nodes, edges, directed: !!spec.directed, weighted: spec.weighted !== undefined ? spec.weighted : raw.some(p => p.length > 2) };
  }
  const clone = G => ({ nodes: G.nodes.map(n => ({ ...n })), edges: G.edges.map(e => ({ ...e })), directed: G.directed, weighted: G.weighted });
  const ekey = (G, u, v) => (G.directed ? u + ">" + v : u < v ? u + "-" + v : v + "-" + u);
  const ids = G => G.nodes.map(n => n.id);
  function adj(G) {
    const A = {};
    G.nodes.forEach(n => (A[n.id] = []));
    for (const e of G.edges) {
      const k = ekey(G, e.u, e.v);
      A[e.u].push({ v: e.v, w: e.w, k });
      if (!G.directed) A[e.v].push({ v: e.u, w: e.w, k });
    }
    for (const id in A) A[id].sort((a, b) => byId(a.v, b.v));
    return A;
  }
  const edgeName = (G, u, v) => `${u}${G.directed ? "→" : "–"}${v}`;
  /* Türkçe ek uyumu: harf adları (A "a", B "be", X "iks"…) ve tur sayıları için */
  const LV = { A: "a", K: "a", I: "ı", O: "o", U: "u", X: "i", Q: "u", Ö: "ö", Ü: "ü" };
  const NUMLOC = ["da", "de", "de", "te", "te", "te", "da", "de", "de", "da"];
  function ek(id, t) {
    const s = String(id);
    if (t === "loc") return s + "'" + (s.length > 1 && s.endsWith("0") ? "da" : NUMLOC[+s.slice(-1)]);
    const c = s.slice(-1).toUpperCase(), v = LV[c] || "e", cons = c === "X", back = "aıou".includes(v);
    if (t === "dat") return s + "'" + (cons ? "" : "y") + (back ? "a" : "e");
    if (t === "abl") return s + "'" + (cons ? "t" : "d") + (back ? "an" : "en");
    const gv = { a: "ı", ı: "ı", e: "i", i: "i", o: "u", u: "u", ö: "ü", ü: "ü" }[v];
    return s + "'" + (cons ? "" : "n") + gv + "n";
  }

  /* ---------------- Kayıt ---------------- */
  class Rec {
    constructor(G) { this.G = G; this.frames = []; this.n = {}; this.e = {}; this.col = {}; this.lab = {}; this.ew = null; this.aux = ""; this.g = null; }
    emit(msg, tag, x = {}) {
      this.frames.push({
        msg, tag, n: { ...this.n, ...(x.n || {}) }, e: { ...this.e, ...(x.e || {}) }, col: { ...this.col },
        lab: { ...this.lab, ...(x.lab || {}) }, ew: this.ew ? { ...this.ew } : null, aux: x.aux !== undefined ? x.aux : this.aux, g: this.g
      });
    }
  }

  /* ---------------- Yan panel HTML yardımcıları ---------------- */
  const chips = (title, arr, cls = "") =>
    `<div class="chips ${cls}"><b>${title}</b>${arr.length ? arr.map((x, i) => `<span class="${i === 0 ? "first" : ""}">${x}</span>`).join("") : "<i>boş</i>"}</div>`;
  /* rows: [{ name, vals: {id: değer}, cls: {id: sınıf} }] */
  function vtable(cols, rows) {
    return `<div class="tw"><table class="gtab"><tr><th></th>${cols.map(c => `<th>${c}</th>`).join("")}</tr>` +
      rows.map(r => `<tr><th>${r.name}</th>${cols.map(c => `<td class="${(r.cls && r.cls[c]) || ""}">${r.vals[c] === undefined ? "–" : r.vals[c]}</td>`).join("")}</tr>`).join("") + "</table></div>";
  }
  /* M[i][j]; hi: hücre listesi "i,j" → sınıf */
  function matrix(I, M, hi = {}, title = "") {
    return `<div class="tw">${title ? `<div class="mt">${title}</div>` : ""}<table class="gtab mat"><tr><th></th>${I.map(c => `<th>${c}</th>`).join("")}</tr>` +
      I.map(i => `<tr><th>${i}</th>${I.map(j => `<td class="${hi[i + "," + j] || ""}">${M[i][j] === undefined ? "" : fmt(M[i][j])}</td>`).join("")}</tr>`).join("") + "</table></div>";
  }

  /* =========================================================
     ALGORİTMALAR
     ========================================================= */

  /* --- Gösterim: komşuluk matrisi ve listesi --- */
  function representation(G) {
    const r = new Rec(G), I = ids(G), M = {}, L = {}, deg = {}, ind = {};
    I.forEach(i => { M[i] = {}; L[i] = []; deg[i] = 0; ind[i] = 0; I.forEach(j => (M[i][j] = 0)); });
    const draw = (hi = {}, hu = null) => matrix(I, M, hi, "Komşuluk matrisi") +
      `<div class="adjl"><div class="mt">Komşuluk listesi</div>${I.map(u => `<div class="${u === hu ? "hi" : ""}"><b>${u}</b><span class="arr">→</span>${L[u].length ? L[u].map(x => `<span class="it">${x}</span>`).join("") : "<i>∅</i>"}</div>`).join("")}</div>`;
    r.aux = draw();
    r.emit(`${G.directed ? "Yönlü" : "Yönsüz"}${G.weighted ? ", ağırlıklı" : ""} bir graf: ${I.length} düğüm, ${G.edges.length} kenar. Matris ${I.length}×${I.length} sıfırla, listeler boş başlar.`, "op");
    for (const e of G.edges) {
      const k = ekey(G, e.u, e.v), val = G.weighted ? e.w : 1;
      M[e.u][e.v] = val; L[e.u].push(G.weighted ? `${e.v}(${fmt(e.w)})` : e.v); deg[e.u]++; ind[e.v]++;
      const hi = { [e.u + "," + e.v]: "upd" };
      if (!G.directed) { M[e.v][e.u] = val; L[e.v].push(G.weighted ? `${e.u}(${fmt(e.w)})` : e.u); deg[e.v]++; hi[e.v + "," + e.u] = "upd"; }
      r.e[k] = "try";
      r.aux = draw(hi, e.u);
      r.emit(G.directed
        ? `<b>${e.u}→${e.v}</b>${G.weighted ? ` (ağırlık ${fmt(e.w)})` : ""}: yalnızca M[${e.u}][${e.v}] = ${val}. ${e.u} listesine ${e.v} eklendi. Matris simetrik olmaz.`
        : `<b>${e.u}–${e.v}</b>${G.weighted ? ` (ağırlık ${fmt(e.w)})` : ""}: M[${e.u}][${e.v}] = M[${e.v}][${e.u}] = ${val}. Yönsüz olduğu için kenar iki listeye de yazılır.`);
      r.e[k] = "tree";
    }
    I.forEach(i => (r.lab[i] = G.directed ? `${ind[i]}↓ ${deg[i]}↑` : `d=${deg[i]}`));
    r.aux = draw();
    const sum = I.reduce((s, i) => s + deg[i], 0);
    r.emit(G.directed
      ? `Bitti. Etiketler <b>giriş↓ / çıkış↑ derecesi</b>dir. Çıkış dereceleri toplamı = kenar sayısı = ${sum}. Matris ${I.length * I.length} hücre, listeler toplam ${G.edges.length} öğe tutuyor.`
      : `Bitti. Etiketler düğüm <b>derecesi</b>dir. Dereceler toplamı ${sum} = 2 × ${G.edges.length} kenar (el sıkışma lemması). Matris ${I.length * I.length} hücre, listeler toplam ${2 * G.edges.length} öğe tutuyor.`, "done");
    return r.frames;
  }

  /* --- BFS --- */
  function bfs(G, { start }) {
    const r = new Rec(G), A = adj(G), dist = {}, par = {}, Q = [start], order = [];
    ids(G).forEach(v => (r.lab[v] = "∞"));
    dist[start] = 0; r.lab[start] = "0"; r.n[start] = "queue";
    const aux = () => chips("Kuyruk (ön → arka)", Q) + chips("Ziyaret sırası", order, "soft");
    r.aux = aux();
    r.emit(`<b>BFS(${start})</b>: ${start} kuyruğa eklenir ve mesafesi 0 olur. Diğer düğümlerin mesafesi henüz ∞.`, "op");
    while (Q.length) {
      const u = Q.shift(); order.push(u); r.n[u] = "cur"; r.aux = aux();
      r.emit(`Kuyruğun önündeki <b>${u}</b> çıkarıldı (seviye ${dist[u]}). Komşuları alfabe sırasıyla incelenir: ${A[u].map(x => x.v).join(", ") || "yok"}.`);
      for (const { v, k } of A[u]) {
        if (dist[v] === undefined) {
          dist[v] = dist[u] + 1; par[v] = u; r.lab[v] = String(dist[v]); r.n[v] = "queue"; r.e[k] = "tree"; Q.push(v); r.aux = aux();
          r.emit(`${edgeName(G, u, v)}: <b>${v}</b> ilk kez görüldü → mesafe ${dist[v]}, kuyruğun arkasına eklendi.`);
        } else if (r.e[k] !== "tree") {
          r.emit(`${edgeName(G, u, v)}: ${v} zaten keşfedilmiş (mesafe ${dist[v]}), atlanır.`, null, { e: { [k]: "try" } });
        }
      }
      r.n[u] = "done";
    }
    r.aux = aux();
    const miss = ids(G).filter(v => dist[v] === undefined);
    const lv = {}; for (const v in dist) (lv[dist[v]] = lv[dist[v]] || []).push(v);
    r.emit(`Kuyruk boşaldı. Seviyeler: ${Object.keys(lv).map(d => `<b>${d}</b>: ${lv[d].join(", ")}`).join(" · ")}.${miss.length ? ` ${miss.join(", ")} ${ek(start, "abl")} erişilemiyor.` : ""} Kalın kenarlar <b>BFS ağacı</b>dır; ağırlıksız grafta en kısa yolları verir.`, "done");
    return r.frames;
  }

  /* --- DFS --- */
  function dfs(G, { start, all = true, topo = false }) {
    const r = new Rec(G), A = adj(G), d = {}, f = {}, stack = [], order = [], topoL = [];
    let time = 0, back = 0;
    const aux = () => chips("Çağrı yığını (alt → üst)", stack.slice()) + chips("Keşif sırası", order, "soft") + (topo ? chips("Topolojik sıra", topoL, "soft") : "");
    function visit(u, pk) {
      d[u] = ++time; stack.push(u); order.push(u); r.n[u] = "cur"; r.lab[u] = `${d[u]}/`; r.aux = aux();
      r.emit(`<b>${u}</b> keşfedildi (d = ${d[u]}) ve yığına itildi. Komşuları: ${A[u].map(x => x.v).join(", ") || "yok"}.`);
      for (const { v, k } of A[u]) {
        if (d[v] === undefined) {
          r.e[k] = "tree"; r.n[u] = "open";
          r.emit(`${edgeName(G, u, v)}: ${v} keşfedilmemiş → <b>ağaç kenarı</b>, derine iniliyor.`);
          visit(v, k);
          r.n[u] = "cur"; r.aux = aux();
          r.emit(`${v} bitti, <b>${ek(u, "dat")}</b> geri dönüldü (geri izleme). Sıradaki komşuya bakılır.`);
        } else if (G.directed) {
          if (r.e[k]) continue;
          if (f[v] === undefined) { r.e[k] = "back"; back++; r.emit(`${u}→${v}: ${v} hâlâ yığında (ata) → <b>geri kenar</b>. Yönlü grafta döngü var demektir!`); }
          else if (d[u] < d[v]) { r.e[k] = "fwd"; r.emit(`${u}→${v}: ${v} ${ek(u, "gen")} bitmiş bir torunu → <b>ileri kenar</b>.`); }
          else { r.e[k] = "cross"; r.emit(`${u}→${v}: ${v} başka bir dalda ve bitmiş → <b>çapraz kenar</b>.`); }
        } else if (k !== pk && !r.e[k]) {
          r.e[k] = "back"; back++;
          r.emit(`${u}–${v}: ${v} zaten yığında ve ebeveyn değil → <b>geri kenar</b>. Yönsüz grafta bu bir döngü demektir.`);
        }
      }
      f[u] = ++time; stack.pop(); r.n[u] = "done"; r.lab[u] = `${d[u]}/${f[u]}`;
      if (topo) topoL.unshift(u);
      r.aux = aux();
      r.emit(`<b>${u}</b> bitti (f = ${f[u]}), yığından çıkarıldı.${topo ? ` Topolojik sıranın <b>başına</b> eklendi.` : ""}`);
    }
    r.aux = aux();
    r.emit(`<b>DFS(${start})</b>: her düğüme keşif (d) ve bitiş (f) zamanı verilir. Etiketler <b>d/f</b> biçimindedir.`, "op");
    visit(start, null);
    if (all) for (const s of ids(G)) if (d[s] === undefined) { r.emit(`${s} henüz keşfedilmedi → buradan <b>yeni bir DFS ağacı</b> başlatılıyor.`, "op"); visit(s, null); }
    r.aux = aux();
    r.emit(`DFS tamamlandı. Keşif sırası: ${order.join(" ")}.${topo ? ` <b>Topolojik sıra</b> (bitiş zamanına göre azalan): ${topoL.join(" → ")}.` : ""} ${back ? `${back} geri kenar bulundu → graf <b>döngü içeriyor</b>.` : "Geri kenar yok → graf <b>döngüsüz</b>."}`, "done");
    return r.frames;
  }

  /* --- Graf renklendirme: açgözlü (sıralı) --- */
  function colorOrder(G, order) {
    const A = adj(G), I = ids(G), deg = {}; I.forEach(i => (deg[i] = A[i].length));
    if (order === "degree") return I.slice().sort((a, b) => deg[b] - deg[a] || byId(a, b));
    if (Array.isArray(order)) return order;
    return I.slice().sort(byId);
  }
  const swatch = c => `<span class="sw" style="background:${PAL[c]}"></span>`;
  function colorAux(G, ord, col) {
    const used = new Set(Object.values(col));
    return `<div class="chips"><b>İşlem sırası</b>${ord.map(v => `<span class="${col[v] !== undefined ? "cdone" : ""}" ${col[v] !== undefined ? `style="--c:${PAL[col[v]]}"` : ""}>${v}</span>`).join("")}</div>` +
      `<div class="chips soft"><b>Kullanılan renkler (${used.size})</b>${[...used].sort().map(c => `<span>${swatch(c)}${CNAME[c]}</span>`).join("") || "<i>yok</i>"}</div>`;
  }
  function greedyColor(G, { order = "alpha" } = {}) {
    const r = new Rec(G), A = adj(G), ord = colorOrder(G, order);
    ids(G).forEach(v => (r.lab[v] = "d=" + A[v].length));
    r.aux = colorAux(G, ord, r.col);
    r.emit(`<b>Açgözlü renklendirme</b>: düğümler ${order === "degree" ? "<b>dereceye göre azalan</b>" : order === "alpha" ? "<b>alfabe</b>" : "verilen"} sırayla gezilir: ${ord.join(", ")}. Her düğüme, komşularında kullanılmayan <b>en küçük numaralı</b> renk verilir.`, "op");
    for (const u of ord) {
      const nb = A[u].map(x => x.v), used = new Set(nb.filter(v => r.col[v] !== undefined).map(v => r.col[v]));
      const hl = {}; nb.forEach(v => (hl[v] = "nb"));
      r.emit(`<b>${u}</b> sırada. Komşuları: ${nb.map(v => r.col[v] !== undefined ? `${v} (${CNAME[r.col[v]]})` : v).join(", ") || "yok"}. ${used.size ? `Yasak renkler: ${[...used].sort().map(c => CNAME[c]).join(", ")}.` : "Hiçbir komşu henüz boyanmamış."}`, null, { n: { ...hl, [u]: "cur" } });
      let c = 0; while (used.has(c)) c++;
      r.col[u] = c; r.aux = colorAux(G, ord, r.col);
      r.emit(`${u} → <b>${CNAME[c]}</b> (renk ${c + 1}).`, null, { n: { [u]: "cur" } });
    }
    const k = new Set(Object.values(r.col)).size;
    r.emit(`Bitti: <b>${k} renk</b> kullanıldı. Hiçbir kenarın iki ucu aynı renkte değil. Açgözlü yöntem her zaman en az rengi bulmaz; sonuç işlem sırasına bağlıdır.`, "done");
    return r.frames;
  }
  /* --- Welsh–Powell --- */
  function welshPowell(G) {
    const r = new Rec(G), A = adj(G), ord = colorOrder(G, "degree");
    ids(G).forEach(v => (r.lab[v] = "d=" + A[v].length));
    r.aux = colorAux(G, ord, r.col);
    r.emit(`<b>Welsh–Powell</b>: düğümler dereceye göre azalan sıralanır: ${ord.map(v => `${v}(${A[v].length})`).join(", ")}. Her turda <b>bir renk</b> seçilir ve listedeki uygun tüm düğümlere verilir.`, "op");
    let c = -1;
    while (ord.some(v => r.col[v] === undefined)) {
      c++;
      const first = ord.find(v => r.col[v] === undefined);
      r.col[first] = c; r.aux = colorAux(G, ord, r.col);
      r.emit(`Yeni renk: <b>${CNAME[c]}</b>. Listede boyanmamış ilk düğüm <b>${first}</b> bu renge boyandı.`, "op", { n: { [first]: "cur" } });
      for (const v of ord) {
        if (r.col[v] !== undefined) continue;
        const clash = A[v].map(x => x.v).filter(w => r.col[w] === c);
        if (clash.length) r.emit(`${v}: ${clash.join(", ")} zaten ${CNAME[c]} ve ${ek(v, "dat")} komşu → bu turda atlanır.`, null, { n: { [v]: "cur", ...Object.fromEntries(clash.map(w => [w, "nb"])) } });
        else { r.col[v] = c; r.aux = colorAux(G, ord, r.col); r.emit(`${v}: hiçbir ${CNAME[c]} düğüme komşu değil → <b>${CNAME[c]}</b>.`, null, { n: { [v]: "cur" } }); }
      }
    }
    r.emit(`Tüm düğümler boyandı: <b>${c + 1} renk</b>. Aynı renkteki düğümler birbirine komşu olmayan bir küme (bağımsız küme) oluşturur.`, "done");
    return r.frames;
  }

  /* --- Mesafe tablosu (Dijkstra / Bellman-Ford) --- */
  function distAux(G, dist, prev, cls = {}, extra = "") {
    const I = ids(G);
    return extra + vtable(I, [{ name: "d", vals: Object.fromEntries(I.map(i => [i, fmt(dist[i])])), cls }, { name: "önceki", vals: Object.fromEntries(I.map(i => [i, prev[i] || "–"])) }]);
  }
  function pathTo(prev, s, v) { const p = [v]; while (p[0] !== s && prev[p[0]]) p.unshift(prev[p[0]]); return p[0] === s ? p : null; }

  /* --- Dijkstra --- */
  function dijkstra(G, { start }) {
    const r = new Rec(G), A = adj(G), I = ids(G), dist = {}, prev = {}, pk = {}, done = new Set();
    I.forEach(v => { dist[v] = INF; r.lab[v] = "∞"; });
    dist[start] = 0; r.lab[start] = "0"; r.n[start] = "queue";
    const pq = () => I.filter(v => !done.has(v) && dist[v] < INF).sort((a, b) => dist[a] - dist[b] || byId(a, b)).map(v => `${v}:${fmt(dist[v])}`);
    const aux = (cls = {}) => distAux(G, dist, prev, cls, chips("Öncelik kuyruğu (en küçük önde)", pq()));
    r.aux = aux();
    r.emit(`<b>Dijkstra(${start})</b>: d(${start}) = 0, diğerleri ∞. Her adımda kesinleşmemiş düğümler arasından <b>d değeri en küçük</b> olan seçilir.`, "op");
    for (;;) {
      const cand = I.filter(v => !done.has(v) && dist[v] < INF).sort((a, b) => dist[a] - dist[b] || byId(a, b));
      if (!cand.length) break;
      const u = cand[0]; done.add(u); r.n[u] = "cur"; r.aux = aux({ [u]: "hi" });
      r.emit(`Kuyruktan en küçük <b>${u}</b> (d = ${fmt(dist[u])}) çıkarıldı. Bu değer artık <b>kesin</b>: daha kısa bir yol bulunamaz.`);
      for (const { v, w, k } of A[u]) {
        if (done.has(v)) { r.emit(`${edgeName(G, u, v)}: ${v} zaten kesinleşmiş, atlanır.`, null, { e: { [k]: r.e[k] || "try" } }); continue; }
        const nd = dist[u] + w;
        if (nd < dist[v]) {
          const old = dist[v]; if (pk[v]) delete r.e[pk[v]];
          dist[v] = nd; prev[v] = u; pk[v] = k; r.e[k] = "tree"; r.lab[v] = fmt(nd); r.n[v] = "queue"; r.aux = aux({ [v]: "upd" });
          r.emit(`<b>Gevşetme</b> ${edgeName(G, u, v)}: d(${u}) + ${fmt(w)} = ${fmt(nd)} &lt; ${fmt(old)} → d(${v}) = <b>${fmt(nd)}</b>, önceki = ${u}.`);
        } else {
          r.emit(`${edgeName(G, u, v)}: d(${u}) + ${fmt(w)} = ${fmt(nd)} ≥ ${fmt(dist[v])} → değişiklik yok.`, null, { e: { [k]: "try" } });
        }
      }
      r.n[u] = "done";
    }
    r.aux = aux();
    const far = I.filter(v => dist[v] < INF && v !== start).sort((a, b) => dist[b] - dist[a])[0];
    const p = far && pathTo(prev, start, far);
    r.emit(`Bitti. ${ek(start, "abl")} uzaklıklar: ${I.map(v => `${v}=${fmt(dist[v])}`).join(", ")}. Kalın kenarlar <b>en kısa yollar ağacı</b>dır.${p ? ` Örneğin ${start}→${far}: ${p.join(" → ")} (${fmt(dist[far])}).` : ""}`, "done");
    return r.frames;
  }

  /* --- Bellman-Ford --- */
  function bellmanFord(G, { start }) {
    const r = new Rec(G), I = ids(G), dist = {}, prev = {}, pk = {};
    const E = G.directed ? G.edges.map(e => ({ ...e, k: ekey(G, e.u, e.v) })) : G.edges.flatMap(e => [{ ...e, k: ekey(G, e.u, e.v) }, { u: e.v, v: e.u, w: e.w, k: ekey(G, e.u, e.v) }]);
    I.forEach(v => { dist[v] = INF; r.lab[v] = "∞"; });
    dist[start] = 0; r.lab[start] = "0";
    let round = 0;
    const aux = (cls = {}) => distAux(G, dist, prev, cls, `<div class="chips"><b>Tur</b><span class="first">${round || "–"} / ${I.length - 1}</span></div>`);
    r.aux = aux();
    r.emit(`<b>Bellman-Ford(${start})</b>: tüm kenarlar sabit bir sırayla (${E.map(e => edgeName(G, e.u, e.v)).join(", ")}) en fazla V − 1 = ${I.length - 1} tur gevşetilir. Negatif ağırlıklar serbesttir.`, "op");
    for (round = 1; round < I.length; round++) {
      let changed = false; r.aux = aux();
      r.emit(`<b>Tur ${round}</b>: bütün kenarlar sırayla denenir.`, "op");
      for (const { u, v, w, k } of E) {
        if (dist[u] === INF) { r.emit(`${edgeName(G, u, v)}: d(${u}) = ∞, bu kenardan henüz bir şey öğrenilmez.`, null, { e: { [k]: r.e[k] || "try" } }); continue; }
        const nd = dist[u] + w;
        if (nd < dist[v]) {
          const old = dist[v]; if (pk[v] && pk[v] !== k) delete r.e[pk[v]];
          dist[v] = nd; prev[v] = u; pk[v] = k; r.e[k] = "tree"; r.lab[v] = fmt(nd); changed = true; r.aux = aux({ [v]: "upd" });
          r.emit(`${edgeName(G, u, v)}: ${fmt(dist[u])} + (${fmt(w)}) = ${fmt(nd)} &lt; ${fmt(old)} → d(${v}) = <b>${fmt(nd)}</b>.`, null, { n: { [v]: "cur" } });
        } else r.emit(`${edgeName(G, u, v)}: ${fmt(dist[u])} + (${fmt(w)}) = ${fmt(nd)} ≥ ${fmt(dist[v])} → değişmez.`, null, { e: { [k]: r.e[k] === "tree" ? "tree" : "try" } });
      }
      if (!changed) { r.emit(`Tur ${ek(round, "loc")} hiçbir mesafe değişmedi → değerler son hâline ulaştı, <b>erken durulur</b>.`, "op"); break; }
    }
    r.emit(`<b>Negatif döngü kontrolü</b>: kenarlar bir kez daha denenir. Hâlâ kısalan bir mesafe varsa negatif döngü vardır.`, "op");
    for (const { u, v, w, k } of E) {
      if (dist[u] !== INF && dist[u] + w < dist[v]) {
        let x = v; for (let i = 0; i < I.length; i++) x = prev[x];
        const cyc = [x]; let y = prev[x]; while (y !== x) { cyc.unshift(y); y = prev[y]; } cyc.unshift(x);
        r.e = {}; r.n = {};
        for (let i = 0; i + 1 < cyc.length; i++) { r.e[ekey(G, cyc[i], cyc[i + 1])] = "neg"; r.n[cyc[i]] = "neg"; }
        let sum = 0; for (let i = 0; i + 1 < cyc.length; i++) sum += G.edges.find(e => (e.u === cyc[i] && e.v === cyc[i + 1]) || (!G.directed && e.v === cyc[i] && e.u === cyc[i + 1])).w;
        r.emit(`${edgeName(G, u, v)} hâlâ gevşiyor: ${fmt(dist[u])} + (${fmt(w)}) &lt; ${fmt(dist[v])}. <b>Negatif döngü bulundu</b>: ${cyc.join(" → ")} (toplam ${fmt(sum)}). Bu döngüden geçen yollar için "en kısa yol" tanımsızdır.`, "done");
        return r.frames;
      }
    }
    r.aux = aux();
    r.emit(`Hiçbir kenar gevşemedi → negatif döngü yok. Sonuç: ${I.map(v => `${v}=${fmt(dist[v])}`).join(", ")}.`, "done");
    return r.frames;
  }

  /* --- Floyd-Warshall --- */
  function floydWarshall(G) {
    const r = new Rec(G), I = ids(G), D = {}, nx = {};
    I.forEach(i => { D[i] = {}; nx[i] = {}; I.forEach(j => { D[i][j] = i === j ? 0 : INF; nx[i][j] = i === j ? i : null; }); });
    for (const e of G.edges) { D[e.u][e.v] = e.w; nx[e.u][e.v] = e.v; if (!G.directed) { D[e.v][e.u] = e.w; nx[e.v][e.u] = e.u; } }
    let k0 = null;
    const aux = (hi = {}) => matrix(I, D, hi, k0 ? `D<sup>(${k0})</sup>: ara düğüm olarak {${I.slice(0, I.indexOf(k0) + 1).join(", ")}} kullanılabilir` : "D<sup>(0)</sup>: yalnızca doğrudan kenarlar");
    r.aux = aux();
    r.emit(`<b>Floyd-Warshall</b>: tüm çiftler arası en kısa yollar. Başlangıç matrisi doğrudan kenarlardır; köşegen 0, kenar yoksa ∞. Sonra her k düğümü sırayla "ara durak" olarak denenir.`, "op");
    for (const k of I) {
      k0 = k; let cnt = 0; r.n = { [k]: "cur" };
      const rowcol = {}; I.forEach(x => { rowcol[k + "," + x] = "ref"; rowcol[x + "," + k] = "ref"; });
      r.aux = aux(rowcol);
      r.emit(`<b>k = ${k}</b>: her (i, j) için D[i][j] &gt; D[i][${k}] + D[${k}][j] mi? Yalnızca ${k} satırı ve sütunu (vurgulu) kullanılır.`, "op");
      for (const i of I) for (const j of I) {
        /* i = j atlanmaz: köşegenin negatife düşmesi negatif döngünün işaretidir. */
        if (i === k || j === k || D[i][k] === INF || D[k][j] === INF) continue;
        const nd = D[i][k] + D[k][j];
        if (nd < D[i][j]) {
          const old = D[i][j]; D[i][j] = nd; nx[i][j] = nx[i][k]; cnt++;
          r.aux = aux({ ...rowcol, [i + "," + k]: "src", [k + "," + j]: "src", [i + "," + j]: "upd" });
          r.emit(`D[${i}][${j}]: ${fmt(old)} &gt; D[${i}][${k}] + D[${k}][${j}] = ${fmt(D[i][k])} + ${fmt(D[k][j])} = <b>${fmt(nd)}</b> → güncellendi (${i} → … → ${k} → … → ${j}).`, null, { n: { [i]: "src", [j]: "dst" } });
        }
      }
      r.aux = aux();
      r.emit(`k = ${k} bitti: <b>${cnt}</b> hücre güncellendi.`);
    }
    r.n = {}; k0 = I[I.length - 1];
    const neg = I.filter(i => D[i][i] < 0);
    if (neg.length) { neg.forEach(i => (r.n[i] = "neg")); r.aux = aux(Object.fromEntries(neg.map(i => [i + "," + i, "upd"]))); r.emit(`Köşegende negatif değer var (${neg.join(", ")}) → bu düğümler <b>negatif döngü</b> üzerinde.`, "done"); return r.frames; }
    let best = null;
    for (const i of I) for (const j of I) if (i !== j && nx[i][j]) { const p = [i]; let x = i; while (x !== j) { x = nx[x][j]; p.push(x); } if (!best || p.length > best.length) best = p; }
    if (best) for (let t = 0; t + 1 < best.length; t++) r.e[ekey(G, best[t], best[t + 1])] = "path";
    r.aux = aux();
    r.emit(`Bitti: matris tüm çiftlerin en kısa yol uzunluklarını tutar.${best ? ` Yolu geri kurmak için "sonraki" tablosu izlenir; örneğin ${best[0]}→${best[best.length - 1]}: <b>${best.join(" → ")}</b> (${fmt(D[best[0]][best[best.length - 1]])}).` : ""}`, "done");
    return r.frames;
  }

  /* --- Birleşim-bulma (Kruskal / Sollin için) --- */
  function UF(I) {
    const p = {}, sz = {}; I.forEach(i => { p[i] = i; sz[i] = 1; });
    const find = x => (p[x] === x ? x : (p[x] = find(p[x])));
    return { find, union(a, b) { a = find(a); b = find(b); if (a === b) return false; if (sz[a] < sz[b]) [a, b] = [b, a]; p[b] = a; sz[a] += sz[b]; return true; }, sets() { const m = {}; I.forEach(i => (m[find(i)] = m[find(i)] || []).push(i)); return Object.values(m); } };
  }
  /* Bileşen renkleri: tek düğümlü bileşenler renksiz kalır. */
  function paintComps(r, uf, I, memo) {
    r.col = {};
    for (const s of uf.sets()) {
      if (s.length < 2) continue;
      let c = s.map(v => memo[v]).find(x => x !== undefined);
      if (c === undefined) { const taken = new Set(Object.values(memo)); c = 0; while (taken.has(c) && c < PAL.length - 1) c++; }
      s.forEach(v => { memo[v] = c; r.col[v] = c; });
    }
  }
  const setsHTML = uf => `<div class="chips soft"><b>Bileşenler</b>${uf.sets().map(s => `<span>{${s.join(",")}}</span>`).join("")}</div>`;

  /* --- Kruskal --- */
  function kruskal(G) {
    const r = new Rec(G), I = ids(G), uf = UF(I), memo = {};
    const E = G.edges.map(e => ({ ...e, k: ekey(G, e.u, e.v) })).sort((a, b) => a.w - b.w || byId(a.k, b.k));
    const st = {}; let cur = null, total = 0, took = 0;
    const aux = () => `<div class="elist"><div class="mt">Ağırlığa göre sıralı kenarlar</div>${E.map(e => `<span class="${st[e.k] || ""}${e.k === cur ? " now" : ""}">${edgeName(G, e.u, e.v)} <b>${fmt(e.w)}</b>${st[e.k] === "ok" ? " ✓" : st[e.k] === "no" ? " ✗" : ""}</span>`).join("")}</div>` + setsHTML(uf) + `<div class="chips"><b>MST ağırlığı</b><span class="first">${total}</span></div>`;
    r.aux = aux();
    r.emit(`<b>Kruskal</b>: kenarlar ağırlığa göre küçükten büyüğe sıralanır. Her kenar, <b>döngü oluşturmuyorsa</b> eklenir. Başta her düğüm kendi başına bir bileşendir.`, "op");
    for (const e of E) {
      cur = e.k; r.aux = aux();
      r.emit(`Sıradaki en hafif kenar: <b>${edgeName(G, e.u, e.v)}</b> (${fmt(e.w)}). ${e.u} ve ${e.v} aynı bileşende mi?`, null, { e: { [e.k]: "try" } });
      if (uf.union(e.u, e.v)) {
        st[e.k] = "ok"; r.e[e.k] = "mst"; total += e.w; took++; paintComps(r, uf, I, memo); r.aux = aux();
        r.emit(`Farklı bileşenlerde → kenar <b>eklendi</b>, iki bileşen birleşti. (${took}/${I.length - 1} kenar)`);
        if (took === I.length - 1) { cur = null; E.forEach(x => { if (!st[x.k]) st[x.k] = "skip"; }); r.aux = aux(); r.emit(`V − 1 = ${I.length - 1} kenar seçildi; kalan kenarlara bakmaya gerek yok.`); break; }
      } else {
        st[e.k] = "no"; r.e[e.k] = "reject"; r.aux = aux();
        r.emit(`${e.u} ile ${e.v} zaten bağlı → bu kenar <b>döngü</b> oluşturur, reddedildi.`);
      }
    }
    cur = null; r.aux = aux();
    r.emit(took === I.length - 1 ? `Minimum kapsayan ağaç tamam: ${took} kenar, toplam ağırlık <b>${total}</b>.` : `Graf bağlı değil: bir <b>minimum kapsayan orman</b> bulundu (toplam ${total}).`, "done");
    return r.frames;
  }

  /* --- Prim --- */
  function prim(G, { start }) {
    const r = new Rec(G), A = adj(G), I = ids(G), key = {}, par = {}, pk = {}, inT = new Set();
    let total = 0;
    I.forEach(v => { key[v] = INF; r.lab[v] = "∞"; });
    key[start] = 0; r.lab[start] = "0";
    const aux = (cls = {}) => vtable(I, [{ name: "anahtar", vals: Object.fromEntries(I.map(i => [i, inT.has(i) ? "✓" : fmt(key[i])])), cls }, { name: "ebeveyn", vals: Object.fromEntries(I.map(i => [i, par[i] || "–"])) }]) + `<div class="chips"><b>MST ağırlığı</b><span class="first">${total}</span></div>`;
    r.aux = aux();
    r.emit(`<b>Prim(${start})</b>: ağaç tek düğümden başlar ve her adımda ağaca <b>en ucuz kenarla</b> bağlanabilen düğüm eklenir. Etiket (anahtar), düğümü ağaca bağlayan en ucuz kenarın ağırlığıdır.`, "op");
    for (;;) {
      const cand = I.filter(v => !inT.has(v) && key[v] < INF).sort((a, b) => key[a] - key[b] || byId(a, b));
      if (!cand.length) break;
      const u = cand[0]; inT.add(u); r.n[u] = "done";
      if (pk[u]) { r.e[pk[u]] = "mst"; total += key[u]; }
      r.aux = aux({ [u]: "hi" });
      r.emit(pk[u] ? `En küçük anahtar <b>${u}</b> (${fmt(key[u])}): ${par[u]}–${u} kenarıyla ağaca eklendi.` : `Başlangıç düğümü <b>${u}</b> ağaca alındı.`, null, { n: { [u]: "cur" } });
      for (const { v, w, k } of A[u]) {
        if (inT.has(v)) continue;
        if (w < key[v]) {
          const old = key[v]; if (pk[v]) delete r.e[pk[v]];
          key[v] = w; par[v] = u; pk[v] = k; r.e[k] = "cand"; r.n[v] = "queue"; r.lab[v] = fmt(w); r.aux = aux({ [v]: "upd" });
          r.emit(`${u}–${v} (${fmt(w)}) &lt; anahtar(${v}) = ${fmt(old)} → ${v} için yeni en iyi bağlantı.`);
        } else r.emit(`${u}–${v} (${fmt(w)}) ≥ anahtar(${v}) = ${fmt(key[v])} → değişmez.`, null, { e: { [k]: "try" } });
      }
    }
    I.forEach(v => (r.lab[v] = inT.has(v) ? (pk[v] ? fmt(key[v]) : "kök") : "∞"));
    r.aux = aux();
    r.emit(inT.size === I.length ? `Tüm düğümler ağaçta. Minimum kapsayan ağacın ağırlığı <b>${total}</b>. Kruskal ile aynı ağırlık çıkar (ağaç farklı olabilir ama toplam aynıdır).` : `Bazı düğümlere ulaşılamadı; graf bağlı değil.`, "done");
    return r.frames;
  }

  /* --- Sollin (Borůvka) --- */
  function sollin(G) {
    const r = new Rec(G), I = ids(G), uf = UF(I), memo = {};
    const E = G.edges.map(e => ({ ...e, k: ekey(G, e.u, e.v) }));
    const better = (a, b) => !b || a.w < b.w || (a.w === b.w && a.k < b.k);
    let total = 0, round = 0, chosen = [];
    const aux = () => setsHTML(uf) + `<div class="chips"><b>Bu turun seçimleri</b>${chosen.map(e => `<span>${edgeName(G, e.u, e.v)} ${fmt(e.w)}</span>`).join("") || "<i>yok</i>"}</div><div class="chips soft"><b>MST ağırlığı</b><span class="first">${total}</span></div>`;
    r.aux = aux();
    r.emit(`<b>Sollin (Borůvka)</b>: başta her düğüm ayrı bir bileşendir. Her turda <b>her bileşen</b>, kendisinden dışarı çıkan en ucuz kenarı seçer; seçilenlerin hepsi birden eklenir. Eşit ağırlıkta kenar adı küçük olan seçilir (döngüyü önler).`, "op");
    while (uf.sets().length > 1) {
      round++; chosen = []; const best = {};
      for (const e of E) { const a = uf.find(e.u), b = uf.find(e.v); if (a === b) continue; if (better(e, best[a])) best[a] = e; if (better(e, best[b])) best[b] = e; }
      if (!Object.keys(best).length) { r.emit(`Bileşenler arasında kenar kalmadı; graf bağlı değil.`, "op"); break; }
      r.aux = aux(); r.emit(`<b>Tur ${round}</b>: ${uf.sets().length} bileşen var. Her biri için dışarı giden en ucuz kenar aranıyor.`, "op");
      for (const s of uf.sets().sort((x, y) => byId(x[0], y[0]))) {
        const e = best[uf.find(s[0])]; if (!e) continue;
        if (!chosen.includes(e)) chosen.push(e);
        if (r.e[e.k] !== "mst") r.e[e.k] = "cand";
        const hl = Object.fromEntries(s.map(v => [v, "cur"]));
        r.aux = aux();
        r.emit(`Bileşen {${s.join(", ")}}: dışarı giden en ucuz kenar <b>${edgeName(G, e.u, e.v)}</b> (${fmt(e.w)}).`, null, { n: hl });
      }
      const before = uf.sets().length;
      for (const e of chosen) if (uf.union(e.u, e.v)) { r.e[e.k] = "mst"; total += e.w; }
      paintComps(r, uf, I, memo); r.aux = aux();
      r.emit(`Seçilen ${chosen.length} kenar${chosen.length > 1 ? " (aynı kenarı iki bileşen seçtiyse bir kez)" : ""} eklendi. Bileşen sayısı ${before} → <b>${uf.sets().length}</b>. Her tur bileşen sayısını en az yarıya indirir.`);
    }
    chosen = []; r.aux = aux();
    r.emit(`${round} turda bitti. Minimum kapsayan ağacın ağırlığı <b>${total}</b>. Turlar birbirinden bağımsız olduğu için Sollin paralel çalıştırmaya çok uygundur.`, "done");
    return r.frames;
  }

  /* --- Johnson --- */
  function johnson(G) {
    const r = new Rec(G), I = ids(G);
    r.emit(`<b>Johnson</b>: negatif kenarlı (ama negatif döngüsüz) seyrek bir grafta tüm çiftler arası en kısa yollar. Fikir: ağırlıkları, yolların sıralamasını bozmadan <b>negatif olmayan</b> hâle getirip her düğümden Dijkstra çalıştırmak.`, "op");
    /* 1) q düğümü */
    const minX = Math.min(...G.nodes.map(n => n.x)), ys = G.nodes.map(n => n.y);
    const Gq = clone(G); Gq.nodes.push({ id: "q", x: minX - 1.6 * S, y: (Math.min(...ys) + Math.max(...ys)) / 2 });
    I.forEach(v => Gq.edges.push({ u: "q", v, w: 0 }));
    r.g = Gq; r.n = { q: "start" };
    r.emit(`<b>Adım 1</b>: yeni bir <b>q</b> düğümü eklenir ve q'dan her düğüme <b>0</b> ağırlıklı kenar çizilir.`, "op");
    /* 2) Bellman-Ford q'dan */
    const h = {}; I.forEach(v => (h[v] = INF)); h.q = 0; r.lab = { q: "0" }; I.forEach(v => (r.lab[v] = "∞"));
    const E = Gq.edges;
    const haux = (cls = {}) => vtable(I, [{ name: "h", vals: Object.fromEntries(I.map(i => [i, fmt(h[i])])), cls }]);
    r.aux = haux();
    r.emit(`<b>Adım 2</b>: q'dan <b>Bellman-Ford</b> çalıştırılır. Bulunan mesafeler h(v) "potansiyel" olarak kullanılacak. (Yalnızca değişen mesafeler gösteriliyor.)`, "op");
    for (let round = 1; round <= I.length; round++) {
      let ch = false;
      for (const e of E) {
        if (h[e.u] === INF) continue;
        if (h[e.u] + e.w < h[e.v]) {
          h[e.v] = h[e.u] + e.w; r.lab[e.v] = fmt(h[e.v]); ch = true; r.aux = haux({ [e.v]: "upd" });
          r.emit(`Tur ${round}, ${e.u}→${e.v}: h(${e.v}) = ${fmt(h[e.u])} + (${fmt(e.w)}) = <b>${fmt(h[e.v])}</b>`, null, { e: { [ekey(Gq, e.u, e.v)]: "try" } });
        }
      }
      if (!ch) { r.emit(`Tur ${ek(round, "loc")} değişiklik yok → h değerleri hazır: ${I.map(v => `h(${v})=${fmt(h[v])}`).join(", ")}.`); break; }
      if (round === I.length) { r.emit(`Hâlâ değişiklik var → <b>negatif döngü</b>! Johnson burada durur.`, "done"); return r.frames; }
    }
    /* 3) Yeniden ağırlıklandırma */
    const Gw = clone(G); r.n = {};
    r.g = clone(Gw); r.aux = haux();
    r.emit(`<b>Adım 3</b>: q silinir. Her kenar <b>w'(u,v) = w(u,v) + h(u) − h(v)</b> ile yeniden ağırlıklandırılır. Bu, her u→v yolunun uzunluğuna aynı h(u) − h(v) sabitini ekler; en kısa yollar değişmez.`, "op");
    for (const e of Gw.edges) {
      const nw = e.w + h[e.u] - h[e.v];
      r.emit(`${e.u}→${e.v}: ${fmt(e.w)} + ${fmt(h[e.u])} − (${fmt(h[e.v])}) = <b>${fmt(nw)}</b>`, null, { e: { [ekey(G, e.u, e.v)]: "try" } });
      e.w = nw; r.g = clone(Gw);
    }
    r.emit(`Tüm yeni ağırlıklar ≥ 0 (h, Bellman-Ford'un ürettiği en kısa yol mesafeleri olduğu için üçgen eşitsizliği bunu garanti eder). Artık Dijkstra güvenle kullanılabilir.`);
    /* 4) Her kaynaktan Dijkstra */
    const A = adj(Gw), Dm = {}; I.forEach(i => { Dm[i] = {}; });
    const maux = (row) => haux() + matrix(I, Dm, Object.fromEntries(row ? I.map(j => [row + "," + j, "upd"]) : []), "Gerçek mesafeler d(s, v)");
    r.emit(`<b>Adım 4</b>: her s düğümü için w' ağırlıklarıyla Dijkstra çalıştırılır ve sonuç <b>d(s,v) = d'(s,v) − h(s) + h(v)</b> ile gerçek mesafeye çevrilir.`, "op");
    for (const s of I) {
      const dist = {}, pk = {}, done = new Set(); I.forEach(v => (dist[v] = INF)); dist[s] = 0;
      for (;;) {
        const c = I.filter(v => !done.has(v) && dist[v] < INF).sort((a, b) => dist[a] - dist[b] || byId(a, b));
        if (!c.length) break; const u = c[0]; done.add(u);
        for (const { v, w, k } of A[u]) if (!done.has(v) && dist[u] + w < dist[v]) { dist[v] = dist[u] + w; pk[v] = k; }
      }
      r.e = {}; Object.values(pk).forEach(k => (r.e[k] = "tree")); r.n = { [s]: "start" };
      I.forEach(v => { Dm[s][v] = dist[v] === INF ? INF : dist[v] - h[s] + h[v]; r.lab[v] = fmt(Dm[s][v]); });
      r.aux = maux(s);
      r.emit(`Kaynak <b>${s}</b>: Dijkstra (w' ile) tamamlandı. Etiketler gerçek mesafelerdir; örneğin d(${s},${I.find(v => v !== s && dist[v] < INF) || s}) = d' − h(${s}) + h(…). Kalın kenarlar ${ek(s, "gen")} en kısa yollar ağacı.`);
    }
    r.g = null; r.e = {}; r.n = {}; r.lab = {}; r.aux = matrix(I, Dm, {}, "Tüm çiftler arası en kısa yollar");
    r.emit(`Bitti: özgün (negatif kenarlı) ağırlıklarla tüm çiftler arası en kısa yollar. Maliyet: bir Bellman-Ford O(VE) + V kez Dijkstra O(V·E log V). Seyrek graflarda Floyd-Warshall'ın O(V³)'ünden hızlıdır.`, "done");
    return r.frames;
  }

  const ALGOS = { representation, bfs, dfs, greedyColor, welshPowell, dijkstra, bellmanFord, floydWarshall, kruskal, prim, sollin, johnson };

  /* =========================================================
     GÖRÜNÜM
     ========================================================= */
  class GView {
    constructor(svg) {
      this.svg = svg; svg.classList.add("gboard");
      this.gE = el("g", {}, svg); this.gW = el("g", {}, svg); this.gN = el("g", {}, svg);
      this.E = new Map(); this.N = new Map();
    }
    fit(graphs) {
      let x0 = INF, y0 = INF, x1 = -INF, y1 = -INF;
      for (const G of graphs) for (const n of G.nodes) { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x); y1 = Math.max(y1, n.y); }
      let w = x1 - x0 + 2 * 46, hh = y1 - y0 + 46 + 62;
      const minW = 480, minH = 230;
      const ox = x0 - 46 - Math.max(0, minW - w) / 2, oy = y0 - 62 - Math.max(0, minH - hh) / 2;
      w = Math.max(w, minW); hh = Math.max(hh, minH);
      this.svg.setAttribute("viewBox", `${ox} ${oy} ${w} ${hh}`);
    }
    render(G, f) {
      const P = {}; G.nodes.forEach(n => (P[n.id] = n));
      const keys = new Set(G.edges.map(e => ekey(G, e.u, e.v)));
      const aliveE = new Set();
      for (const e of G.edges) {
        const k = ekey(G, e.u, e.v); aliveE.add(k);
        let o = this.E.get(k);
        if (!o) {
          o = { g: el("g", {}, this.gE) }; o.p = el("path", { class: "gline" }, o.g); o.a = el("polygon", { class: "garr" }, o.g);
          o.lg = el("g", {}, this.gW); o.lr = el("rect", { rx: 6, height: 18, y: -9 }, o.lg); o.lt = el("text", { y: 4.5 }, o.lg);
          this.E.set(k, o);
        }
        const a = P[e.u], b = P[e.v], dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
        const bend = G.directed && keys.has(e.v + ">" + e.u) ? 24 : 0;
        const px = -uy, py = ux;
        const sx = a.x + ux * R, sy = a.y + uy * R;
        const cx = (a.x + b.x) / 2 + px * bend, cy = (a.y + b.y) / 2 + py * bend;
        let tx = ux, ty = uy;
        if (bend) { const tl = Math.hypot(b.x - cx, b.y - cy); tx = (b.x - cx) / tl; ty = (b.y - cy) / tl; }
        const ex = b.x - tx * (R + (G.directed ? 2 : 0)), ey = b.y - ty * (R + (G.directed ? 2 : 0));
        o.p.setAttribute("d", bend ? `M${sx},${sy} Q${cx},${cy} ${ex},${ey}` : `M${sx},${sy} L${ex},${ey}`);
        if (G.directed) {
          const bx = ex - tx * 11, by = ey - ty * 11;
          o.a.setAttribute("points", `${ex},${ey} ${bx - ty * 5.5},${by + tx * 5.5} ${bx + ty * 5.5},${by - tx * 5.5}`);
          o.a.style.display = "";
        } else o.a.style.display = "none";
        const lx = bend ? 0.25 * sx + 0.5 * cx + 0.25 * ex : (a.x + b.x) / 2, ly = bend ? 0.25 * sy + 0.5 * cy + 0.25 * ey : (a.y + b.y) / 2;
        const txt = f.ew && f.ew[k] !== undefined ? f.ew[k] : G.weighted ? fmt(e.w) : "";
        o.lt.textContent = txt; const tw = txt.length * 7.6 + 10;
        o.lr.setAttribute("x", -tw / 2); o.lr.setAttribute("width", tw);
        o.lg.setAttribute("transform", `translate(${lx},${ly})`);
        o.lg.style.display = txt ? "" : "none";
        const c = f.e[k] || "";
        o.g.setAttribute("class", "ge " + c);
        o.lg.setAttribute("class", "gw " + c + (G.weighted && e.w < 0 ? " neg" : ""));
      }
      for (const [k, o] of this.E) if (!aliveE.has(k)) { o.g.remove(); o.lg.remove(); this.E.delete(k); }
      const aliveN = new Set();
      for (const n of G.nodes) {
        aliveN.add(n.id);
        let o = this.N.get(n.id);
        if (!o) {
          o = { g: el("g", {}, this.gN) }; o.c = el("circle", { r: R }, o.g); o.t = el("text", { y: 5 }, o.g);
          o.bg = el("g", { class: "gb" }, o.g); o.br = el("rect", { rx: 7, height: 18, y: -R - 27 }, o.bg); o.bt = el("text", { y: -R - 14 }, o.bg);
          o.t.textContent = n.id; this.N.set(n.id, o);
        }
        o.g.setAttribute("transform", `translate(${n.x},${n.y})`);
        const col = f.col && f.col[n.id];
        o.g.setAttribute("class", "gn " + (f.n[n.id] || "") + (col !== undefined ? " colored" : ""));
        o.c.style.fill = col !== undefined ? PAL[col] : "";
        const lab = f.lab && f.lab[n.id];
        o.bg.style.display = lab === undefined ? "none" : "";
        if (lab !== undefined) { o.bt.textContent = lab; const w = String(lab).length * 7.2 + 12; o.br.setAttribute("x", -w / 2); o.br.setAttribute("width", w); }
      }
      for (const [id, o] of this.N) if (!aliveN.has(id)) { o.g.remove(); this.N.delete(id); }
    }
  }

  /* =========================================================
     OYNATICI
     ========================================================= */
  const ICON = { play: "▶ Oynat", pause: "❚❚ Duraklat", again: "↻ Tekrar" };
  class GPlayer {
    constructor(root, o) {
      this.o = Object.assign({ steps: true, speed: 1 }, o);
      root.classList.add("player", "gplayer");
      root.innerHTML = `
        <div class="pl-body${this.o.steps ? " with-steps" : ""}">
          <div class="pl-main"><svg class="board" role="img" aria-label="${this.o.label || "Graf animasyonu"}" preserveAspectRatio="xMidYMid meet"></svg>
            <div class="msg" aria-live="polite"></div><div class="aux"></div></div>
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
      const q = s => root.querySelector(s);
      this.view = new GView(q(".board")); this.msg = q(".msg"); this.auxEl = q(".aux"); this.list = q(".steps");
      this.btnPlay = q('[data-a="play"]'); this.counter = q(".counter"); this.speedIn = q(".speed-l input");
      this.frames = []; this.i = 0; this.timer = null; this.G = this.o.graph;
      root.querySelectorAll("[data-a]").forEach(b => b.addEventListener("click", () => this.act(b.dataset.a)));
      this.speedIn.addEventListener("input", () => { if (this.timer) { this.stop(); this.play(); } });
      if (this.list) this.list.addEventListener("click", e => { const li = e.target.closest("li"); if (li) { this.stop(); this.go(+li.dataset.j); } });
      if (this.o.factory) this.load(this.o.factory(), false);
    }
    load(frames, play, G) {
      if (G) this.G = G;
      this.stop(); this.frames = frames;
      this.view.fit([this.G, ...frames.filter(f => f.g).map(f => f.g)]);
      if (this.list) this.list.innerHTML = frames.map((f, j) => `<li data-j="${j}" class="${f.tag === "op" ? "op" : ""}">${f.msg}</li>`).join("");
      this.go(0); if (play) this.play();
    }
    go(i) {
      this.i = Math.max(0, Math.min(i, this.frames.length - 1));
      const f = this.frames[this.i];
      this.view.render(f.g || this.G, f);
      this.msg.innerHTML = f.msg;
      this.auxEl.innerHTML = f.aux || ""; this.auxEl.hidden = !f.aux;
      this.counter.textContent = `Adım ${this.i + 1} / ${this.frames.length}`;
      if (this.list) {
        this.list.querySelectorAll("li").forEach((li, j) => li.classList.toggle("on", j === this.i));
        const on = this.list.children[this.i];
        if (on) this.list.scrollTop = on.offsetTop - this.list.clientHeight / 2 + on.clientHeight / 2;
      }
      this.syncBtn();
    }
    act(a) {
      if (a === "play") { if (this.timer) this.stop(); else { if (this.i >= this.frames.length - 1) this.go(0); this.play(); } }
      else if (a === "next") { this.stop(); this.go(this.i + 1); }
      else if (a === "prev") { this.stop(); this.go(this.i - 1); }
      else if (a === "reset") { this.stop(); this.go(0); }
    }
    play() {
      this.stop();
      this.timer = setInterval(() => {
        if (this.i >= this.frames.length - 1) { this.stop(); if (this.onEnd) this.onEnd(); return; }
        this.go(this.i + 1);
      }, 1300 / +this.speedIn.value);
      this.syncBtn();
    }
    stop() { clearInterval(this.timer); this.timer = null; this.syncBtn(); }
    syncBtn() { if (this.btnPlay) this.btnPlay.textContent = this.timer ? ICON.pause : this.i >= this.frames.length - 1 && this.frames.length > 1 ? ICON.again : ICON.play; }
  }

  /* Bir .example kartına adım listeli oynatıcı bağlar. */
  function example(id, cfg) {
    const card = document.getElementById(id); if (!card) return null;
    return new GPlayer(card.querySelector(".player"), { graph: cfg.graph, label: card.querySelector("h3") ? card.querySelector("h3").textContent : "Örnek", factory: () => ALGOS[cfg.algo](cfg.graph, cfg.opts || {}) });
  }
  /* Kahraman alanı: kendi kendine dönen kısa animasyon. */
  function hero(root, cfg) {
    const p = new GPlayer(root, { graph: cfg.graph, steps: false, speed: 1.6, factory: () => ALGOS[cfg.algo](cfg.graph, cfg.opts || {}) });
    root.classList.add("hero-player");
    p.onEnd = () => setTimeout(() => { p.go(0); p.play(); }, 2200);
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { if (!p.timer) p.play(); } else p.stop(); }), { threshold: 0.2 });
    io.observe(root);
    return p;
  }

  /* =========================================================
     DENEME ALANI: hazır graf seç, başlangıç düğümü seç, rastgele graf üret
     cfg: { algo, presets: [{ name, graph, start }], start: bool, kind: "pos"|"dir"|"neg"|"unw"|"unwdir", orderOpt, opts }
     ========================================================= */
  const LET = "ABCDEFGH".split("");
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  function randomWeight(kind) { return kind === "neg" ? (Math.random() < 0.3 ? -rnd(1, 4) : rnd(1, 9)) : rnd(1, 9); }
  function randomGraph(kind) {
    const n = rnd(5, 7), I = LET.slice(0, n);
    const nodes = I.map((id, i) => { const a = -Math.PI / 2 + (2 * Math.PI * i) / n; return { id, x: Math.round((3.4 + 3.1 * Math.cos(a) + (Math.random() - 0.5) * 0.5) * S), y: Math.round((2.4 + 2.1 * Math.sin(a) + (Math.random() - 0.5) * 0.4) * S) }; });
    const directed = kind === "dir" || kind === "neg" || kind === "unwdir", weighted = kind !== "unw" && kind !== "unwdir";
    const has = new Set(), edges = [];
    const add = (i, j) => {
      if (i === j) return; let u = I[i], v = I[j];
      if (kind === "neg" && i > j) [u, v] = [v, u];         /* DAG: negatif döngü olamaz */
      else if (directed && kind !== "neg" && Math.random() < 0.5) [u, v] = [v, u];
      const k = [u, v].sort().join(); if (has.has(k)) return; has.add(k);
      edges.push({ u, v, w: weighted ? randomWeight(kind) : 1 });
    };
    for (let i = 1; i < n; i++) add(i, rnd(0, i - 1));
    for (let t = 0, extra = rnd(2, n); t < extra * 3 && edges.length < n - 1 + extra; t++) add(rnd(0, n - 1), rnd(0, n - 1));
    if (kind === "neg") edges.forEach(e => { if (e.u === I[0]) e.w = Math.abs(e.w); });
    return { nodes, edges, directed, weighted };
  }
  function lab(root, cfg) {
    root.classList.add("glab");
    root.innerHTML = `
      <div class="sim-bar">
        <label class="opt">Graf <select class="l-preset">${cfg.presets.map((p, i) => `<option value="${i}">${p.name}</option>`).join("")}<option value="r">Rastgele graf</option></select></label>
        ${cfg.start ? '<label class="opt">Başlangıç <select class="l-start"></select></label>' : ""}
        ${cfg.orderOpt ? '<label class="opt">Sıra <select class="l-order"><option value="alpha">Alfabetik (açgözlü)</option><option value="degree">Derece azalan (açgözlü)</option><option value="wp">Welsh–Powell</option></select></label>' : ""}
        <span class="grow"></span>
        <button class="btn sm ghost l-rand">🎲 Yeni rastgele graf</button>
        ${cfg.kind !== "unw" && cfg.kind !== "unwdir" ? '<button class="btn sm ghost l-w">Ağırlıkları karıştır</button>' : ""}
        <button class="btn sm primary l-run">▶ Çalıştır</button>
      </div>
      <div class="player"></div>`;
    const q = s => root.querySelector(s);
    let G = cfg.presets[0].graph;
    const player = new GPlayer(q(".player"), { graph: G, label: "Deneme alanı" });
    const fillStart = (pref) => {
      if (!cfg.start) return; const s = q(".l-start");
      s.innerHTML = ids(G).map(i => `<option${i === pref ? " selected" : ""}>${i}</option>`).join("");
    };
    const run = (play) => {
      const opts = Object.assign({}, cfg.opts || {});
      if (cfg.start) opts.start = q(".l-start").value;
      let algo = cfg.algo;
      if (cfg.orderOpt) { const o = q(".l-order").value; if (o === "wp") algo = "welshPowell"; else { algo = "greedyColor"; opts.order = o; } }
      player.load(ALGOS[algo](G, opts), play, G);
    };
    const setG = (ng, pref) => { G = ng; fillStart(pref || ids(G)[0]); run(false); };
    q(".l-preset").addEventListener("change", e => { const v = e.target.value; if (v === "r") setG(randomGraph(cfg.kind)); else setG(cfg.presets[+v].graph, cfg.presets[+v].start); });
    q(".l-rand").addEventListener("click", () => { q(".l-preset").value = "r"; setG(randomGraph(cfg.kind)); });
    if (q(".l-w")) q(".l-w").addEventListener("click", () => {
      const ng = clone(G); ng.edges.forEach(e => (e.w = randomWeight(cfg.kind)));
      if (cfg.kind === "neg" && G.edges.some(e => e.w < 0)) { /* hazır grafın yapısı DAG olmayabilir: negatifi yalnızca DAG'da ver */ const dag = isDAG(ng); if (!dag) ng.edges.forEach(e => (e.w = Math.abs(e.w))); }
      setG(ng, cfg.start ? q(".l-start").value : null);
    });
    if (cfg.start) q(".l-start").addEventListener("change", () => run(false));
    if (q(".l-order")) q(".l-order").addEventListener("change", () => run(false));
    q(".l-run").addEventListener("click", () => run(true));
    fillStart(cfg.presets[0].start || ids(G)[0]); run(false);
  }
  function isDAG(G) {
    const A = adj(G), st = {};
    const vis = u => { st[u] = 1; for (const { v } of A[u]) { if (st[v] === 1) return false; if (!st[v] && !vis(v)) return false; } st[u] = 2; return true; };
    return ids(G).every(u => st[u] || vis(u));
  }

  g.GR = { graph, ALGOS, GView, GPlayer, example, hero, lab, randomGraph, isDAG, adj, ekey, PAL };
})(typeof window !== "undefined" ? window : globalThis);
