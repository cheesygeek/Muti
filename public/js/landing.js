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


  // ---------- Transitions soignees ----------
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var finePointer = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  // Pastille glissante : un fond unique suit l'option selectionnee.
  function setupGlide(group, isActive) {
    if (!group) return function () {};
    var glide = document.createElement("span");
    glide.className = "glide";
    glide.setAttribute("aria-hidden", "true");
    group.insertBefore(glide, group.firstChild);
    group.classList.add("has-glide");
    var lastX = null;
    function move() {
      var buttons = group.querySelectorAll("button");
      var target = null;
      buttons.forEach(function (b) { if (isActive(b)) target = b; });
      if (!target) { glide.style.opacity = "0"; return; }
      glide.style.opacity = "1";
      var x = target.offsetLeft, y = target.offsetTop;
      glide.style.width = target.offsetWidth + "px";
      glide.style.height = target.offsetHeight + "px";
      glide.style.transform = "translate(" + x + "px," + y + "px)";
      if (lastX !== null && lastX !== x && !reduceMotion) {
        glide.classList.remove("squash");
        void glide.offsetWidth;
        glide.classList.add("squash");
      }
      lastX = x;
    }
    // Pas d'animation au premier placement.
    glide.style.transition = "none";
    move();
    requestAnimationFrame(function () { glide.style.transition = ""; });
    window.addEventListener("resize", move);
    return move;
  }

  var moveTabsGlide = setupGlide(document.querySelector(".tabs"), function (b) { return b.getAttribute("aria-selected") === "true"; });
  tabs.forEach(function (tab) { tab.addEventListener("click", moveTabsGlide); });
  var movePresetGlide = setupGlide(document.querySelector(".presets"), function (b) { return b.classList.contains("on"); });
  if (range) {
    range.addEventListener("input", movePresetGlide);
    presets.forEach(function (b) { b.addEventListener("click", movePresetGlide); });
  }

  // Boutons magnetiques (souris uniquement).
  if (finePointer && !reduceMotion) {
    document.querySelectorAll("[data-magnetic]").forEach(function (btn) {
      var RADIUS = 70, PULL = 0.28, TEXT_PULL = 0.14;
      function reset() {
        btn.classList.remove("is-near");
        ["--mx", "--my", "--tx", "--ty"].forEach(function (v) { btn.style.setProperty(v, "0px"); });
      }
      window.addEventListener("pointermove", function (e) {
        var r = btn.getBoundingClientRect();
        var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        var dx = e.clientX - cx, dy = e.clientY - cy;
        var outX = Math.max(0, Math.abs(dx) - r.width / 2), outY = Math.max(0, Math.abs(dy) - r.height / 2);
        if (Math.hypot(outX, outY) > RADIUS) { if (btn.classList.contains("is-near")) reset(); return; }
        btn.classList.add("is-near");
        // Attraction plafonnee : le bouton bouge a peine, le texte un peu plus.
        var c = function (v, max) { return Math.max(-max, Math.min(max, v)) + "px"; };
        btn.style.setProperty("--mx", c(dx * PULL, 10));
        btn.style.setProperty("--my", c(dy * PULL, 6));
        btn.style.setProperty("--tx", c(dx * TEXT_PULL, 4));
        btn.style.setProperty("--ty", c(dy * TEXT_PULL, 3));
      }, { passive: true });
      document.addEventListener("pointerleave", reset);
    });
  }

  // Telephone de la banniere : il s'incline selon la vitesse du pointeur,
  // puis revient en place avec un petit rebond.
  var phone = document.querySelector(".phone");
  var hero = document.querySelector(".hero");
  if (phone && hero && finePointer && !reduceMotion) {
    var lastX = null, lastT = 0, settle = null;
    hero.addEventListener("pointermove", function (e) {
      var now = performance.now();
      if (lastX !== null) {
        var dt = Math.max(8, now - lastT);
        var v = (e.clientX - lastX) / dt; // px/ms
        var tilt = Math.max(-9, Math.min(9, v * 6));
        phone.classList.add("is-moving");
        phone.style.setProperty("--tilt", tilt.toFixed(2) + "deg");
        phone.style.setProperty("--lag", (-tilt * 1.5).toFixed(1) + "px");
      }
      lastX = e.clientX; lastT = now;
      clearTimeout(settle);
      settle = setTimeout(function () {
        phone.classList.remove("is-moving");
        phone.style.setProperty("--tilt", "0deg");
        phone.style.setProperty("--lag", "0px");
      }, 90);
    }, { passive: true });
    hero.addEventListener("pointerleave", function () { lastX = null; });
  }

  var year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();
})();
