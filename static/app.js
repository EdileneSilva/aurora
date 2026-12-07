(function () {
  "use strict";

  // ===================== Réglages =====================
  var T = 84;                                   // taille d'une case de la carte (px)
  var VITESSES = { lente: 90, normale: 55, rapide: 25 };  // ms par mesure affichée
  var PENALITE_INDICE = 0.25;                   // bonne réponse avec indice = 0,75 point
  var MIN_CASES_AXE = 12;                       // largeur mini de l'axe du temps (en cases)
  var NS = "http://www.w3.org/2000/svg";

  var $ = function (id) { return document.getElementById(id); };
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function api(path, body) {
    // Version autonome (aurora.html) : pas de serveur, calculs en JavaScript (local.js)
    if (window.AURORA_LOCAL) return new Promise(function (ok) { ok(window.AURORA_LOCAL(path, body)); });
    var opts = body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {};
    return fetch(path, opts).then(function (r) { return r.json(); });
  }
  function graine() { return String(Math.floor(Math.random() * 1e9)); }

  var REG = Object.assign({ etapes: 8, vitesse: "normale", vars: null, noms: false }, load("aurora.reglages", {}));

  var CFG = null, ZONES = null, GRILLE = null;
  var S = {
    mode: "formation", chemin: [], serie: null, segments: [], n: 30, graine: "",
    shown: 0, total: 1, revealed: 0, hover: null, anim: null,
    playing: false, libre: false,
    mission: null, etape: 0, points: 0, indices: 0, indiceUtilise: false, attente: false, reponses: [], fini: false
  };

  // ===================== Mise à l'échelle de l'écran =====================
  // Paysage : page de 1440×900. Portrait (téléphone debout) : colonne de 820 px de large,
  // dont la hauteur suit la forme de l'écran. Dans les deux cas, on met à l'échelle de l'écran.
  var dispo = null;
  function fit() {
    var iw = innerWidth, ih = innerHeight, portrait = ih > iw * 1.1;
    var W = portrait ? 820 : 1440, H = portrait ? Math.max(1650, Math.round(W * ih / iw)) : 900;
    var root = document.querySelector(".root");
    root.classList.toggle("portrait", portrait);
    root.style.height = H + "px";
    var s = Math.min(iw / W, ih / H);
    $("stage").style.transform = "translate(" + (iw - W * s) / 2 + "px," + (ih - H * s) / 2 + "px) scale(" + s + ")";
    var cle = W + "x" + H;
    if (cle !== dispo) {  // la mise en page a changé : les graphiques doivent être redessinés à leur nouvelle taille
      var avant = dispo; dispo = cle;
      if (avant && CFG) { construireGraphiques(); dessinerGraphiques(); }
    }
  }
  addEventListener("resize", fit);
  fit();

  // ===================== Carte =====================
  function zoneDe(c) { var p = c.split("-"); return GRILLE[+p[0]][+p[1]]; }
  function praticable(l, c) { return l >= 0 && c >= 0 && l < GRILLE.length && c < GRILLE[0].length && GRILLE[l][c] !== "mer"; }
  function voisines(c) {
    var p = c.split("-"), l = +p[0], k = +p[1], out = [];
    [[-1, 0], [0, 1], [1, 0], [0, -1]].forEach(function (d) { if (praticable(l + d[0], k + d[1])) out.push((l + d[0]) + "-" + (k + d[1])); });
    return out;
  }
  function centre(c) { var p = c.split("-"); return [+p[1] * T + T / 2, +p[0] * T + T / 2]; }
  function nomZone(z) { return ZONES[z].nom; }

  var G = {};  // groupes SVG de la carte
  function hash(a) { return ((a * 2654435761) >>> 0) % 997; }

  function decor(g, z, x, y, s, v) {
    var i;
    if (z === "ville") {
      if (v % 5 === 4) { el("rect", { x: x + 2, y: y + 2, width: s - 4, height: s - 4, rx: 4, fill: "#9CC48A" }, g); el("circle", { cx: x + s / 2, cy: y + s / 2, r: 7, fill: "#4E8B4A" }, g); return; }
      var toits = ["#E07A5F", "#6C8EBF", "#F2C14E", "#8E7DBE", "#E9E4DA"];
      el("rect", { x: x + 2, y: y + 2, width: s - 4, height: s - 4, rx: 2, fill: toits[v % 5], stroke: "rgba(0,0,0,.25)" }, g);
      for (i = 0; i < 4; i++) el("rect", { x: x + 6 + (i % 2) * 10, y: y + 6 + Math.floor(i / 2) * 10, width: 5, height: 5, fill: "#fff", opacity: .85 }, g);
    } else if (z === "foret") {
      var verts = ["#4E8B4A", "#3F7A3E", "#5E9B55"];
      [[8, 9, 7], [20, 11, 8], [11, 21, 7], [22, 23, 5]].forEach(function (t, j) { el("circle", { cx: x + t[0], cy: y + t[1], r: t[2], fill: verts[(j + v) % 3] }, g); });
    } else if (z === "campagne") {
      var champs = ["#E3C565", "#B9CF7A", "#D9B45A", "#A8C46E"];
      if (v % 4 === 2) {
        el("rect", { x: x + 4, y: y + 10, width: 20, height: 14, fill: "#B5483B" }, g);
        el("path", { d: "M" + (x + 2) + " " + (y + 11) + " L" + (x + 14) + " " + (y + 3) + " L" + (x + 26) + " " + (y + 11) + "Z", fill: "#7A2E25" }, g);
        return;
      }
      el("rect", { x: x + 1, y: y + 1, width: s - 2, height: s - 2, rx: 2, fill: champs[v % 4] }, g);
      for (i = 1; i < 4; i++) el("line", { x1: x + 2, y1: y + i * 7, x2: x + s - 2, y2: y + i * 7, stroke: "rgba(0,0,0,.14)", "stroke-width": 1.5 }, g);
    } else if (z === "littoral") {
      var p = ["#E07A5F", "#F2C14E", "#6C8EBF"];
      el("rect", { x: x + 4, y: y + 15, width: 9, height: 12, rx: 1, fill: p[(v + 1) % 3], opacity: .8 }, g);
      el("circle", { cx: x + 18, cy: y + 11, r: 8, fill: p[v % 3] }, g);
      el("circle", { cx: x + 18, cy: y + 11, r: 1.5, fill: "#fff" }, g);
    } else if (z === "port") {
      var cont = ["#C0504D", "#4F81BD", "#F79646", "#9BBB59"];
      if (v % 3 === 1) {
        el("path", { d: "M" + (x + 6) + " " + (y + 26) + " V" + (y + 4) + " H" + (x + 26) + " M" + (x + 22) + " " + (y + 4) + " V" + (y + 14), stroke: "#E07A1F", "stroke-width": 3, fill: "none" }, g);
        return;
      }
      for (i = 0; i < 6; i++) el("rect", { x: x + 2 + (i % 2) * 13, y: y + 3 + Math.floor(i / 2) * 8, width: 11, height: 6, fill: cont[(i + v) % 4] }, g);
    } else if (z === "industrie") {
      if (v % 4 === 3) { el("circle", { cx: x + 10, cy: y + 12, r: 8, fill: "#BFB6AC", stroke: "#8A8076" }, g); el("circle", { cx: x + 22, cy: y + 21, r: 5, fill: "#BFB6AC", stroke: "#8A8076" }, g); return; }
      el("rect", { x: x + 2, y: y + 14, width: s - 4, height: s - 15, fill: "#9C8F84" }, g);
      el("path", { d: "M" + (x + 2) + " " + (y + 14) + " l6 -5 v5 l6 -5 v5 l6 -5 v5", fill: "#8A7E74" }, g);
      el("rect", { x: x + s - 8, y: y + 2, width: 4, height: 13, fill: "#6F645C" }, g);
      el("circle", { cx: x + s - 6, cy: y - 1, r: 3, fill: "#9AA0A6", opacity: .6 }, g);
      el("circle", { cx: x + s - 1, cy: y - 4, r: 4, fill: "#9AA0A6", opacity: .45 }, g);
    } else if (z === "aeroport") {
      if (v % 3 === 2) {
        el("path", { d: "M" + (x + 4) + " " + (y + 14) + " H" + (x + 24) + " M" + (x + 15) + " " + (y + 5) + " V" + (y + 23) + " M" + (x + 6) + " " + (y + 10) + " V" + (y + 18), stroke: "#fff", "stroke-width": 3.2, "stroke-linecap": "round" }, g);
        return;
      }
      el("rect", { x: x, y: y + 8, width: s, height: 12, fill: "#6E737A" }, g);
      el("line", { x1: x + 2, y1: y + 14, x2: x + s - 2, y2: y + 14, stroke: "#fff", "stroke-width": 1.5, "stroke-dasharray": "4 3" }, g);
    } else if (z === "autoroute") {
      if (v % 2) el("circle", { cx: x + 10, cy: y + 12, r: 6, fill: "#5E9B55" }, g);
      if (v % 3 === 0) el("circle", { cx: x + 20, cy: y + 18, r: 5, fill: "#4E8B4A" }, g);
    }
  }

  function construireCarte() {
    var svg = $("map"); svg.innerHTML = "";
    var L = GRILLE.length, C = GRILLE[0].length;
    svg.setAttribute("viewBox", "0 0 " + C * T + " " + L * T);
    var defs = el("defs", {}, svg);
    var f = el("filter", { id: "ombre", x: "-20%", y: "-20%", width: "150%", height: "150%" }, defs);
    el("feDropShadow", { dx: 1, dy: 1.6, stdDeviation: 0.9, "flood-color": "#001B43", "flood-opacity": 0.28 }, f);
    var f2 = el("filter", { id: "ombreTrace", x: "-10%", y: "-10%", width: "120%", height: "120%" }, defs);
    el("feDropShadow", { dx: 0, dy: 1.5, stdDeviation: 1.5, "flood-color": "#001B43", "flood-opacity": 0.3 }, f2);
    var gm = el("linearGradient", { id: "degradeMer", x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el("stop", { offset: 0, "stop-color": "#A7D4E4" }, gm);
    el("stop", { offset: 1, "stop-color": "#6FAFCB" }, gm);
    ["cases", "routes", "decor", "trace", "marques", "cand", "noms"].forEach(function (k) { G[k] = el("g", {}, svg); });
    G.decor.setAttribute("filter", "url(#ombre)");
    var l, c, x, y;
    for (l = 0; l < L; l++) for (c = 0; c < C; c++) {
      var z = GRILLE[l][c]; x = c * T; y = l * T;
      if (z === "mer") {
        el("rect", { x: x, y: y, width: T, height: T, fill: "url(#degradeMer)" }, G.cases);
        if (praticable(l - 1, c)) el("path", { d: "M" + x + " " + (y + 4) + " q10.5 6 21 0 t21 0 t21 0 t21 0", stroke: "#fff", "stroke-width": 3, fill: "none", opacity: .75 }, G.cases);
        for (var w = 0; w < 3; w++) el("path", { d: "M" + (x + 10 + (w % 2) * 30) + " " + (y + 20 + w * 22) + " q5 -5 10 0 t10 0", stroke: "#fff", "stroke-width": 1.6, fill: "none", opacity: .7 }, G.cases);
        continue;
      }
      var r = el("rect", { x: x, y: y, width: T, height: T, fill: ZONES[z].couleur }, G.cases);
      el("title", {}, r).textContent = ZONES[z].nom;
      var coins = [[3, 3], [53, 3], [3, 53], [53, 53]];
      coins.forEach(function (co, k) { decor(G.decor, z, x + co[0], y + co[1], 28, hash(l * 31 + c * 7 + k)); });
    }
    // Routes : entre toutes les cases voisines praticables
    var marquages = el("g", {}, G.routes), trottoirs = [];
    for (l = 0; l < L; l++) for (c = 0; c < C; c++) {
      if (!praticable(l, c)) continue;
      [[0, 1], [1, 0]].forEach(function (d) {
        if (!praticable(l + d[0], c + d[1])) return;
        var a = centre(l + "-" + c), b = centre((l + d[0]) + "-" + (c + d[1]));
        var auto = GRILLE[l][c] === "autoroute" && GRILLE[l + d[0]][c + d[1]] === "autoroute";
        trottoirs.push(el("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: "#E9E4DA", "stroke-width": auto ? 27 : 20, "stroke-linecap": "square" }));
        el("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: auto ? "#44484E" : "#5A5F66", "stroke-width": auto ? 22 : 15, "stroke-linecap": "square" }, G.routes);
        el("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: auto ? "#F2C14E" : "#EFEBE3", "stroke-width": 1.4, "stroke-dasharray": "6 6", opacity: .85 }, marquages);
      });
    }
    trottoirs.reverse().forEach(function (t) { G.routes.insertBefore(t, G.routes.firstChild); });
    G.routes.appendChild(marquages);
    // Noms des zones (affichables avec le bouton)
    for (l = 0; l < L; l++) for (c = 0; c < C; c++) if (praticable(l, c)) etiquette(G.noms, l + "-" + c);
    G.noms.style.display = REG.noms ? "" : "none";
    $("btnNoms").classList.toggle("on", !!REG.noms);
    // Camion Aurora (vu de dessus, orienté vers la droite)
    G.camion = el("g", { id: "truck" }, svg);
    G.rot = el("g", { filter: "url(#ombre)" }, G.camion);
    el("rect", { x: -19, y: -10, width: 27, height: 20, rx: 2.5, fill: "#fff", stroke: "#001B43", "stroke-width": 1.3 }, G.rot);
    el("rect", { x: 8, y: -9, width: 11, height: 18, rx: 3.5, fill: "#001B43" }, G.rot);
    el("rect", { x: 14.5, y: -7, width: 3, height: 14, rx: 1, fill: "#9FD3D6" }, G.rot);
    el("circle", { cx: -12, cy: 0, r: 3.6, fill: "#E07A1F" }, G.rot);
    el("rect", { x: -5, y: -5, width: 7, height: 10, rx: 1, fill: "#D6D0C4", stroke: "#8A847A", "stroke-width": .6 }, G.rot);
    el("line", { x1: -12, y1: 0, x2: -12, y2: -7, stroke: "#001B43", "stroke-width": 1.2 }, G.rot);
    el("title", {}, G.camion).textContent = "Aurora, camion-laboratoire";
    G.question = el("g", { display: "none" }, svg);
    el("circle", { cx: 0, cy: 0, r: 13, fill: "#FDB813", stroke: "#fff", "stroke-width": 2.5 }, G.question);
    var q = el("text", { x: 0, y: 6, "text-anchor": "middle", "font-size": 17, "font-weight": 700, fill: "#fff", "font-family": "Arimo, sans-serif" }, G.question);
    q.textContent = "?";
  }

  function etiquette(g, c) {
    var p = c.split("-"), x = +p[1] * T, y = +p[0] * T, txt = nomZone(zoneDe(c));
    var w = txt.length * 5.6 + 10;
    el("rect", { x: x + T / 2 - w / 2, y: y + 4, width: w, height: 15, rx: 4, fill: "#fff", opacity: .93 }, g);
    var t = el("text", { x: x + T / 2, y: y + 15, "text-anchor": "middle", "font-size": 9.5, "font-weight": 600, fill: "#001B43", "font-family": "Arimo, sans-serif" }, g);
    t.textContent = txt;
  }

  function placerCamion(t, glisser) {
    var ch = S.chemin, k = Math.max(0, Math.min(ch.length - 1, t));
    var i0 = Math.floor(k), i1 = Math.min(ch.length - 1, i0 + 1), f = k - i0;
    var a = centre(ch[i0]), b = centre(ch[i1]);
    var x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f;
    var d = i1 > i0 ? [b[0] - a[0], b[1] - a[1]] : (i0 > 0 ? (function () { var p = centre(ch[i0 - 1]); return [a[0] - p[0], a[1] - p[1]]; })() : [1, 0]);
    G.camion.classList.toggle("glide", !!glisser);
    G.camion.style.transform = "translate(" + x + "px," + y + "px)";
    G.rot.setAttribute("transform", "rotate(" + Math.atan2(d[1], d[0]) * 180 / Math.PI + ")");
  }

  // Chemin aux virages arrondis passant par les centres des cases
  function cheminArrondi(pts, r) {
    var d = "M" + pts[0][0] + " " + pts[0][1];
    for (var i = 1; i < pts.length - 1; i++) {
      var p = pts[i], a = pts[i - 1], b = pts[i + 1];
      var u = [Math.sign(p[0] - a[0]), Math.sign(p[1] - a[1])], v = [Math.sign(b[0] - p[0]), Math.sign(b[1] - p[1])];
      if (u[0] === v[0] && u[1] === v[1]) { d += " L" + p[0] + " " + p[1]; continue; }
      if (u[0] === -v[0] && u[1] === -v[1]) { d += " L" + p[0] + " " + p[1]; continue; }  // demi-tour
      d += " L" + (p[0] - u[0] * r) + " " + (p[1] - u[1] * r) + " Q" + p[0] + " " + p[1] + " " + (p[0] + v[0] * r) + " " + (p[1] + v[1] * r);
    }
    var z = pts[pts.length - 1];
    return d + " L" + z[0] + " " + z[1];
  }

  function dessinerTrace(n) {
    G.trace.innerHTML = "";
    var pts = S.chemin.slice(0, n).map(centre);
    if (!pts.length) return;
    var g = el("g", { filter: "url(#ombreTrace)" }, G.trace);
    if (pts.length > 1) {
      var d = cheminArrondi(pts, 18);
      el("path", { d: d, fill: "none", stroke: "#fff", "stroke-width": 11, "stroke-linecap": "round", "stroke-linejoin": "round", opacity: .9 }, g);
      el("path", { d: d, fill: "none", stroke: "#E07A1F", "stroke-width": 6, "stroke-linecap": "round", "stroke-linejoin": "round" }, g);
      // flèches de direction au milieu de chaque tronçon
      for (var i = 0; i < pts.length - 1; i++) {
        var m = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2];
        var ang = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]) * 180 / Math.PI;
        el("path", { d: "M-2.5 -3.2 L1.8 0 L-2.5 3.2", fill: "none", stroke: "#fff", "stroke-width": 1.8, "stroke-linecap": "round", "stroke-linejoin": "round",
          transform: "translate(" + m[0] + "," + m[1] + ") rotate(" + ang + ")" }, G.trace);
      }
    }
    // étapes numérotées (mission) ou petits points (formation)
    for (var k = 1; k < pts.length; k++) {
      if (S.mode === "mission") {
        el("circle", { cx: pts[k][0] + 17, cy: pts[k][1] + 17, r: 8.5, fill: "#fff", stroke: "#E07A1F", "stroke-width": 2 }, G.trace);
        var t = el("text", { x: pts[k][0] + 17, y: pts[k][1] + 20.5, "text-anchor": "middle", "font-size": 10, "font-weight": 700, fill: "#9A3F0A", "font-family": "Arimo, sans-serif" }, G.trace);
        t.textContent = k;
      } else {
        el("circle", { cx: pts[k][0], cy: pts[k][1], r: 3, fill: "#fff", stroke: "#E07A1F", "stroke-width": 1.5 }, G.trace);
      }
    }
    // départ
    var a0 = pts[0], dep = el("g", { transform: "translate(" + (a0[0] - 17) + "," + (a0[1] - 17) + ")", filter: "url(#ombreTrace)" }, G.trace);
    el("circle", { r: 10, fill: "#001B43", stroke: "#fff", "stroke-width": 2.5 }, dep);
    var td = el("text", { y: 4, "text-anchor": "middle", "font-size": 11, "font-weight": 700, fill: "#fff", "font-family": "Arimo, sans-serif" }, dep);
    td.textContent = "D";
    el("title", {}, dep).textContent = "Départ";
  }

  function montrerChoix(cases, couleur, action) {
    G.cand.innerHTML = "";
    cases.forEach(function (c) {
      var p = c.split("-"), x = +p[1] * T, y = +p[0] * T;
      var g = el("g", { class: "cand" }, G.cand);
      el("rect", { class: "hl", x: x + 3, y: y + 3, width: T - 6, height: T - 6, rx: 8, fill: "#FFF6DA", "fill-opacity": .3, stroke: couleur, "stroke-width": 4 }, g);
      etiquette(g, c);
      g.addEventListener("click", function () { action(c); });
    });
  }
  function cacherChoix() { G.cand.innerHTML = ""; }

  function marquerErreur(c) {
    var a = centre(c), g = el("g", { opacity: .9 }, G.marques);
    el("circle", { cx: a[0], cy: a[1] - 20, r: 9, fill: "#B42318", stroke: "#fff", "stroke-width": 2 }, g);
    el("path", { d: "M" + (a[0] - 4) + " " + (a[1] - 24) + " l8 8 m0 -8 l-8 8", stroke: "#fff", "stroke-width": 2.2, "stroke-linecap": "round" }, g);
    el("title", {}, g).textContent = "Votre réponse (fausse)";
  }

  // ===================== Graphiques =====================
  var CH = [];
  var PAD = { l: 32, r: 4, t: 5, b: 5 };

  function variablesActives() {
    return CFG.variables.filter(function (v) { return REG.vars ? REG.vars.indexOf(v.cle) >= 0 : v.defaut; });
  }

  function construireGraphiques() {
    var box = $("charts"); box.innerHTML = ""; CH = [];
    var vars = variablesActives();
    // Moins de mesures = graphiques plus grands : 1 colonne jusqu'à 3 mesures, 2 jusqu'à 6, sinon 3.
    var n = vars.length, cols = n <= 3 ? 1 : n <= 6 ? 2 : 3, lignes = Math.ceil(n / cols);
    box.style.gridTemplateColumns = "repeat(" + cols + ",minmax(0,1fr))";
    box.style.gridTemplateRows = "repeat(" + lignes + ",minmax(0,1fr))";
    box.className = cols < 3 ? "grand" : "";
    vars.forEach(function (v) {
      var d = document.createElement("div"); d.className = "chart";
      var chimique = /[A-Z]/.test(v.terme);
      d.innerHTML = '<div class="ch"><b>' + esc(chimique ? v.terme : v.nom) + '</b><span class="t">' + esc(chimique ? v.nom : "") +
        '</span><span class="v"></span><span class="u">' + esc(v.unite) + "</span></div>";
      var svg = el("svg", {}, d);
      box.appendChild(d);
      // le dernier graphique s'étire sur les colonnes restées vides de la dernière ligne
      if (CH.length === n - 1 && n % cols) d.style.gridColumn = "span " + (cols * lignes - n + 1);
      CH.push({ v: v, div: d, svg: svg, val: d.querySelector(".v") });
    });
    CH.forEach(function (c) {
      var w = Math.max(100, c.div.clientWidth - 20), h = Math.max(60, c.div.clientHeight - 14 - c.div.querySelector(".ch").offsetHeight);
      c.w = w; c.h = h;
      c.svg.setAttribute("viewBox", "0 0 " + w + " " + h);
      c.y = (function (cc) { return function (val) { var v = cc.v, f = (val - v.min) / (v.max - v.min); f = Math.max(0, Math.min(1, f)); return PAD.t + (1 - f) * (cc.h - PAD.t - PAD.b); }; })(c);
      c.bandes = el("g", {}, c.svg);
      var grille = el("g", {}, c.svg), v = c.v;
      [v.min, (v.min + v.max) / 2, v.max].forEach(function (val, i) {
        var y = c.y(val);
        el("line", { x1: PAD.l, x2: w - PAD.r, y1: y, y2: y, stroke: i === 0 ? "#C9C2B4" : "#EEEAE2", "stroke-width": 1 }, grille);
        if (i !== 1) { var t = el("text", { x: PAD.l - 4, y: y + (i === 0 ? 0 : 8), "text-anchor": "end" }, grille); t.textContent = val; }
      });
      c.ligne = el("polyline", { fill: "none", stroke: "#001B43", "stroke-width": 1.8, "stroke-linejoin": "round" }, c.svg);
      c.curseur = el("line", { y1: PAD.t, y2: h - PAD.b, stroke: "#001B43", "stroke-width": 1, opacity: 0 }, c.svg);
      c.point = el("circle", { r: 3.5, fill: "#001B43", stroke: "#fff", "stroke-width": 1.5, opacity: 0 }, c.svg);
      c.svg.addEventListener("pointermove", function (e) { survol(c, e); });
      c.svg.addEventListener("pointerleave", function () { S.hover = null; curseurs(); });
    });
  }

  function xDe(c, i) { return PAD.l + (S.total <= 1 ? 0 : i / (S.total - 1)) * (c.w - PAD.l - PAD.r); }

  function survol(c, e) {
    var r = c.svg.getBoundingClientRect();
    var px = (e.clientX - r.left) / r.width * c.w;
    var i = Math.round((px - PAD.l) / (c.w - PAD.l - PAD.r) * (S.total - 1));
    S.hover = (i >= 0 && i < S.shown) ? i : null;
    curseurs();
  }

  function fmt(val, v) { return val == null ? "–" : Number(val).toFixed(v.dec); }

  function curseurs() {
    CH.forEach(function (c) {
      var arr = S.serie ? S.serie[c.v.cle] : null;
      var i = S.hover != null ? S.hover : S.shown - 1;
      c.val.textContent = arr && i >= 0 ? fmt(arr[i], c.v) : "–";
      if (S.hover == null || !arr) { c.curseur.setAttribute("opacity", 0); c.point.setAttribute("opacity", 0); return; }
      var x = xDe(c, S.hover);
      c.curseur.setAttribute("x1", x); c.curseur.setAttribute("x2", x); c.curseur.setAttribute("opacity", .35);
      c.point.setAttribute("cx", x); c.point.setAttribute("cy", c.y(arr[S.hover])); c.point.setAttribute("opacity", 1);
    });
    var i = S.hover != null ? S.hover : S.shown;
    $("clock").textContent = S.serie ? "temps : " + duree(i) + (S.hover != null ? " (curseur)" : "") : "";
  }
  function duree(s) { var m = Math.floor(s / 60); return (m ? m + " min " : "") + (s % 60) + " s"; }

  function zoneRevelee(k) { return S.mode === "formation" || k < S.revealed; }

  function dessinerGraphiques() {
    if (!S.serie) { CH.forEach(function (c) { c.ligne.setAttribute("points", ""); c.bandes.innerHTML = ""; }); curseurs(); $("ribbon").innerHTML = ""; return; }
    CH.forEach(function (c) {
      var arr = S.serie[c.v.cle], pts = [];
      for (var i = 0; i < S.shown && i < arr.length; i++) pts.push(xDe(c, i).toFixed(1) + "," + c.y(arr[i]).toFixed(1));
      c.ligne.setAttribute("points", pts.join(" "));
      c.bandes.innerHTML = "";
      S.segments.forEach(function (sg, k) {
        if (sg[0] >= S.shown) return;
        var x0 = xDe(c, sg[0]), x1 = xDe(c, Math.min(sg[1], S.shown) - 1) + (sg[1] <= S.shown ? 0 : 0);
        if (sg[1] <= S.shown && k < S.segments.length - 1) x1 = xDe(c, sg[1]);
        el("rect", { x: x0, y: PAD.t, width: Math.max(0, x1 - x0 - 1), height: c.h - PAD.t - PAD.b,
          fill: zoneRevelee(k) ? ZONES[sg[2]].couleur : "url(#hachures)", opacity: zoneRevelee(k) ? .75 : 1 }, c.bandes);
      });
    });
    // Bandeau des zones
    var rb = $("ribbon"), html = "";
    S.segments.forEach(function (sg, k) {
      if (sg[0] >= S.shown) return;
      var g = sg[0] / S.total * 100, w = (Math.min(sg[1], S.shown) - sg[0]) / S.total * 100;
      if (zoneRevelee(k)) html += '<div style="left:' + g + "%;width:" + w + "%;background:" + ZONES[sg[2]].couleur + '" title="' + esc(nomZone(sg[2])) + '">' + (w / 100 * rb.clientWidth > ZONES[sg[2]].court.length * 5.6 + 4 ? esc(ZONES[sg[2]].court) : "") + "</div>";
      else html += '<div class="unk" style="left:' + g + "%;width:" + w + '%">?</div>';
    });
    rb.innerHTML = html;
    curseurs();
  }

  // ===================== Animation =====================
  function stopAnim() { if (S.anim) cancelAnimationFrame(S.anim); S.anim = null; }
  function animerJusqua(cible, chaqueImage, fin) {
    stopAnim();
    var dernier = performance.now(), acc = 0;
    function image(now) {
      acc += (now - dernier) / VITESSES[REG.vitesse]; dernier = now;
      var pas = Math.floor(acc);
      if (pas > 0) { acc -= pas; S.shown = Math.min(cible, S.shown + pas); dessinerGraphiques(); if (chaqueImage) chaqueImage(); }
      if (S.shown >= cible) { S.anim = null; if (fin) fin(); return; }
      S.anim = requestAnimationFrame(image);
    }
    S.anim = requestAnimationFrame(image);
  }

  // ===================== Barre du bas =====================
  function barre(label, boutons, message, classe) {
    $("barLab").innerHTML = label;
    var a = $("actions"); a.innerHTML = "";
    boutons.forEach(function (b) {
      var e = document.createElement("button");
      e.className = "btn " + (b.cls || ""); e.innerHTML = b.txt; e.id = b.id || "";
      e.disabled = !!b.off; e.addEventListener("click", b.fn); a.appendChild(e);
    });
    if (message != null) retour(message, classe);
  }
  function retour(msg, classe) { var f = $("feedback"); f.innerHTML = msg; f.className = classe || ""; }
  function bouton(id, on, txt) { var b = $(id); if (!b) return; b.disabled = !on; if (txt) b.innerHTML = txt; }

  function carteZone(z, extra) {
    var Z = ZONES[z];
    $("zoneCard").innerHTML = '<h3><span class="chip" style="background:' + Z.couleur + '"></span>' + esc(Z.nom) + "</h3>" +
      (extra || "") + "<p>" + esc(Z.description) + '</p><p class="look">À retenir : ' + esc(Z.indice) + "</p>";
  }

  // ===================== Phase 1 : Formation =====================
  var derniereZoneAffichee = null;

  function formation() {
    stopAnim(); fermerIndice();
    S.mode = "formation"; S.libre = false; S.playing = false;
    onglets();
    $("sub").textContent = "Suivez l'Aurora et apprenez la « signature » de chaque zone dans les mesures.";
    $("counters").innerHTML = "";
    S.chemin = CFG.carte.formation.slice(); S.graine = graine();
    S.shown = 0; S.total = Math.max(S.chemin.length, MIN_CASES_AXE) * S.n; S.serie = null; S.segments = [];
    G.marques.innerHTML = ""; G.question.setAttribute("display", "none"); cacherChoix();
    G.camion.style.display = ""; placerCamion(0); dessinerTrace(1);
    derniereZoneAffichee = null;
    $("mapNote").textContent = "Tour guidé : 8 types de zones";
    $("zoneCard").innerHTML = "<h3>Bienvenue à bord de l'Aurora</h3><p>L'Aurora est un camion-laboratoire : analyseurs de gaz (NO₂, O₃, SO₂, NH₃, CO₂), " +
      "compteurs de particules (PM10, PM2.5, ultrafines), aéthalomètre (carbone suie) et sonomètre. Il mesure en continu, une mesure par seconde.</p>" +
      "<p>Lancez le <b>tour guidé</b> : l'Aurora traverse la ville, l'autoroute, la campagne, la forêt, le littoral, le port, la zone industrielle et l'aéroport. " +
      "Pour chaque zone, repérez quelles courbes montent et lesquelles restent basses.</p>";
    barre("Phase 1<br><span class='muted' style='color:#9FB3D1'>Formation</span>", [
      { id: "bPlay", txt: "▶ Lancer le tour guidé", fn: jouerPause },
      { id: "bLibre", txt: "Conduire moi-même", cls: "light", fn: conduireLibre },
      { id: "bReset", txt: "Recommencer", cls: "ghost", fn: formation }
    ], "Observez comment chaque mesure réagit selon la zone traversée.");
    dessinerGraphiques();
    api("/api/serie?chemin=" + S.chemin.join(",") + "&graine=" + S.graine).then(function (r) {
      S.serie = r.serie; S.segments = r.segments; S.n = r.pas_par_case; dessinerGraphiques();
    });
  }

  function suiviFormation() {
    placerCamion(S.shown / S.n - 0.5);
    var k = Math.min(Math.floor(Math.max(S.shown - 1, 0) / S.n), S.chemin.length - 1);
    dessinerTrace(k + 1);
    var z = zoneDe(S.chemin[k]);
    if (z !== derniereZoneAffichee) { derniereZoneAffichee = z; carteZone(z); }
  }

  function jouerPause() {
    if (!S.serie) return;
    if (S.playing) { stopAnim(); S.playing = false; bouton("bPlay", true, "▶ Reprendre"); return; }
    if (S.shown >= S.chemin.length * S.n) { S.shown = 0; derniereZoneAffichee = null; }
    S.playing = true; bouton("bPlay", true, "❚❚ Pause");
    animerJusqua(S.chemin.length * S.n, suiviFormation, function () {
      S.playing = false; bouton("bPlay", true, "▶ Revoir le tour");
      retour("Tour terminé ! Survolez les courbes pour comparer les zones, cliquez « Conduire moi-même » pour explorer, ou passez à la <b>Mission</b>.");
    });
  }

  function conduireLibre() {
    if (!S.serie) return;
    stopAnim(); S.playing = false;
    var k = S.shown === 0 ? 0 : Math.min(Math.floor((S.shown - 1) / S.n), S.chemin.length - 1);
    S.chemin = S.chemin.slice(0, k + 1); S.segments = S.segments.slice(0, k + 1);
    for (var key in S.serie) S.serie[key] = S.serie[key].slice(0, (k + 1) * S.n);
    S.shown = (k + 1) * S.n; S.libre = true;
    S.total = Math.max(S.chemin.length, MIN_CASES_AXE) * S.n;
    dessinerGraphiques(); suiviFormation(); placerCamion(k);
    $("mapNote").textContent = "Conduite libre";
    barre("Phase 1<br><span class='muted' style='color:#9FB3D1'>Conduite libre</span>", [
      { id: "bReset", txt: "Revenir au tour guidé", cls: "ghost", fn: formation }
    ], "Cliquez sur une case voisine (en surbrillance) pour y conduire l'Aurora.");
    proposerVoisines();
  }

  function proposerVoisines() {
    montrerChoix(voisines(S.chemin[S.chemin.length - 1]), "#1EB8DE", function (c) {
      cacherChoix();
      S.chemin.push(c);
      api("/api/serie?chemin=" + S.chemin.join(",") + "&graine=" + S.graine).then(function (r) {
        S.serie = r.serie; S.segments = r.segments;
        S.total = Math.max(S.chemin.length, MIN_CASES_AXE) * S.n;
        animerJusqua(S.chemin.length * S.n, suiviFormation, proposerVoisines);
      });
    });
  }

  // ===================== Phase 2 : Mission =====================
  function mission() {
    stopAnim(); fermerIndice(); cacherChoix();
    S.mode = "mission"; S.playing = false; S.libre = false;
    onglets();
    $("sub").textContent = "L'Aurora roule en secret. Lisez ses mesures et retrouvez son parcours !";
    $("mapNote").textContent = "Départ : pastille D";
    G.marques.innerHTML = ""; G.question.setAttribute("display", "none");
    S.serie = null; S.segments = []; S.shown = 0; dessinerGraphiques();
    barre("Phase 2<br><span class='muted' style='color:#9FB3D1'>Mission</span>", [
      { id: "bAvancer", txt: "▶ Faire avancer l'Aurora", fn: avancer, off: true },
      { id: "bIndice", txt: "Indice<small>un peu moins de points</small>", cls: "hint", fn: ouvrirIndice, off: true },
      { id: "bNouvelle", txt: "Nouvelle mission", cls: "ghost", fn: mission }
    ], "Préparation de la mission…");
    api("/api/mission?etapes=" + REG.etapes).then(function (m) {
      S.mission = m; S.chemin = m.chemin; S.etape = 0; S.points = 0; S.indices = 0; S.reponses = []; S.fini = false;
      S.revealed = 1; S.total = m.chemin.length * S.n;
      return api("/api/serie?chemin=" + m.chemin.join(",") + "&graine=" + m.graine);
    }).then(function (r) {
      S.serie = r.serie; S.segments = r.segments; S.n = r.pas_par_case;
      S.total = S.chemin.length * S.n;
      G.camion.style.display = ""; placerCamion(0); dessinerTrace(1); compteurs();
      carteZone(zoneDe(S.chemin[0]), "<p><b>Point de départ.</b> Voici les mesures de la première zone : elles vous serviront de référence.</p>");
      animerJusqua(S.n, null, function () {
        bouton("bAvancer", true);
        retour("L'Aurora va quitter la case de départ (pastille D). Faites-la avancer, puis devinez où elle est passée d'après les nouvelles courbes.");
      });
    });
  }

  function compteurs() {
    var n = S.mission ? S.mission.chemin.length - 1 : 0;
    $("counters").innerHTML = "<span>Étape <b>" + Math.min(S.etape + (S.attente ? 1 : 0), n) + "/" + n + "</b></span><span>Score <b>" + Math.round(S.points / n * 100) + "%</b></span>";
  }

  function avancer() {
    bouton("bAvancer", false); S.indiceUtilise = false;
    var a = centre(S.chemin[S.revealed - 1]);
    G.question.setAttribute("transform", "translate(" + a[0] + "," + (a[1] - 26) + ")");
    G.question.setAttribute("display", "");
    S.attente = true; compteurs();
    $("zoneCard").innerHTML = "<h3>Où est passée l'Aurora ?</h3><p>Les mesures de la bande <b>hachurée</b> viennent d'une zone inconnue, voisine de la dernière position connue.</p>" +
      "<p>Comparez avec ce que vous avez appris : quelles courbes montent ? lesquelles restent basses ? y a-t-il des pics ?</p>";
    retour("L'Aurora roule… regardez les courbes.");
    animerJusqua((S.revealed + 1) * S.n, null, function () {
      bouton("bIndice", true);
      retour("Où l'Aurora est-elle passée ? <b>Cliquez sur la case suivante</b> sur la carte.");
      montrerChoix(S.mission.choix[S.etape], "#FDB813", repondre);
    });
  }

  function repondre(c) {
    if (!S.attente) return;
    S.attente = false; cacherChoix(); fermerIndice(); bouton("bIndice", false);
    var vrai = S.chemin[S.revealed], zv = zoneDe(vrai), zc = zoneDe(c);
    var ok = zv === zc, gain = ok ? (S.indiceUtilise ? 1 - PENALITE_INDICE : 1) : 0;
    S.points += gain;
    S.reponses.push({ propose: c, vrai: vrai, ok: ok, indice: S.indiceUtilise });
    if (!ok) marquerErreur(c);
    S.revealed++; S.etape++;
    G.question.setAttribute("display", "none");
    placerCamion(S.revealed - 1, true); dessinerTrace(S.revealed); dessinerGraphiques(); compteurs();
    if (ok) retour("<b>Bien vu !</b> C'était bien : " + esc(nomZone(zv)) + (c !== vrai ? " (une autre case du même type)" : "") + (S.indiceUtilise ? " · avec indice : " + Math.round(gain * 100) + " % des points" : ""), "ok");
    else retour("<b>Raté.</b> Vous avez proposé « " + esc(nomZone(zc)) + " », mais l'Aurora traversait : <b>" + esc(nomZone(zv)) + "</b>.", "ko");
    carteZone(zv, "<p><b>" + (ok ? "✓ Bonne réponse" : "✗ Réponse : " + esc(nomZone(zv))) + "</b> — voici pourquoi les courbes avaient cette allure :</p>");
    if (S.etape >= S.mission.chemin.length - 1) { S.fini = true; setTimeout(finMission, 1400); }
    else bouton("bAvancer", true);
  }

  function ouvrirIndice() {
    if (!S.attente) return;
    if (!S.indiceUtilise) { S.indiceUtilise = true; S.indices++; }
    var types = [];
    S.mission.choix[S.etape].forEach(function (c) { var z = zoneDe(c); if (types.indexOf(z) < 0) types.push(z); });
    var h = "<h3>Indice : la signature des zones possibles</h3>";
    types.forEach(function (z) { h += '<div class="hrow"><span class="chip" style="background:' + ZONES[z].couleur + '"></span><div><b>' + esc(nomZone(z)) + "</b> : " + esc(ZONES[z].indice) + "</div></div>"; });
    h += '<p class="muted">Avec l\'indice, une bonne réponse rapporte 75 % des points de cette étape.</p>';
    var zc = $("zoneCard"); zc.innerHTML = h; zc.classList.add("indice");
  }
  function fermerIndice() { $("zoneCard").classList.remove("indice"); }

  function finMission() {
    var n = S.mission.chemin.length - 1, pct = Math.round(S.points / n * 100);
    var msg = pct >= 90 ? "Excellent : vous lisez l'air comme un pro !" : pct >= 60 ? "Bien joué ! Quelques zones vous ont piégé." : "Pas facile ! Revoyez la Formation et réessayez.";
    var etapes = S.reponses.map(function (r, i) {
      return "<span>" + (r.ok ? "✓" : "✗") + " " + (i + 1) + ". " + esc(nomZone(zoneDe(r.vrai))) + (r.ok ? "" : ' <i class="muted">(vous : ' + esc(nomZone(zoneDe(r.propose))) + ")</i>") + (r.indice ? " 💡" : "") + "</span>";
    }).join("");
    ouvrirModal("<h2 class='disp'>Mission terminée</h2><div class='row' style='gap:20px'><div class='big'>" + pct + " %</div><div>" + msg + "</div></div>" +
      "<div class='steps'>" + etapes + "</div>" +
      "<div class='row'><label for='pseudo'>Votre pseudo :</label><input type='text' id='pseudo' maxlength='20' autocomplete='off'><button class='btn' id='bSave'>Enregistrer mon score</button></div>" +
      "<div id='top'></div>" +
      "<div class='row'><button class='btn' id='bRejouer'>Nouvelle mission</button><button class='btn sec' id='bRevoir'>Revoir les courbes</button></div>");
    afficherTop($("top"), 10);
    $("bSave").addEventListener("click", function () {
      var p = $("pseudo").value.trim(); if (!p) { $("pseudo").focus(); return; }
      $("bSave").disabled = true;
      api("/api/scores", { pseudo: p, score: pct, etapes: n, indices: S.indices }).then(function () { afficherTop($("top"), 10, p); });
    });
    $("bRejouer").addEventListener("click", function () { fermerModal(); mission(); });
    $("bRevoir").addEventListener("click", fermerModal);
  }

  // ===================== Classement, réglages =====================
  function ouvrirModal(html) { $("mbox").innerHTML = html; $("modal").classList.add("show"); }
  function fermerModal() { $("modal").classList.remove("show"); }

  function afficherTop(conteneur, max, moi) {
    api("/api/scores").then(function (sc) {
      if (!sc.length) { conteneur.innerHTML = "<p class='muted'>Aucun score pour l'instant.</p>"; return; }
      var h = "<table><tr><th>Rang</th><th>Pseudo</th><th>Score</th><th>Étapes</th><th>Indices</th><th>Date</th></tr>";
      sc.slice(0, max || sc.length).forEach(function (s, i) {
        h += "<tr" + (moi && s.pseudo === moi ? " style='background:#E1F5FA;font-weight:600'" : "") + "><td>" + (i + 1) + "</td><td>" + esc(s.pseudo) + "</td><td>" + s.score + " %</td><td>" + s.etapes + "</td><td>" + s.indices + "</td><td>" + esc(s.date) + "</td></tr>";
      });
      conteneur.innerHTML = h + "</table>";
    });
  }

  function telecharger(nom, texte) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + texte], { type: "text/csv;charset=utf-8" }));
    a.download = nom; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  function classement() {
    ouvrirModal("<h2 class='disp'>Classement</h2><div id='topAll'></div><div class='row'>" +
      "<button class='btn' id='bCsv'>Exporter (.csv)</button><button class='btn danger' id='bEff'>Effacer tout</button><button class='btn sec' id='bFerm'>Fermer</button></div>");
    afficherTop($("topAll"));
    $("bFerm").addEventListener("click", fermerModal);
    $("bCsv").addEventListener("click", function () {
      api("/api/scores").then(function (sc) {
        telecharger("aurora-classement.csv", "rang;pseudo;score;etapes;indices;date\n" + sc.map(function (s, i) { return [i + 1, s.pseudo, s.score, s.etapes, s.indices, s.date].join(";"); }).join("\n"));
      });
    });
    $("bEff").addEventListener("click", function () {
      if (confirm("Effacer définitivement tout le classement ?")) api("/api/scores/effacer", {}).then(function () { afficherTop($("topAll")); });
    });
  }

  function exporterMesures() {
    var lim = S.mode === "mission" && !S.fini ? S.revealed * S.n : S.shown;
    var vars = CFG.variables, lignes = ["temps_s;case;zone;" + vars.map(function (v) { return v.cle + " (" + v.unite + ")"; }).join(";")];
    for (var i = 0; i < Math.min(lim, S.serie.no2.length); i++) {
      var k = Math.floor(i / S.n);
      lignes.push([i, S.chemin[k], S.segments[k][2]].concat(vars.map(function (v) { return String(S.serie[v.cle][i]).replace(".", ","); })).join(";"));
    }
    telecharger("aurora-mesures-simulees.csv", lignes.join("\n"));
  }

  function reglages() {
    var actives = variablesActives().map(function (v) { return v.cle; });
    var vars = CFG.variables.map(function (v) {
      return "<label><input type='checkbox' value='" + v.cle + "'" + (actives.indexOf(v.cle) >= 0 ? " checked" : "") + "> " + esc(v.nom) + " <span class='muted'>(" + esc(v.terme) + ")</span></label>";
    }).join("");
    ouvrirModal("<h2 class='disp'>Réglages</h2>" +
      "<div class='row'><label>Étapes par mission</label><input type='number' id='rEtapes' min='3' max='15' value='" + REG.etapes + "' style='width:80px'>" +
      "<label style='margin-left:20px'>Vitesse</label><select id='rVit'>" + Object.keys(VITESSES).map(function (k) { return "<option" + (k === REG.vitesse ? " selected" : "") + ">" + k + "</option>"; }).join("") + "</select></div>" +
      "<div><b>Mesures affichées</b> <span class='muted'>(3 à 9)</span></div><div class='varlist' id='rVars'>" + vars + "</div>" +
      "<p class='muted'>Le nombre d'étapes s'applique à la prochaine mission.</p>" +
      "<div class='row'><button class='btn' id='rOk'>Enregistrer</button><button class='btn sec' id='rAnn'>Annuler</button>" +
      "<button class='btn sec' id='rCsv' style='margin-left:auto'" + (S.serie ? "" : " disabled") + ">Exporter les mesures (.csv)</button></div>");
    $("rAnn").addEventListener("click", fermerModal);
    $("rCsv").addEventListener("click", exporterMesures);
    $("rOk").addEventListener("click", function () {
      var choisies = Array.prototype.slice.call(document.querySelectorAll("#rVars input:checked")).map(function (i) { return i.value; });
      if (choisies.length < 3 || choisies.length > 9) { alert("Choisissez entre 3 et 9 mesures."); return; }
      REG.etapes = Math.max(3, Math.min(15, parseInt($("rEtapes").value, 10) || 8));
      REG.vitesse = $("rVit").value; REG.vars = choisies;
      save("aurora.reglages", REG); fermerModal();
      construireGraphiques(); dessinerGraphiques();
    });
  }

  // ===================== Démarrage =====================
  function onglets() {
    $("tabF").classList.toggle("on", S.mode === "formation");
    $("tabM").classList.toggle("on", S.mode === "mission");
  }

  $("tabF").addEventListener("click", formation);
  $("tabM").addEventListener("click", mission);
  $("btnClassement").addEventListener("click", classement);
  $("btnReglages").addEventListener("click", reglages);
  $("btnNoms").addEventListener("click", function () {
    REG.noms = !REG.noms; save("aurora.reglages", REG);
    G.noms.style.display = REG.noms ? "" : "none"; this.classList.toggle("on", REG.noms);
  });
  $("modal").addEventListener("click", function (e) { if (e.target === this) fermerModal(); });

  // Motif hachuré partagé par tous les graphiques (zone inconnue)
  var defs = el("svg", { width: 0, height: 0, style: "position:absolute" }, document.body);
  var pat = el("pattern", { id: "hachures", width: 8, height: 8, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, el("defs", {}, defs));
  el("rect", { width: 8, height: 8, fill: "#ECE8E0" }, pat);
  el("rect", { width: 4, height: 8, fill: "#DAD4C8" }, pat);

  api("/api/config").then(function (cfg) {
    CFG = cfg; ZONES = cfg.zones; GRILLE = cfg.carte.grille;
    construireCarte();
    construireGraphiques();
    formation();
  });
})();
