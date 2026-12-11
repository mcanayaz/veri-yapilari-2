/* =========================================================
   B ağacı / 2-3-4 ağacı / B+ ağacı motoru
   Her işlem adımında ağacın anlık görüntüsünü bir "kare" olarak kaydeder;
   oynatıcı bu kareleri animasyon olarak gösterir.
   - order (m): bir düğümün en fazla çocuk sayısı → en fazla m−1 anahtar
   - kök dışındaki düğümlerde en az ⌈m/2⌉−1 anahtar
   - plus: B+ ağacı (veriler yapraklarda, yapraklar bağlı liste)
   - topDown: 2-3-4 tarzı "inerken dolu düğümü böl" ekleme (yalnızca çift m)
   ========================================================= */
(function (g) {
  "use strict";
  let BID = 0;
  class BNode {
    constructor(leaf) { this.id = "b" + (++BID); this.keys = []; this.kids = []; this.leaf = leaf; this.next = null; }
  }

  /* Kare işaretleri: [düğüm, sınıf] düğümü, [düğüm, sınıf, anahtar] tek bir anahtarı vurgular. */
  function mk(...items) {
    const m = { n: {}, k: {} };
    for (const it of items) {
      if (!it || !it[0]) continue;
      const [node, cls, key] = it;
      if (key !== undefined) (m.k[node.id] = m.k[node.id] || {})[key] = cls; else m.n[node.id] = cls;
    }
    return m;
  }
  const list = a => a.map(x => `<b>${x}</b>`).join(", ");

  class BTree {
    constructor({ order = 4, plus = false, topDown = false } = {}) {
      this.m = order; this.plus = plus; this.topDown = !!topDown && !plus && order % 2 === 0;
      this.maxK = order - 1; this.minK = Math.ceil(order / 2) - 1;
      this.root = new BNode(true); this.frames = []; this.rec = true;
      this.stats = { splits: 0, merges: 0, borrows: 0 };
    }
    static build(keys, opts) { const t = new BTree(opts); t.rec = false; keys.forEach(k => t.insert(k)); t.rec = true; t.stats = { splits: 0, merges: 0, borrows: 0 }; return t; }

    /* ---------- kare kaydı ---------- */
    snap(n = this.root) { return { id: n.id, keys: n.keys.slice(), leaf: n.leaf, kids: n.leaf ? [] : n.kids.map(c => this.snap(c)) }; }
    emit(msg, marks = mk(), tag) { if (this.rec) this.frames.push({ tree: this.snap(), msg, marks, tag }); }
    take() { const f = this.frames; this.frames = []; return f; }

    /* ---------- yardımcılar ---------- */
    pos(n, k) { let i = 0; while (i < n.keys.length && k > n.keys[i]) i++; return i; }          // ilk ≥ k
    cidx(n, k) { let i = 0; while (i < n.keys.length && k >= n.keys[i]) i++; return i; }        // B+: eşitse sağ
    child(n, k) { return this.plus ? this.cidx(n, k) : this.pos(n, k); }
    height() { let h = 0, n = this.root; while (n) { h++; n = n.leaf ? null : n.kids[0]; } return h; }
    count(n = this.root) { return n.keys.length + (n.leaf ? 0 : n.kids.reduce((s, c) => s + this.count(c), 0)); }
    nodes(n = this.root) { return 1 + (n.leaf ? 0 : n.kids.reduce((s, c) => s + this.nodes(c), 0)); }
    keys(n = this.root, out = []) {
      if (this.plus) { let l = this.root; while (!l.leaf) l = l.kids[0]; for (; l; l = l.next) out.push(...l.keys); return out; }
      if (n.leaf) { out.push(...n.keys); return out; }
      n.kids.forEach((c, i) => { this.keys(c, out); if (i < n.keys.length) out.push(n.keys[i]); });
      return out;
    }
    has(k) { let n = this.root; for (;;) { const i = this.pos(n, k); if (n.keys[i] === k && (!this.plus || n.leaf)) return true; if (n.leaf) return false; n = n.kids[this.child(n, k)]; } }
    minOf(n) { while (!n.leaf) n = n.kids[0]; return n.keys[0]; }
    kind(n) { return this.m === 4 ? `${n.keys.length + 1}-düğüm` : `${n.keys.length} anahtarlı düğüm`; }

    descMsg(n, k, ci) {
      const ks = n.keys, L = ks.length;
      if (this.plus && ci > 0 && ks[ci - 1] === k) return `${k} = ${k} → B+ ağacında eşit anahtar <b>sağdaki</b> alt ağaçtadır, sağa in.`;
      if (ci === 0) return `${k} &lt; ${ks[0]} → en soldaki çocuğa in.`;
      if (ci === L) return `${k} ${this.plus ? "≥" : "&gt;"} ${ks[L - 1]} → en sağdaki çocuğa in.`;
      return `${ks[ci - 1]} ${this.plus ? "≤" : "&lt;"} ${k} &lt; ${ks[ci]} → ${ks[ci - 1]} ile ${ks[ci]} arasındaki çocuğa in.`;
    }

    /* ---------- arama ---------- */
    search(k) {
      this.emit(`<b>Ara(${k})</b>: kökten başlanır; her düğümde anahtarlar soldan sağa karşılaştırılır.`, mk(), "op");
      let n = this.root, steps = 0;
      for (;;) {
        steps++;
        const i = this.pos(n, k);
        if (n.keys[i] === k && (!this.plus || n.leaf)) {
          this.emit(`${k} bu düğümde bulundu (${steps} düğüm ziyaret edildi).`, mk([n, "found"], [n, "found", k]), "done");
          return true;
        }
        if (n.leaf) {
          this.emit(`${k} yaprakta yok → ağaçta <b>bulunmuyor</b> (${steps} düğüm ziyaret edildi).`, mk([n, "under"]), "done");
          return false;
        }
        if (this.plus && n.keys[i] === k) this.emit(`${k} iç düğümde görüldü ama B+ ağacında iç düğümler yalnızca <b>yol gösterir</b>; veri yapraktadır.`, mk([n, "cur", k]));
        const ci = this.child(n, k);
        this.emit(this.descMsg(n, k, ci), mk([n, "cur"]));
        n = n.kids[ci];
      }
    }

    /* B+: [a, b] aralığındaki anahtarlar — yaprak zinciri üzerinden */
    range(a, b) {
      if (!this.plus) return [];
      this.emit(`<b>Aralık(${a} … ${b})</b>: önce ${a} için yaprağa inilir, sonra yapraklar <b>bağlı liste</b> boyunca sağa doğru taranır.`, mk(), "op");
      let n = this.root;
      while (!n.leaf) { const ci = this.cidx(n, a); this.emit(this.descMsg(n, a, ci), mk([n, "cur"])); n = n.kids[ci]; }
      const out = [];
      for (; n; n = n.next) {
        const got = n.keys.filter(x => x >= a && x <= b);
        out.push(...got);
        const marks = mk([n, "cur"], ...got.map(x => [n, "found", x]));
        const past = n.keys.length && n.keys[n.keys.length - 1] > b;
        this.emit(got.length ? `Bu yaprakta aralıkta kalanlar: ${list(got)}.${past ? ` ${b} aşıldı, tarama biter.` : " Sonraki yaprağa geçilir (→)."}` : `Bu yaprakta aralıkta anahtar yok.${past ? " Tarama biter." : " Sonraki yaprağa geçilir (→)."}`, marks);
        if (past) break;
      }
      this.emit(`Sonuç: ${out.length ? list(out) : "boş küme"}. İç düğümlere geri dönmeye gerek kalmadı.`, mk(), "done");
      return out;
    }

    /* ---------- ekleme ---------- */
    insert(k) {
      this.emit(`<b>Ekle(${k})</b>: önce ${k} için uygun yaprak aranır.`, mk(), "op");
      if (this.topDown) return this.insertTopDown(k);
      const path = []; let n = this.root;
      while (!n.leaf) {
        const i = this.pos(n, k);
        if (!this.plus && n.keys[i] === k) { this.emit(`${k} zaten ağaçta; anahtarlar tekil tutulduğu için eklenmez.`, mk([n, "found", k]), "done"); return false; }
        const ci = this.child(n, k);
        this.emit(this.descMsg(n, k, ci), mk([n, "cur"]));
        path.push(n); n = n.kids[ci];
      }
      const i = this.pos(n, k);
      if (n.keys[i] === k) { this.emit(`${k} zaten ağaçta; anahtarlar tekil tutulduğu için eklenmez.`, mk([n, "found", k]), "done"); return false; }
      n.keys.splice(i, 0, k);
      this.emit(`${k} yaprağa, sıralı konumuna eklendi.`, mk([n, "cur"], [n, "new", k]));
      while (n.keys.length > this.maxK) {
        this.emit(`<b>Taşma!</b> Düğümde ${n.keys.length} anahtar var; en fazla ${this.maxK} olabilir. Düğüm <b>bölünecek</b>.`, mk([n, "over"]), "overflow");
        const parent = path.pop() || null;
        this.split(n, parent);
        if (!parent) break;
        n = parent;
      }
      this.emit(`Ekleme tamamlandı. Tüm yapraklar hâlâ aynı derinlikte.`, mk(), "done");
      return true;
    }

    insertTopDown(k) {
      if (this.root.keys.length === this.maxK) {
        this.emit(`Kök bir <b>4-düğüm</b> (dolu). Yukarıdan aşağı yöntemde inmeden önce bölünür.`, mk([this.root, "over"]), "overflow");
        this.split(this.root, null);
      }
      let n = this.root;
      for (;;) {
        const i = this.pos(n, k);
        if (n.keys[i] === k) { this.emit(`${k} zaten ağaçta; eklenmez.`, mk([n, "found", k]), "done"); return false; }
        if (n.leaf) {
          n.keys.splice(i, 0, k);
          this.emit(`${k} yaprağa eklendi. Yaprak dolu olamazdı, çünkü yolda karşılaşılan her 4-düğüm önceden bölündü.`, mk([n, "cur"], [n, "new", k]));
          break;
        }
        let c = n.kids[i];
        this.emit(this.descMsg(n, k, i), mk([n, "cur"]));
        if (c.keys.length === this.maxK) {
          this.emit(`İnilecek çocuk bir <b>4-düğüm</b>. Önce bölünür; ortancası ebeveyne çıkar. Ebeveyn dolu olamaz, çünkü o da önceden bölündü.`, mk([c, "over"]), "overflow");
          this.split(c, n);
          const j = this.pos(n, k);
          if (n.keys[j] === k) { this.emit(`${k} zaten ağaçta; eklenmez.`, mk([n, "found", k]), "done"); return false; }
          c = n.kids[j];
        }
        n = c;
      }
      this.emit(`Ekleme tamamlandı. Tüm yapraklar hâlâ aynı derinlikte.`, mk(), "done");
      return true;
    }

    split(n, parent) {
      const right = new BNode(n.leaf); let up, msg;
      if (this.plus && n.leaf) {
        right.keys = n.keys.splice(Math.floor(this.m / 2));
        up = right.keys[0];
        right.next = n.next; n.next = right;
        msg = `Yaprak ikiye ayrıldı. Sağ yaprağın ilk anahtarı <b>${up}</b> üst düğüme <b>kopyalanır</b>; veri yaprakta kalır.`;
      } else {
        const mid = Math.floor((n.keys.length - 1) / 2);
        up = n.keys[mid];
        right.keys = n.keys.splice(mid + 1); n.keys.pop();
        if (!n.leaf) right.kids = n.kids.splice(mid + 1);
        msg = `Ortanca anahtar <b>${up}</b> üst düğüme <b>taşınır</b>; solundakiler ve sağındakiler iki ayrı düğüm olur.`;
      }
      this.stats.splits++;
      if (!parent) {
        const r = new BNode(false); r.keys = [up]; r.kids = [n, right]; this.root = r;
        this.emit(msg + ` Bölünen düğüm kökse, <b>yeni bir kök</b> oluşur ve ağacın yüksekliği 1 artar.`, mk([r, "new"], [n, "split"], [right, "split"]), "split");
        return r;
      }
      const ci = parent.kids.indexOf(n);
      parent.keys.splice(ci, 0, up); parent.kids.splice(ci + 1, 0, right);
      this.emit(msg, mk([parent, "cur"], [parent, "new", up], [n, "split"], [right, "split"]), "split");
      return parent;
    }

    /* ---------- silme ---------- */
    remove(k) {
      this.emit(`<b>Sil(${k})</b>: önce ${k} aranır.`, mk(), "op");
      const path = []; let n = this.root;
      for (;;) {
        const i = this.pos(n, k);
        if (n.keys[i] === k && (!this.plus || n.leaf)) break;
        if (n.leaf) { this.emit(`${k} ağaçta yok; silinecek bir şey bulunamadı.`, mk([n, "under"]), "done"); return false; }
        const ci = this.child(n, k);
        this.emit(this.descMsg(n, k, ci), mk([n, "cur"]));
        path.push(n); n = n.kids[ci];
      }
      let leaf = n;
      if (!n.leaf) {
        const i = n.keys.indexOf(k);
        this.emit(`${k} bir <b>iç düğümde</b> bulundu. İç düğümden doğrudan silinmez; yerine <b>öncülü</b> (sol alt ağacın en büyüğü) konacak.`, mk([n, "found", k]), "internal");
        path.push(n); let p = n.kids[i];
        while (!p.leaf) { path.push(p); p = p.kids[p.kids.length - 1]; }
        const pred = p.keys[p.keys.length - 1];
        this.emit(`Öncül, sol alt ağaçta hep sağa inilerek bulunur: <b>${pred}</b>.`, mk([n, "found", k], [p, "cur", pred]));
        p.keys.pop(); n.keys[i] = pred;
        this.emit(`${pred}, ${k} yerine yazıldı ve yapraktan çıkarıldı. Artık sorun (varsa) yapraktadır.`, mk([n, "new", pred], [p, "cur"]));
        leaf = p;
      } else {
        n.keys.splice(n.keys.indexOf(k), 1);
        this.emit(`${k} yapraktan silindi.`, mk([n, "cur"]));
      }
      this.fixUnder(leaf, path);
      if (this.plus) this.refreshSeps(k);
      this.emit(`Silme tamamlandı.`, mk(), "done");
      return true;
    }

    fixUnder(n, path) {
      while (n !== this.root && n.keys.length < this.minK) {
        const parent = path.pop(), ci = parent.kids.indexOf(n);
        const L = ci > 0 ? parent.kids[ci - 1] : null, R = ci < parent.kids.length - 1 ? parent.kids[ci + 1] : null;
        this.emit(`<b>Yetersizlik!</b> Düğümde ${n.keys.length} anahtar kaldı; kök dışındaki düğümlerde en az ${this.minK} olmalı. Kardeşlere bakılır.`, mk([n, "under"], [L, "cur"], [R, "cur"]), "underflow");
        if (L && L.keys.length > this.minK) { this.borrowLeft(parent, ci); return; }
        if (R && R.keys.length > this.minK) { this.borrowRight(parent, ci); return; }
        this.emit(`Kardeşlerde fazladan anahtar yok (hepsi en az sayıda). Ödünç alınamaz → <b>birleştirme</b> yapılacak.`, mk([n, "under"], [L || R, "merge"]));
        if (L) this.merge(parent, ci - 1); else this.merge(parent, ci);
        n = parent;
      }
      if (n === this.root && !n.leaf && n.keys.length === 0) {
        this.root = n.kids[0];
        this.emit(`Kök boşaldı. Tek çocuğu yeni kök olur ve ağacın yüksekliği 1 <b>azalır</b>.`, mk([this.root, "new"]), "shrink");
      }
    }

    borrowLeft(parent, ci) {
      const n = parent.kids[ci], L = parent.kids[ci - 1]; this.stats.borrows++;
      if (this.plus && n.leaf) {
        const x = L.keys.pop(); n.keys.unshift(x); const old = parent.keys[ci - 1]; parent.keys[ci - 1] = n.keys[0];
        this.emit(`<b>Sol kardeşten ödünç:</b> sol yaprağın en büyüğü ${x} bu yaprağa taşındı. Ayırıcı ${old} → <b>${n.keys[0]}</b> olarak güncellendi (sağ yaprağın yeni ilk anahtarı).`, mk([n, "borrow"], [n, "new", x], [L, "borrow"], [parent, "new", n.keys[0]]), "borrowL");
        return;
      }
      const sep = parent.keys[ci - 1], x = L.keys.pop();
      n.keys.unshift(sep); parent.keys[ci - 1] = x;
      if (!n.leaf) n.kids.unshift(L.kids.pop());
      this.emit(`<b>Sol kardeşten ödünç (döndürme):</b> ayırıcı ${sep} aşağı, bu düğüme iner; sol kardeşin en büyüğü ${x} ayırıcının yerine çıkar.${n.leaf ? "" : " Sol kardeşin en sağdaki çocuğu da bu düğüme geçer."}`, mk([n, "borrow"], [n, "new", sep], [L, "borrow"], [parent, "new", x]), "borrowL");
    }

    borrowRight(parent, ci) {
      const n = parent.kids[ci], R = parent.kids[ci + 1]; this.stats.borrows++;
      if (this.plus && n.leaf) {
        const x = R.keys.shift(); n.keys.push(x); const old = parent.keys[ci]; parent.keys[ci] = R.keys[0];
        this.emit(`<b>Sağ kardeşten ödünç:</b> sağ yaprağın en küçüğü ${x} bu yaprağa taşındı. Ayırıcı ${old} → <b>${R.keys[0]}</b> olarak güncellendi.`, mk([n, "borrow"], [n, "new", x], [R, "borrow"], [parent, "new", R.keys[0]]), "borrowR");
        return;
      }
      const sep = parent.keys[ci], x = R.keys.shift();
      n.keys.push(sep); parent.keys[ci] = x;
      if (!n.leaf) n.kids.push(R.kids.shift());
      this.emit(`<b>Sağ kardeşten ödünç (döndürme):</b> ayırıcı ${sep} aşağı, bu düğüme iner; sağ kardeşin en küçüğü ${x} ayırıcının yerine çıkar.${n.leaf ? "" : " Sağ kardeşin en soldaki çocuğu da bu düğüme geçer."}`, mk([n, "borrow"], [n, "new", sep], [R, "borrow"], [parent, "new", x]), "borrowR");
    }

    merge(parent, i) {
      const A = parent.kids[i], B = parent.kids[i + 1], sep = parent.keys[i]; this.stats.merges++;
      if (this.plus && A.leaf) {
        A.keys.push(...B.keys); A.next = B.next;
        parent.keys.splice(i, 1); parent.kids.splice(i + 1, 1);
        this.emit(`<b>Yaprak birleştirme:</b> iki yaprak tek yaprakta toplandı ve bağlı liste yeniden bağlandı. Aradaki ayırıcı ${sep} artık gereksiz, üst düğümden <b>silindi</b>.`, mk([A, "merge"], [parent, "cur"]), "merge");
        return;
      }
      A.keys.push(sep, ...B.keys); if (!A.leaf) A.kids.push(...B.kids);
      parent.keys.splice(i, 1); parent.kids.splice(i + 1, 1);
      this.emit(`<b>Birleştirme:</b> sol düğüm + ayırıcı <b>${sep}</b> + sağ düğüm tek düğümde toplandı. Ayırıcı üst düğümden aşağı indi; üst düğüm bir anahtar kaybetti.`, mk([A, "merge"], [A, "new", sep], [parent, "cur"]), "merge");
    }

    /* B+: silinen anahtarın iç düğümlerde kalan kopyasını güncelle (ayırıcı = sağ alt ağacın en küçüğü). */
    refreshSeps(k) {
      const changed = [];
      const walk = n => {
        if (n.leaf) return;
        n.kids.forEach(walk);
        for (let j = 0; j < n.keys.length; j++) {
          const v = this.minOf(n.kids[j + 1]);
          if (n.keys[j] !== v) { changed.push([n, n.keys[j], v]); n.keys[j] = v; }
        }
      };
      walk(this.root);
      if (changed.length) {
        const [n0, oldV, newV] = changed[0];
        this.emit(`İç düğümde silinen ${oldV === k ? k : oldV} anahtarının <b>kopyası</b> kalmıştı. Yerine sağ alt ağacın yeni en küçüğü <b>${newV}</b> yazıldı. (Bırakılsaydı da arama doğru çalışırdı, ama ayırıcıları güncel tutmak daha anlaşılırdır.)`, mk(...changed.map(([n, , v]) => [n, "new", v]), [n0, "cur"]), "sep");
      }
    }

    /* ---------- değişmez denetimi (test için) ---------- */
    check() {
      const leafDepth = new Set(), self = this;
      (function walk(n, depth, lo, hi) {
        const ks = n.keys;
        for (let i = 1; i < ks.length; i++) if (!(ks[i - 1] < ks[i])) throw new Error("sıra");
        if (ks.length > self.maxK) throw new Error("taşma");
        if (n !== self.root && ks.length < self.minK) throw new Error("yetersiz");
        if (lo !== undefined && ks.length && ks[0] < lo) throw new Error("alt sınır");
        if (hi !== undefined && ks.length && ks[ks.length - 1] >= hi) throw new Error("üst sınır");
        if (n.leaf) { leafDepth.add(depth); return; }
        if (n.kids.length !== ks.length + 1) throw new Error("çocuk sayısı");
        n.kids.forEach((c, i) => walk(c, depth + 1, i ? ks[i - 1] : lo, i < ks.length ? ks[i] : hi));
        if (self.plus) ks.forEach((x, j) => { if (self.minOf(n.kids[j + 1]) !== x) throw new Error("B+ ayırıcı"); });
      })(this.root, 0);
      if (leafDepth.size > 1) throw new Error("yaprak derinliği");
      if (this.plus) {
        const order = []; (function lv(n) { if (n.leaf) order.push(n); else n.kids.forEach(lv); })(this.root);
        order.forEach((l, i) => { if (l.next !== (order[i + 1] || null)) throw new Error("yaprak zinciri"); });
      }
      return true;
    }
  }

  g.BTree = BTree;
  g.bmk = mk;
})(typeof window !== "undefined" ? window : globalThis);
