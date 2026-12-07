/* Version autonome (sans serveur) : remplace l'API Python par du JavaScript.
   Utilisé uniquement dans aurora.html, généré par exporter_html.py.
   Les calculs reproduisent donnees.py et carte.py ; window.AURORA_CONFIG est
   injecté par le script d'export à partir des fichiers Python. */
(function () {
  "use strict";
  var CFG = window.AURORA_CONFIG;
  var PAS_PAR_CASE = 30;

  // ---------- Générateur pseudo-aléatoire à graine (texte) ----------
  function hacher(str) {
    var h = 1779033703 ^ str.length;
    for (var i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    return function () { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^= h >>> 16) >>> 0; };
  }
  function Alea(graine) {
    var a = hacher(String(graine))();
    this.random = function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  Alea.prototype.uniform = function (a, b) { return a + (b - a) * this.random(); };
  Alea.prototype.gauss = function (m, s) {
    var u = 1 - this.random(), v = this.random();
    return m + s * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  Alea.prototype.choice = function (t) { return t[Math.floor(this.random() * t.length)]; };

  // ---------- Carte (équivalent de carte.py) ----------
  var GRILLE = CFG.carte.grille;
  function zone(c) { var p = c.split("-"); return GRILLE[+p[0]][+p[1]]; }
  function praticable(l, c) { return l >= 0 && c >= 0 && l < GRILLE.length && c < GRILLE[0].length && GRILLE[l][c] !== "mer"; }
  function voisines(c) {
    var p = c.split("-"), l = +p[0], k = +p[1], out = [];
    [[-1, 0], [0, 1], [1, 0], [0, -1]].forEach(function (d) { if (praticable(l + d[0], k + d[1])) out.push((l + d[0]) + "-" + (k + d[1])); });
    return out;
  }
  function genererMission(etapes, graine) {
    var rng = new Alea(graine), cases = [];
    for (var l = 0; l < GRILLE.length; l++) for (var c = 0; c < GRILLE[0].length; c++) if (praticable(l, c)) cases.push(l + "-" + c);
    for (var essai = 0; essai < 5000; essai++) {
      var chemin = [rng.choice(cases)], choix = [];
      while (chemin.length <= etapes) {
        var options = voisines(chemin[chemin.length - 1]).filter(function (v) { return chemin.indexOf(v) < 0; });
        var types = {}; options.forEach(function (o) { types[zone(o)] = 1; });
        if (options.length < 2 || Object.keys(types).length < 2) break;
        var actuelle = zone(chemin[chemin.length - 1]);
        var diff = options.filter(function (o) { return zone(o) !== actuelle; });
        var suivante = rng.choice(diff.length && rng.random() < 0.7 ? diff : options);
        choix.push(options); chemin.push(suivante);
      }
      if (chemin.length === etapes + 1) return { chemin: chemin, choix: choix, graine: String(graine) };
    }
    throw new Error("Impossible de générer un parcours de cette longueur sur cette carte.");
  }

  // ---------- Données simulées (équivalent de donnees.py) ----------
  function serie(zones, graine) {
    var V = CFG.variables, Z = CFG.zones;
    var jour = new Alea(graine + "-jour"), fJour = {};
    V.forEach(function (v) { fJour[v.cle] = jour.uniform(0.85, 1.15); });
    var s = {}, prec = {}, actifs = [], segments = [], n = 0;
    V.forEach(function (v) { s[v.cle] = []; });
    zones.forEach(function (z, i) {
      var profil = Z[z], rng = new Alea(graine + "-case-" + i), fCase = {};
      V.forEach(function (v) { fCase[v.cle] = rng.uniform(0.9, 1.1); });
      var debut = n;
      for (var pas = 0; pas < PAS_PAR_CASE; pas++) {
        profil.evenements.forEach(function (ev) {
          if (rng.random() < ev.proba) {
            var force = rng.uniform(0.6, 1.3), aj = {};
            for (var k in ev.ajout) aj[k] = ev.ajout[k] * force;
            actifs.push([ev.duree, aj]);
          }
        });
        var ajouts = {};
        actifs.forEach(function (ev) { for (var k in ev[1]) ajouts[k] = (ajouts[k] || 0) + ev[1][k]; ev[0] -= 1; });
        actifs = actifs.filter(function (ev) { return ev[0] > 0; });
        V.forEach(function (v) {
          var k = v.cle, m = profil.moyenne[k], cible;
          if (k === "bruit") cible = m + (fJour[k] - 1) * 10 + (fCase[k] - 1) * 10;
          else if (k === "co2") cible = 410 + (m - 410) * fJour[k] * fCase[k];
          else cible = m * fJour[k] * fCase[k];
          cible += ajouts[k] || 0;
          var p = k in prec ? prec[k] : cible, val = p + v.lissage * (cible - p);
          prec[k] = val;
          var mes = "bruit_abs" in v ? val + rng.gauss(0, v.bruit_abs) : val * (1 + rng.gauss(0, v.bruit_rel));
          s[k].push(Math.round(Math.max(mes, 0) * 100) / 100);
        });
        n++;
      }
      segments.push([debut, n, z]);
    });
    return { serie: s, segments: segments, pas_par_case: PAS_PAR_CASE, simule: true };
  }

  // ---------- Classement (stocké dans le navigateur) ----------
  var CLE = "aurora.scores";
  function lireScores() { try { return JSON.parse(localStorage.getItem(CLE)) || []; } catch (e) { return []; } }
  function deux(x) { return (x < 10 ? "0" : "") + x; }
  function enregistrer(e) {
    var pseudo = String(e.pseudo || "").trim().slice(0, 20);
    if (!pseudo) throw new Error("pseudo vide");
    var d = new Date();
    var sc = { pseudo: pseudo, score: Math.max(0, Math.min(100, Math.round(+e.score || 0))), etapes: +e.etapes || 0, indices: +e.indices || 0,
      date: d.getFullYear() + "-" + deux(d.getMonth() + 1) + "-" + deux(d.getDate()) + " " + deux(d.getHours()) + ":" + deux(d.getMinutes()) };
    var t = lireScores(); t.push(sc);
    t.sort(function (a, b) { return b.score - a.score || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0); });
    try { localStorage.setItem(CLE, JSON.stringify(t.slice(0, 500))); } catch (err) {}
    return sc;
  }

  // ---------- Point d'entrée utilisé par app.js à la place du serveur ----------
  window.AURORA_LOCAL = function (chemin, corps) {
    var u = new URL(chemin, "http://local"), q = u.searchParams;
    switch (u.pathname) {
      case "/api/config": return CFG;
      case "/api/serie": return serie(q.get("chemin").split(",").filter(Boolean).map(zone), q.get("graine") || "0");
      case "/api/mission":
        return genererMission(Math.max(3, Math.min(20, parseInt(q.get("etapes") || "8", 10))), q.get("graine") || String(Math.floor(Math.random() * 1e9)));
      case "/api/scores": return corps ? enregistrer(corps) : lireScores();
      case "/api/scores/effacer": localStorage.removeItem(CLE); return { ok: true };
    }
    return { erreur: "inconnu" };
  };
})();
