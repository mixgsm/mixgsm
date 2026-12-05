// MIX GSM - /taksit: kredi karti taksit hesaplama (telefona uygulama olarak kurulabilir).
//
// HESAP: Peşin fiyatin vade yuzdesi alinir (A), A'nin da ayni yuzdesi alinir (B).
// Toplam = Peşin + A + B, 100 TL'ye yukari yuvarlanir. Aylik = Toplam / taksit.
// Ornek: 36.500 TL, 2 ay %9 -> 36.500 + 3.285 + 295,65 = 40.080,65 -> 40.100 TL.
//
// ORAN DEGISINCE yalnizca asagidaki VADE tablosunu guncelleyin.
(function () {
  "use strict";

  var VADE = { 2: 9, 3: 11, 4: 14, 5: 16, 6: 18, 7: 20, 8: 22 }; // taksit: yuzde
  var YUVARLA = 100;
  var WA = "905424818255";
  var AYLAR = Object.keys(VADE).map(Number);

  var $ = function (id) { return document.getElementById(id); };
  var input = $("fiyat");
  var sel = 3;

  function fmt(n) { return Math.round(n).toLocaleString("tr-TR") + " ₺"; }

  function hesapla(pesin, ay) {
    var r = VADE[ay] / 100;
    var a = pesin * r;
    var b = a * r;
    var toplam = Math.ceil((pesin + a + b) / YUVARLA) * YUVARLA;
    return { toplam: toplam, aylik: toplam / ay, fark: toplam - pesin };
  }

  function fiyat() { return parseInt(input.value.replace(/\D/g, ""), 10) || 0; }

  function ayButonlari() {
    var box = $("months");
    AYLAR.forEach(function (m) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = m;
      b.dataset.m = m;
      b.setAttribute("aria-label", m + " taksit");
      box.appendChild(b);
    });
  }

  function ciz() {
    var p = fiyat();
    var btns = $("months").querySelectorAll("button");
    for (var i = 0; i < btns.length; i++) btns[i].setAttribute("aria-pressed", String(+btns[i].dataset.m === sel));
    $("rLbl").textContent = sel + " taksit · aylık";

    var big = $("rMonthly");
    big.textContent = "";
    var tbl = $("tbl");
    tbl.textContent = "";
    var wa = $("waBtn");

    if (!p) {
      big.appendChild(document.createTextNode("— "));
      $("rTotal").textContent = "—";
      $("rDiff").textContent = "—";
      var tr0 = document.createElement("tr");
      var td0 = document.createElement("td");
      td0.colSpan = 3; td0.className = "empty";
      td0.textContent = "Fiyatı yazınca burada tüm seçenekler görünür.";
      tr0.appendChild(td0); tbl.appendChild(tr0);
      wa.href = "https://wa.me/" + WA + "?text=" + encodeURIComponent("Merhaba, kredi kartı taksit hakkında bilgi almak istiyorum.");
    } else {
      var h = hesapla(p, sel);
      big.appendChild(document.createTextNode(fmt(h.aylik) + " "));
      $("rTotal").textContent = fmt(h.toplam);
      $("rDiff").textContent = "+" + fmt(h.fark);
      AYLAR.forEach(function (m) {
        var x = hesapla(p, m);
        var tr = document.createElement("tr");
        tr.dataset.m = m;
        if (m === sel) tr.className = "on";
        [m + " taksit", fmt(x.aylik), fmt(x.toplam)].forEach(function (t) {
          var td = document.createElement("td"); td.textContent = t; tr.appendChild(td);
        });
        tbl.appendChild(tr);
      });
      wa.href = "https://wa.me/" + WA + "?text=" + encodeURIComponent(
        "Merhaba, peşin fiyatı " + fmt(p) + " olan ürünü " + sel + " taksitle (" + sel + " × " + fmt(h.aylik) + ", toplam " + fmt(h.toplam) + ") almak istiyorum.");
    }
    var small = document.createElement("small");
    small.textContent = "/ ay";
    big.appendChild(small);
  }

  input.addEventListener("input", function () {
    var d = input.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 8);
    input.value = d ? parseInt(d, 10).toLocaleString("tr-TR") : "";
    ciz();
  });
  input.addEventListener("keydown", function (e) { if (e.key === "Enter") input.blur(); });
  $("months").addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (b) { sel = +b.dataset.m; ciz(); }
  });
  $("tbl").addEventListener("click", function (e) {
    var tr = e.target.closest("tr[data-m]");
    if (tr) { sel = +tr.dataset.m; ciz(); $("rMonthly").scrollIntoView({ behavior: "smooth", block: "center" }); }
  });

  // Baglanti ile on doldurma: /taksit/?fiyat=47000&ay=6
  try {
    var q = new URLSearchParams(location.search);
    var qf = parseInt((q.get("fiyat") || "").replace(/\D/g, ""), 10);
    var qa = parseInt(q.get("ay"), 10);
    if (qf > 0) input.value = qf.toLocaleString("tr-TR");
    if (VADE[qa]) sel = qa;
  } catch (e) { /* eski tarayici */ }

  ayButonlari();
  ciz();

  // ---- Uygulama olarak kurulum ----
  var standalone = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
  var deferred = null;
  var installBtn = $("installBtn");
  if (standalone) { var k = $("kurulum"); if (k) k.hidden = true; }

  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferred = e;
    if (!standalone) installBtn.hidden = false;
  });
  // iPhone kurulum penceresine izin vermez: dugme adimlari acar.
  var isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  if (isIOS && !standalone) installBtn.hidden = false;
  installBtn.addEventListener("click", function () {
    if (!deferred) {
      var d = $("kurulum");
      if (d) { d.open = true; d.scrollIntoView({ behavior: "smooth", block: "start" }); }
      return;
    }
    deferred.prompt();
    deferred.userChoice.then(function () { deferred = null; installBtn.hidden = true; });
  });
  window.addEventListener("appinstalled", function () { installBtn.hidden = true; });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("/taksit/sw.js", { scope: "/taksit/" }).catch(function () {});
    });
  }
})();
