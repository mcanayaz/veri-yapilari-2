/* Graf dersleri listesi: sayfanın altındaki "önceki / sonraki konu" bağlantılarını üretir. */
(function () {
  "use strict";
  const T = [
    ["graf-yapisi", "Graf Yapısı ve Gösterimi"], ["bfs", "Genişlik Öncelikli Arama (BFS)"], ["dfs", "Derinlik Öncelikli Arama (DFS)"],
    ["graf-renklendirme", "Graf Renklendirme"], ["dijkstra", "Dijkstra"], ["bellman-ford", "Bellman-Ford"],
    ["floyd-warshall", "Floyd-Warshall"], ["johnson", "Johnson"], ["kruskal", "Kruskal"], ["prim", "Prim"], ["sollin", "Sollin (Borůvka)"]
  ];
  const box = document.getElementById("topicNav"); if (!box) return;
  const i = T.findIndex(t => t[0] === box.dataset.slug);
  const a = (t, cls, label) => `<a class="${cls}" href="../${t[0]}/index.html"><small>${label}</small><b>${t[1]}</b></a>`;
  box.innerHTML = (i > 0 ? a(T[i - 1], "prev", "← Önceki konu") : "<span></span>") + (i < T.length - 1 ? a(T[i + 1], "next", "Sonraki konu →") : "");
})();
