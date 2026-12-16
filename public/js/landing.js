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
    if (!rTot.dataset.flap) rTot.textContent = fmt(amount + interest) + " XOF";
    rDue.textContent = dueDate();
    presets.forEach(function (b) {
      b.classList.toggle("on", +b.dataset.v === amount);
    });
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


  // ---------- Split-flap ----------
  // Board(el, {align, hops}) : affiche un texte en plaquettes qui basculent.
  // Le texte reel reste lisible par les lecteurs d'ecran (span .sr-only).
  var GAP_RE = /[\s  ]/;
  var LETTERS = "abcdefghijklmnopqrstuvwxyzé";
  function Board(el, opts) {
    opts = opts || {};
    var align = opts.align || "left";
    var numeric = !!opts.numeric;
    var sr = document.createElement("span");
    sr.className = "sr-only";
    var board = document.createElement("span");
    board.className = "flap-board";
    board.setAttribute("aria-hidden", "true");
    el.textContent = "";
    el.appendChild(sr);
    el.appendChild(board);
    var cells = [];
    var trimTimer = null;

    function show(ch) { return ch === "" || ch === " " ? " " : ch; }
    function kind(cell, ch) {
      cell.el.classList.toggle("gap", numeric && GAP_RE.test(ch));
      cell.el.classList.toggle("space", !numeric && ch === " ");
      cell.el.classList.toggle("blank", ch === "");
    }
    function makeCell(ch) {
      var c = document.createElement("span");
      c.className = "fl";
      c.innerHTML = '<span class="fl-sizer"></span><span class="fl-s fl-top"></span><span class="fl-s fl-bot"></span><span class="fl-s fl-ft"></span><span class="fl-s fl-fb"></span>';
      var cell = { el: c, value: ch, token: 0, parts: c.children };
      for (var i = 0; i < 5; i++) cell.parts[i].textContent = show(ch);
      kind(cell, ch);
      return cell;
    }
    // Une bascule : ancien -> suivant.
    function step(cell, next, done) {
      var p = cell.parts, old = cell.value;
      p[0].textContent = show(next);   // gabarit
      p[1].textContent = show(next);   // haut fixe (nouveau)
      p[2].textContent = show(old);    // bas fixe (ancien, jusqu'a la fin)
      p[3].textContent = show(old);    // haut qui tombe
      p[4].textContent = show(next);   // bas qui retombe
      kind(cell, next);
      cell.el.classList.remove("go");
      void cell.el.offsetWidth;
      cell.el.classList.add("go");
      var d = parseFloat(getComputedStyle(cell.el).getPropertyValue("--fl-d")) || 80;
      var token = cell.token;
      setTimeout(function () {
        if (token !== cell.token) return;
        p[2].textContent = show(next);
        cell.el.classList.remove("go");
        cell.value = next;
        done && done();
      }, d * 2 + 10);
      cell.value = old;
    }
    function flipTo(cell, target, delay, hops) {
      cell.token++;
      var token = cell.token;
      var seq = [];
      if (target !== "" && !GAP_RE.test(target)) {
        for (var h = 0; h < hops; h++) seq.push(LETTERS[Math.floor(Math.random() * LETTERS.length)]);
      }
      seq.push(target);
      function run() {
        if (token !== cell.token) return;
        if (GAP_RE.test(seq[0]) && numeric) { // pas d'animation pour un separateur
          for (var i = 0; i < 5; i++) cell.parts[i].textContent = show(seq[0]);
          cell.value = seq[0]; kind(cell, seq[0]); return;
        }
        var next = seq.shift();
        step(cell, next, function () { if (seq.length) run(); });
      }
      setTimeout(run, delay);
    }

    return {
      set: function (text, animate) {
        sr.textContent = text;
        var chars = Array.from(text);
        var n = Math.max(cells.length, chars.length);
        while (chars.length < n) align === "right" ? chars.unshift("") : chars.push("");
        while (cells.length < n) {
          var c = makeCell("");
          if (align === "right") { cells.unshift(c); board.insertBefore(c.el, board.firstChild); }
          else { cells.push(c); board.appendChild(c.el); }
        }
        var hops = opts.hops || 0, stagger = opts.stagger || 0, longest = 0;
        cells.forEach(function (cell, i) {
          if (cell.value === chars[i]) return;
          if (!animate || reduceMotion) {
            cell.token++;
            for (var k = 0; k < 5; k++) cell.parts[k].textContent = show(chars[i]);
            cell.el.classList.remove("go");
            cell.value = chars[i]; kind(cell, chars[i]);
            return;
          }
          var order = align === "right" ? n - 1 - i : i;
          var delay = order * stagger;
          var myHops = hops ? hops + Math.floor(Math.random() * 2) : 0;
          flipTo(cell, chars[i], delay, myHops);
          longest = Math.max(longest, delay + (myHops + 1) * 200);
        });
        // Retire les plaquettes vides en bout de ligne une fois tout pose.
        clearTimeout(trimTimer);
        trimTimer = setTimeout(function () {
          while (cells.length && (align === "right" ? cells[0] : cells[cells.length - 1]).value === "" &&
                 !(align === "right" ? cells[0] : cells[cells.length - 1]).el.classList.contains("go")) {
            var dead = align === "right" ? cells.shift() : cells.pop();
            dead.el.remove();
          }
        }, longest + 60);
      }
    };
  }

  // Total du simulateur en plaquettes.
  if (rTot) {
    rTot.classList.remove("bump");
    rTot.dataset.flap = "1";
    var totalNum = document.createElement("span");
    rTot.textContent = "";
    rTot.appendChild(totalNum);
    rTot.appendChild(document.createTextNode("XOF"));
    var totalBoard = Board(totalNum, { align: "right", numeric: true, stagger: 25 });
    var totalReady = false;
    var setTotal = function () {
      var amount = parseInt(range.value, 10);
      totalBoard.set(fmt(amount + Math.round(amount * RATE)), totalReady);
      totalReady = true;
    };
    setTotal();
    range.addEventListener("input", setTotal);
    presets.forEach(function (b) { b.addEventListener("click", setTotal); });
  }

  // Mot qui tourne dans le titre.
  var flapWord = document.querySelector(".flap-word");
  if (flapWord) {
    var words = flapWord.dataset.words.split("|");
    var wordBoard = Board(flapWord, { align: "left", hops: 2, stagger: 45 });
    var wi = 0;
    wordBoard.set(words[0], false);
    if (!reduceMotion && words.length > 1) {
      var heroVisible = true;
      if ("IntersectionObserver" in window) {
        new IntersectionObserver(function (e) { heroVisible = e[0].isIntersecting; }).observe(flapWord);
      }
      setInterval(function () {
        if (document.hidden || !heroVisible) return;
        wi = (wi + 1) % words.length;
        wordBoard.set(words[wi], true);
      }, 3200);
    }
  }

  // ---------- Vue eclatee du telephone ----------
  // Le telephone s'assemble au chargement, puis se decompose en couches
  // quand il remonte dans la page.
  var visual = document.querySelector(".hero-visual");
  if (visual && !reduceMotion) {
    var explodeAmount = function () {
      var r = phone.getBoundingClientRect();
      var vh = window.innerHeight;
      var center = r.top + r.height / 2;
      var p = (vh * 0.6 - center) / (vh * 0.6);
      return Math.max(0, Math.min(1, p));
    };
    var ticking = false;
    var applyExplode = function () {
      ticking = false;
      visual.style.setProperty("--x", explodeAmount().toFixed(3));
    };
    // Intro : part eclate, se rassemble.
    visual.classList.add("no-tr");
    visual.style.setProperty("--x", "1");
    void visual.offsetWidth;
    requestAnimationFrame(function () {
      visual.classList.remove("no-tr");
      visual.classList.add("intro");
      applyExplode();
      setTimeout(function () { visual.classList.remove("intro"); }, 1500);
    });
    window.addEventListener("scroll", function () {
      if (!ticking) { ticking = true; requestAnimationFrame(applyExplode); }
    }, { passive: true });
    window.addEventListener("resize", applyExplode);
  }

  // ---------- Lettres magnetiques ----------
  var mt = document.querySelector(".magnetic-type");
  if (mt && finePointer && !reduceMotion) {
    var text = mt.textContent;
    var gold2 = [244, 217, 138], gold = [232, 193, 92];
    var total = text.replace(/\s/g, "").length, idx = 0;
    var holder = document.createElement("span");
    holder.setAttribute("aria-hidden", "true");
    text.split(/(\s+)/).forEach(function (part) {
      if (/^\s+$/.test(part)) { holder.appendChild(document.createTextNode(part)); return; }
      var w = document.createElement("span");
      w.className = "mt-word";
      Array.from(part).forEach(function (ch) {
        var l = document.createElement("span");
        l.className = "mt-l";
        l.textContent = ch;
        // Reprend le degrade or lettre par lettre.
        var t = total > 1 ? idx / (total - 1) : 0;
        l.style.color = "rgb(" + gold2.map(function (a, k) { return Math.round(a + (gold[k] - a) * t); }).join(",") + ")";
        idx++;
        w.appendChild(l);
      });
      holder.appendChild(w);
    });
    var srText = document.createElement("span");
    srText.className = "sr-only";
    srText.textContent = text;
    mt.textContent = "";
    mt.appendChild(srText);
    mt.appendChild(holder);
    mt.classList.add("is-split");

    var letters = Array.prototype.slice.call(mt.querySelectorAll(".mt-l"));
    var centers = [];
    var measure = function () {
      letters.forEach(function (l) { l.style.transition = "none"; l.style.transform = "none"; });
      centers = letters.map(function (l) {
        var r = l.getBoundingClientRect();
        return [r.left + r.width / 2 + window.scrollX, r.top + r.height / 2 + window.scrollY];
      });
      letters.forEach(function (l) { l.style.transform = ""; l.style.transition = ""; });
    };
    var RANGE = 110, PUSH = 14;
    var pending = null;
    var relax = function () {
      mt.classList.remove("is-active");
      letters.forEach(function (l) {
        l.style.setProperty("--lx", "0px"); l.style.setProperty("--ly", "0px"); l.style.setProperty("--lr", "0deg");
      });
    };
    var push = function () {
      var e = pending; pending = null;
      if (!centers.length) measure();
      var px = e.clientX + window.scrollX, py = e.clientY + window.scrollY;
      var any = false;
      letters.forEach(function (l, i) {
        var dx = centers[i][0] - px, dy = centers[i][1] - py;
        var d = Math.hypot(dx, dy);
        var f = Math.max(0, 1 - d / RANGE);
        if (f > 0) any = true;
        f = f * f;
        var k = d > 0.01 ? (PUSH * f) / d : 0;
        l.style.setProperty("--lx", (dx * k).toFixed(1) + "px");
        l.style.setProperty("--ly", (dy * k).toFixed(1) + "px");
        l.style.setProperty("--lr", ((dx > 0 ? 1 : -1) * f * 10).toFixed(1) + "deg");
      });
      mt.classList.toggle("is-active", any);
    };
    hero.addEventListener("pointermove", function (e) {
      if (!pending) requestAnimationFrame(push);
      pending = e;
    }, { passive: true });
    hero.addEventListener("pointerleave", relax);
    window.addEventListener("resize", function () { centers = []; });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { centers = []; });
  }

  var year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();
})();
