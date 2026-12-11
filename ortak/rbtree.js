/* =========================================================
   Kırmızı-siyah ağaç motoru (ekleme ve silme düzeltmeleri dahil)
   Her adımda ağacın anlık görüntüsü "kare" olarak kaydedilir.
   NIL yapraklar null ile temsil edilir; rengi siyah sayılır.
   ========================================================= */
(function (g) {
  "use strict";
  let RID = 0;
  class RNode { constructor(key) { this.id = "r" + (++RID); this.key = key; this.c = "R"; this.l = null; this.r = null; this.p = null; } }
  const col = n => (n ? n.c : "B");
  const cname = n => (col(n) === "R" ? "kırmızı" : "siyah");
  const nm = n => (n ? `<b>${n.key}</b>` : "<b>NIL</b>");

  /* işaretler: [düğüm, sınıf]; çift siyah: { db: düğüm } ya da { dbNil: [ebeveyn, "l"|"r"] } */
  function mk(...items) {
    const m = { n: {} };
    for (const it of items) {
      if (!it) continue;
      if (it.db !== undefined || it.dbNil) { if (it.db) m.db = it.db.id; if (it.dbNil) m.dbNil = [it.dbNil[0].id, it.dbNil[1]]; continue; }
      if (it[0]) m.n[it[0].id] = it[1];
    }
    return m;
  }

  class RBTree {
    constructor() { this.root = null; this.frames = []; this.rec = true; this.stats = { rotations: 0, recolors: 0 }; }
    static build(keys) { const t = new RBTree(); t.rec = false; keys.forEach(k => t.insert(k)); t.rec = true; t.stats = { rotations: 0, recolors: 0 }; return t; }

    snap(n = this.root) { return n ? { id: n.id, key: n.key, c: n.c, l: this.snap(n.l), r: this.snap(n.r) } : null; }
    emit(msg, marks = mk(), tag) { if (this.rec) this.frames.push({ tree: this.snap(), msg, marks, tag }); }
    take() { const f = this.frames; this.frames = []; return f; }

    height(n = this.root) { return n ? 1 + Math.max(this.height(n.l), this.height(n.r)) : 0; }
    count(n = this.root) { return n ? 1 + this.count(n.l) + this.count(n.r) : 0; }
    blackHeight() { let h = 0, n = this.root; while (n) { if (n.c === "B") h++; n = n.l; } return h; }
    keys(n = this.root, out = []) { if (n) { this.keys(n.l, out); out.push(n.key); this.keys(n.r, out); } return out; }
    has(k) { let n = this.root; while (n && n.key !== k) n = k < n.key ? n.l : n.r; return !!n; }

    rotL(x) {
      const y = x.r; x.r = y.l; if (y.l) y.l.p = x;
      y.p = x.p; if (!x.p) this.root = y; else if (x === x.p.l) x.p.l = y; else x.p.r = y;
      y.l = x; x.p = y; this.stats.rotations++;
    }
    rotR(x) {
      const y = x.l; x.l = y.r; if (y.r) y.r.p = x;
      y.p = x.p; if (!x.p) this.root = y; else if (x === x.p.r) x.p.r = y; else x.p.l = y;
      y.r = x; x.p = y; this.stats.rotations++;
    }
    rot(x, dir) { dir === "L" ? this.rotL(x) : this.rotR(x); }

    descend(k, verb) {
      let n = this.root, last = null;
      while (n) {
        if (k === n.key) return { node: n, last };
        last = n;
        const left = k < n.key;
        this.emit(`${k} ${left ? "&lt;" : "&gt;"} ${n.key} → ${left ? "sola" : "sağa"} in.`, mk([n, "cur"]));
        n = left ? n.l : n.r;
      }
      return { node: null, last };
    }

    search(k) {
      this.emit(`<b>Ara(${k})</b>: sıradan bir ikili arama ağacı araması; renkler aramayı etkilemez.`, mk(), "op");
      const { node } = this.descend(k);
      if (node) this.emit(`${k} bulundu.`, mk([node, "found"]), "done");
      else this.emit(`${k} ağaçta yok (NIL'e ulaşıldı).`, mk(), "done");
      return !!node;
    }

    /* ---------- ekleme ---------- */
    insert(k) {
      this.emit(`<b>Ekle(${k})</b>: önce sıradan BST eklemesi yapılır.`, mk(), "op");
      const { node, last } = this.descend(k);
      if (node) { this.emit(`${k} zaten ağaçta; eklenmez.`, mk([node, "found"]), "done"); return false; }
      const z = new RNode(k);
      z.p = last;
      if (!last) this.root = z; else if (k < last.key) last.l = z; else last.r = z;
      this.emit(`${k} <b>kırmızı</b> olarak eklendi. Yeni düğüm hep kırmızı başlar, böylece hiçbir yolun siyah yüksekliği değişmez.`, mk([z, "new"]));
      this.fixInsert(z);
      this.emit(`Ekleme tamamlandı. Beş kuralın hepsi sağlanıyor.`, mk(), "done");
      return true;
    }

    fixInsert(z) {
      while (z.p && z.p.c === "R") {
        const p = z.p, gp = p.p, pLeft = p === gp.l, u = pLeft ? gp.r : gp.l;
        this.emit(`<b>Kırmızı-kırmızı ihlali:</b> ${nm(z)} ve ebeveyni ${nm(p)} kırmızı. Amcaya bakılır: ${nm(u)} (${cname(u)}).`, mk([z, "x"], [p, "cur"], [u, "uncle"], [gp, "g"]));
        if (col(u) === "R") {
          p.c = "B"; u.c = "B"; gp.c = "R"; this.stats.recolors++;
          this.emit(`<b>Durum 1 — amca kırmızı:</b> ebeveyn ve amca <b>siyaha</b>, büyükbaba ${nm(gp)} <b>kırmızıya</b> boyanır. Döndürme yok. Sorun büyükbabaya taşınmış olabilir, oradan devam edilir.`, mk([p, "cur"], [u, "uncle"], [gp, "x"]), "ins1");
          z = gp; continue;
        }
        if ((pLeft && z === p.r) || (!pLeft && z === p.l)) {
          this.emit(`<b>Durum 2 — amca siyah, üçgen:</b> ${nm(z)}, ${nm(p)} ve ${nm(gp)} bir üçgen (zikzak) oluşturuyor. ${nm(p)} etrafında ${pLeft ? "sola" : "sağa"} döndürülerek <b>düz çizgiye</b> çevrilir.`, mk([z, "x"], [p, "cur"], [gp, "g"]), "ins2");
          this.rot(p, pLeft ? "L" : "R");
          this.emit(`Döndürme bitti. Artık ${nm(p)} alt düğüm, ${nm(z)} onun ebeveyni; bu bir düz çizgi (Durum 3).`, mk([p, "x"], [z, "cur"], [gp, "g"]));
          z = p;
        }
        const p2 = z.p;
        this.emit(`<b>Durum 3 — amca siyah, düz çizgi:</b> büyükbaba ${nm(gp)} etrafında ${pLeft ? "sağa" : "sola"} döndürülür, sonra ${nm(p2)} siyaha, ${nm(gp)} kırmızıya boyanır.`, mk([z, "x"], [p2, "cur"], [gp, "g"]), "ins3");
        this.rot(gp, pLeft ? "R" : "L");
        p2.c = "B"; gp.c = "R"; this.stats.recolors++;
        this.emit(`${nm(p2)} alt ağacın yeni kökü oldu ve siyah; iki çocuğu kırmızı. İhlal giderildi.`, mk([p2, "found"], [z, "cur"], [gp, "cur"]));
        break;
      }
      if (this.root.c === "R") {
        this.root.c = "B";
        this.emit(`Kök kırmızı olamaz (Kural 2) → ${nm(this.root)} siyaha boyanır. Bu, tüm yolların siyah yüksekliğini aynı anda 1 artırır, dengeyi bozmaz.`, mk([this.root, "found"]), "rootBlack");
      }
    }

    /* ---------- silme ---------- */
    remove(k) {
      this.emit(`<b>Sil(${k})</b>: önce ${k} aranır.`, mk(), "op");
      const { node } = this.descend(k);
      if (!node) { this.emit(`${k} ağaçta yok.`, mk(), "done"); return false; }
      let d = node;
      if (node.l && node.r) {
        let s = node.r; while (s.l) s = s.l;
        this.emit(`${nm(node)} iki çocuklu. Yerine <b>ardılı</b> (sağ alt ağacın en küçüğü) ${nm(s)} geçecek: anahtarlar yer değiştirir, sonra ardıl düğüm silinir.`, mk([node, "found"], [s, "cur"]), "two");
        node.key = s.key;
        this.emit(`${nm(node)} artık ${s.key} anahtarını taşıyor. Silinecek olan, en fazla bir çocuklu ardıl düğüm.`, mk([node, "new"], [s, "x"]));
        d = s;
      }
      const child = d.l || d.r;
      if (d.c === "R") {
        this.replace(d, child);
        this.emit(`Silinen düğüm <b>kırmızıydı</b>: hiçbir yolun siyah yüksekliği değişmedi, düzeltme gerekmez.`, mk(), "redLeaf");
      } else if (col(child) === "R") {
        this.replace(d, child); child.c = "B"; this.stats.recolors++;
        this.emit(`Silinen siyah düğümün yerine <b>kırmızı</b> çocuğu ${nm(child)} geçti ve <b>siyaha</b> boyandı. Kaybolan siyah böylece geri kazanıldı.`, mk([child, "found"]), "blackRedChild");
      } else if (!d.p) {
        this.root = null;
        this.emit(`Kök silindi; ağaç boş.`, mk(), "empty");
      } else {
        const xp = d.p, side = d === xp.l ? "l" : "r";
        this.emit(`${nm(d)} <b>siyah</b> bir yaprak. Silinince o yoldaki siyah sayısı 1 azalır. Yerine geçen NIL'e <b>çift siyah</b> denir: fazladan bir siyahı "taşıması" gerekir.`, mk([d, "x"]), "dbStart");
        this.replace(d, null);
        this.fixDelete(null, xp, side);
      }
      this.emit(`Silme tamamlandı. Beş kuralın hepsi sağlanıyor.`, mk(), "done");
      return true;
    }

    replace(u, v) { if (!u.p) this.root = v; else if (u === u.p.l) u.p.l = v; else u.p.r = v; if (v) v.p = u.p; }

    fixDelete(x, xp, side) {
      const db = () => (x ? { db: x } : { dbNil: [xp, side] });
      while (x !== this.root && col(x) === "B") {
        const left = side === "l";
        let w = left ? xp.r : xp.l;
        this.emit(`Çift siyah ${x ? nm(x) : "NIL"} konumunda. Kardeşi ${nm(w)} (${cname(w)}) incelenir.`, mk(db(), [w, "cur"], [xp, "g"]));
        if (col(w) === "R") {
          w.c = "B"; xp.c = "R"; this.rot(xp, left ? "L" : "R"); this.stats.recolors++;
          w = left ? xp.r : xp.l;
          this.emit(`<b>Durum 1 — kardeş kırmızı:</b> kardeş siyaha, ebeveyn ${nm(xp)} kırmızıya boyanıp ebeveyn etrafında ${left ? "sola" : "sağa"} döndürüldü. Artık kardeş ${nm(w)} siyah; Durum 2, 3 ya da 4'e geçilir.`, mk(db(), [w, "cur"], [xp, "g"]), "del1");
        }
        const near = left ? w.l : w.r, far = left ? w.r : w.l;
        if (col(near) === "B" && col(far) === "B") {
          w.c = "R"; this.stats.recolors++;
          const wasRed = xp.c === "R";
          this.emit(`<b>Durum 2 — kardeş siyah, iki çocuğu da siyah:</b> kardeş ${nm(w)} kırmızıya boyanır; fazladan siyah ebeveyn ${nm(xp)} düğümüne çıkar.${wasRed ? ` Ebeveyn kırmızı olduğu için siyaha boyanır ve iş biter.` : ` Ebeveyn zaten siyah; çift siyah artık o, yukarıda devam edilir.`}`, mk([w, "cur"], { db: xp }), "del2");
          x = xp; xp = x.p; side = xp && x === xp.l ? "l" : "r";
          continue;
        }
        if (col(far) === "B") {
          near.c = "B"; w.c = "R"; this.rot(w, left ? "R" : "L"); this.stats.recolors++;
          this.emit(`<b>Durum 3 — kardeş siyah, yakın çocuğu kırmızı, uzak çocuğu siyah:</b> yakın çocuk ${nm(near)} siyaha, kardeş kırmızıya boyanıp kardeş etrafında ${left ? "sağa" : "sola"} döndürüldü. Bu, Durum 4'e dönüştürür.`, mk(db(), [near, "cur"], [w, "cur"]), "del3");
          w = near;
        }
        const far2 = left ? w.r : w.l;
        w.c = xp.c; xp.c = "B"; far2.c = "B"; this.rot(xp, left ? "L" : "R"); this.stats.recolors++;
        this.emit(`<b>Durum 4 — kardeş siyah, uzak çocuğu kırmızı:</b> kardeş ${nm(w)} ebeveynin rengini aldı; ebeveyn ${nm(xp)} ve uzak çocuk ${nm(far2)} siyaha boyandı; ebeveyn etrafında ${left ? "sola" : "sağa"} döndürüldü. Fazladan siyah emildi, iş bitti.`, mk([w, "found"], [xp, "cur"], [far2, "cur"]), "del4");
        return;
      }
      if (x && x.c === "R") {
        x.c = "B"; this.stats.recolors++;
        this.emit(`Çift siyahı taşıyan ${nm(x)} kırmızıydı; <b>siyaha boyanınca</b> fazladan siyah emilir.`, mk([x, "found"]), "absorb");
      } else if (x && x === this.root) {
        this.emit(`Çift siyah köke ulaştı: fazladan siyah atılır, tüm yolların siyah yüksekliği birlikte 1 azalır.`, mk([x, "found"]), "rootDb");
      }
    }

    /* ---------- değişmez denetimi (test için) ---------- */
    check() {
      if (this.root && this.root.c !== "B") throw new Error("kök kırmızı");
      const walk = (n, lo, hi) => {
        if (!n) return 1;
        if ((lo !== undefined && n.key <= lo) || (hi !== undefined && n.key >= hi)) throw new Error("BST");
        if (n.l && n.l.p !== n || n.r && n.r.p !== n) throw new Error("ebeveyn");
        if (n.c === "R" && (col(n.l) === "R" || col(n.r) === "R")) throw new Error("kırmızı-kırmızı");
        const a = walk(n.l, lo, n.key), b = walk(n.r, n.key, hi);
        if (a !== b) throw new Error("siyah yükseklik");
        return a + (n.c === "B" ? 1 : 0);
      };
      walk(this.root);
      return true;
    }
  }

  /* Kırmızı-siyah anlık görüntüsünü eşdeğer 2-3-4 ağacına çevirir:
     her siyah düğüm, kırmızı çocuklarıyla birlikte tek bir çok-anahtarlı düğüm olur. */
  function rbTo234(n) {
    if (!n) return null;
    const keys = [], kids = [];
    if (n.l && n.l.c === "R") { kids.push(n.l.l, n.l.r); keys.push(n.l.key); } else kids.push(n.l);
    keys.push(n.key);
    if (n.r && n.r.c === "R") { keys.push(n.r.key); kids.push(n.r.l, n.r.r); } else kids.push(n.r);
    const leaf = kids.every(c => !c);
    return { id: n.id, keys, leaf, kids: leaf ? [] : kids.map(rbTo234) };
  }

  g.RBTree = RBTree;
  g.rbTo234 = rbTo234;
})(typeof window !== "undefined" ? window : globalThis);
