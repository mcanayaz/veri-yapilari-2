/* Ders sayfalarına sağ altta yüzen "Tüm uygulamalar" bağlantısı ekler.
   Kullanım: <script src="../portal-link.js" defer></script> */
(function () {
  "use strict";
  if (document.getElementById("portal-link")) return;

  var style = document.createElement("style");
  style.textContent =
    "#portal-link{position:fixed;right:18px;bottom:18px;z-index:2147483000;display:inline-flex;align-items:center;gap:8px;" +
    "padding:10px 16px 10px 12px;border-radius:999px;font:600 14px/1 'Segoe UI',system-ui,-apple-system,Roboto,Arial,sans-serif;" +
    "color:#4338ca;text-decoration:none;background:rgba(255,255,255,.92);border:1px solid rgba(99,102,241,.35);" +
    "box-shadow:0 8px 24px rgba(30,36,64,.18);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);" +
    "transition:transform .2s,box-shadow .25s,background .25s}" +
    "#portal-link:hover{transform:translateY(-2px);background:#fff;box-shadow:0 12px 30px rgba(79,70,229,.28)}" +
    "#portal-link:focus-visible{outline:3px solid rgba(79,70,229,.5);outline-offset:3px}" +
    "#portal-link .pl-ico{display:grid;place-items:center;width:26px;height:26px;border-radius:50%;color:#fff;" +
    "background:linear-gradient(135deg,#4f46e5,#7c3aed 55%,#db2777)}" +
    "@media (max-width:640px){#portal-link{right:12px;bottom:12px;padding:6px}#portal-link .pl-txt{display:none}" +
    "#portal-link .pl-ico{width:34px;height:34px}}" +
    "@media print{#portal-link{display:none}}" +
    "@media (prefers-reduced-motion:reduce){#portal-link{transition:none}}";
  document.head.appendChild(style);

  var a = document.createElement("a");
  a.id = "portal-link";
  /* Portal, bu betiğin bulunduğu ortak/ klasörünün bir üstündedir; sayfa hangi derinlikte olursa olsun doğru adresi bulur. */
  var me = document.currentScript && document.currentScript.src;
  a.href = me ? new URL("../index.html", me).href : "../index.html";
  a.title = "Tüm ders uygulamalarına dön";
  a.setAttribute("aria-label", "Tüm ders uygulamalarına dön");
  a.innerHTML =
    '<span class="pl-ico" aria-hidden="true"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/>' +
    '<rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>' +
    '<rect x="14" y="14" width="7" height="7" rx="1.5"/></svg></span><span class="pl-txt">Tüm uygulamalar</span>';
  document.body.appendChild(a);
})();
