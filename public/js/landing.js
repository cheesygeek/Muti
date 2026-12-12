// Page d'accueil Muti : simulateur, onglets, animations d'apparition.
// Les chiffres reprennent le modele de src/config/interestModel.ts
// (1,9 % d'interet pour 30 jours) et de l'ecran "Demander un pret" de l'app.
(function () {
  var RATE = 0.019;
  var TENOR_DAYS = 30;

  function fmt(n) {
    return Math.round(n).toLocaleString("fr-FR");
  }

  // ---------- Simulateur ----------
  var range = document.getElementById("amount");
  var out = document.getElementById("amountOut");
  var rGet = document.getElementById("rGet");
  var rInt = document.getElementById("rInt");
  var rTot = document.getElementById("rTot");
  var rDue = document.getElementById("rDue");
  var presets = document.querySelectorAll(".presets button");

  function dueDate() {
    var d = new Date();
    d.setDate(d.getDate() + TENOR_DAYS);
    return d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  }

  function update() {
    var amount = parseInt(range.value, 10);
    var interest = Math.round(amount * RATE);
    var min = +range.min;
    var max = +range.max;
    range.style.setProperty("--pct", ((amount - min) / (max - min)) * 100 + "%");
    out.textContent = fmt(amount);
    rGet.textContent = fmt(amount) + " XOF";
    rInt.textContent = fmt(interest) + " XOF";
    rTot.textContent = fmt(amount + interest) + " XOF";
    rDue.textContent = dueDate();
    presets.forEach(function (b) {
      b.classList.toggle("on", +b.dataset.v === amount);
    });
    rTot.classList.add("bump");
    setTimeout(function () { rTot.classList.remove("bump"); }, 160);
  }

  if (range) {
    range.addEventListener("input", update);
    presets.forEach(function (b) {
      b.addEventListener("click", function () {
        range.value = b.dataset.v;
        update();
      });
    });
    update();
  }

  // ---------- Onglets Emprunter / Preter ----------
  var tabs = document.querySelectorAll(".tabs button");
  var panels = document.querySelectorAll(".steps");
  tabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
      tabs.forEach(function (t) { t.setAttribute("aria-selected", String(t === tab)); });
      panels.forEach(function (p) {
        var show = p.dataset.panel === tab.dataset.tab;
        p.hidden = !show;
        if (show) {
          p.querySelectorAll(".reveal").forEach(function (el) { el.classList.add("in"); });
        }
      });
    });
  });

  // ---------- Apparition au defilement ----------
  var items = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add("in");
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.12 });
    items.forEach(function (el) { io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add("in"); });
  }

  var year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();
})();
