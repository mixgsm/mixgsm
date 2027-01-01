// MIX GSM - Urun sayfalari ureteci (Google'da urun bazinda gorunurluk)
//
//   node scripts/generate-product-pages.js           -> urun/<slug>/index.html,
//                                                       laptop/<slug>/index.html,
//                                                       urun/index.html (tum urunler)
//   node scripts/generate-product-pages.js --check   -> yalnizca kontrol; diskteki
//                                                       sayfalar guncel degilse cikis 1
//
// NEDEN: Ana site tek sayfadir; urunler "#urun/..." ile pencere olarak acilir ve
// arama motorlari bunlari ayri sayfa olarak gormez. Bu script her urun icin
// kendi adresi, basligi, aciklamasi ve yapilandirilmis verisi (schema.org
// Product) olan sade bir sayfa uretir. Sayfa, ziyaretciyi katalogdaki ayni
// urune ("/#urun/<slug>") ve WhatsApp'a goturur.
//
// KURALLAR
// - Tek veri kaynagi catalog.json + catalog-laptop.json. Hicbir bilgi uydurulmaz;
//   bos alan sayfada hic gosterilmez.
// - Adresler sitenin urun baglantisiyla AYNI slug'i kullanir (telefon:
//   legacyProductSlug = sitedeki productSlug; laptop: laptopSlugOf).
// - Taksit kurali, ozellik yazimi (displaySpec) ve WhatsApp mesaji site
//   kodundan (js/app.<hash>.js) OKUNUP calistirilir; burada kopyasi tutulmaz.
// - IMEI/kayit durumu, garanti ve fatura bilgisi bu sayfalarda GOSTERILMEZ
//   (fiyat listesi sayfasindaki sahip karariyla ayni temkin).
// - Sayfalarda tarih/saat damgasi yoktur: bir sayfa yalnizca kendi urununun
//   verisi degisince degisir (her katalog guncellemesinde yuzlerce dosya
//   commit edilmez).
// - Katalogdan kalkan urunun sayfasi silinir. Yalnizca bu scriptin urettigi
//   (PAGE_MARKER tasiyan) klasorler silinir; baska hicbir dosyaya dokunulmaz.
// - Once TUM sayfalar bellekte uretilir; hata olursa diske hicbir sey yazilmaz.
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { readAppSource } = require("./asset-version");
const { loadSiteImageMatcher } = require("./check-images");
const priceFeed = require("./generate-price-page");

const ROOT = path.join(__dirname, "..");
const SITE_ORIGIN = "https://mixgsm.tr";
const PHONE_DIR = "urun";
const LAPTOP_DIR = "laptop";
const GUIDE_DIR = "rehber";
const PAGE_MARKER = "<!-- mixgsm:urun-sayfasi -->";
const PHONE_PHOTO_BASE = "https://raw.githubusercontent.com/mixgsm/mixgsm/main/photos/";
const LAPTOP_PHOTO_BASE = "https://raw.githubusercontent.com/mixgsm/mixgsm/main/laptop-photos/images/";
const CLEAN_PHOTOS_FROM = Date.parse("2027-01-13T00:00:00+03:00");
const SLUG_OK = /^[a-z0-9-]{1,200}$/;
const STOCK_LABEL_TR = { IN: "Stokta", ASK: "Stok durumunu sorun", OUT: "Tükendi" };
const STOCK_SCHEMA = { IN: "https://schema.org/InStock", ASK: "https://schema.org/LimitedAvailability", OUT: "https://schema.org/OutOfStock" };
const GROUP_TITLE_TR = { PHONE: "Cep Telefonları", PERSONAL_CARE: "Kişisel Bakım" };
const TITLE_MAX = 60;          // Google arama sonucunda kesilmeden gorunen yaklasik baslik uzunlugu
const DESCRIPTION_MAX = 155;   // Google'in kesmeden gosterdigi yaklasik aciklama uzunlugu

// Isletmenin GERCEK iade kosulu (iade-politikasi/ sayfasiyla ayni): teslimden
// itibaren 7 gun, iade kargosunu alici oder. Google urun sonuclarinda gosterilir.
const RETURN_POLICY = {
  "@type": "MerchantReturnPolicy",
  applicableCountry: "TR",
  returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
  merchantReturnDays: 7,
  returnMethod: "https://schema.org/ReturnByMail",
  returnFees: "https://schema.org/ReturnFeesCustomerResponsibility",
  merchantReturnLink: "https://mixgsm.tr/iade-politikasi/",
};
// Kargo bilgisi (Google "shippingDetails"). Isletme sahibi teyidi (25 Kasim 2026):
// kargo ucreti isletmeye ait (alici odemez); siparisten sonra ortalama 2 gunde
// teslim (hazirlik 0-1 gun + kargo 1-2 gun). Degisirse yalniz burayi guncelleyin.
const SHIPPING = { rate: 0, handlingDays: [0, 1], transitDays: [1, 2] };

// Bir metni kelime ortasindan bolmeden en fazla max karaktere kisaltir.
function fitText(parts, max) {
  let out = "";
  for (const part of parts) {
    const next = clean(out ? `${out} ${part}` : part);
    if (next.length > max) break;
    out = next;
  }
  return out || clean(parts[0]).slice(0, max);
}
const firstFitting = (list, max) => list.find((t) => t.length <= max) || list[list.length - 1];

const esc = (s) => String(s == null ? "" : s)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const jsonLd = (obj) => JSON.stringify(obj).replace(/</g, "\\u003c");
const fmtNum = (n) => new Intl.NumberFormat("tr-TR").format(n);
const clean = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim();

// ---------------------------------------------------------------- site kodundan okunan kurallar
// Bolumler bos bir vm baglaminda calisir; yalnizca saf (DOM'a dokunmayan)
// fonksiyonlar alinir. Bolum bulunamazsa uretim DURUR (yanlis kuralla sayfa yazilmaz).
function sliceBetween(source, start, end) {
  const i = source.indexOf(start);
  const j = i < 0 ? -1 : source.indexOf(end, i);
  if (i < 0 || j <= i) throw new Error(`site kodunda bolum bulunamadi: ${start}`);
  return source.slice(i, j);
}

function loadSiteRules(siteRoot) {
  const source = readAppSource(siteRoot);
  const code = [
    'const fmt = n => n.toLocaleString("tr-TR");',
    sliceBetween(source, "function displaySpec(", "\n// ====="),
    sliceBetween(source, "const TAKSIT_COUNT", "// Kart altı tek satır"),
    sliceBetween(source, "function productWhatsappText(", "\n}\n") + "\n}",
    sliceBetween(source, "function laptopBaseSlug(", "function findLaptopBySlug("),
    sliceBetween(source, "function normalizeTR(", "\n// İşletme sahibinin seçim"),
    ";({ displaySpec, taksitInfo, TAKSIT_COUNT, TAKSIT_CARDS, TAKSIT_MAX, productWhatsappText, laptopSlugOf })",
  ].join("\n");
  const api = vm.runInNewContext(code, {}, { filename: "js/app.js#urun-sayfasi-kurallari" });
  ["displaySpec", "taksitInfo", "productWhatsappText", "laptopSlugOf"].forEach((k) => {
    if (typeof api[k] !== "function") throw new Error(`site kodundan ${k} okunamadi`);
  });
  return api;
}

// index.html'deki sayac anahtari (bos/gecersizse urun sayfalarina sayac eklenmez).
function readCounterToken(siteRoot) {
  const html = fs.readFileSync(path.join(siteRoot, "index.html"), "utf8");
  const m = html.match(/<meta name="mixgsm-sayac" content="([a-f0-9]{32})">/i);
  return m ? m[1] : "";
}

// ---------------------------------------------------------------- veri -> sayfa modeli
function phoneDisplayName(p) {
  const b = priceFeed.normalizeText(p.b);
  const m = priceFeed.normalizeText(p.m);
  return clean(m === b || m.startsWith(b + " ") ? p.m : `${p.b} ${p.m}`);
}

function phonePages(catalog, rules, matcher, repoPhotos) {
  const exists = new Set(repoPhotos);
  const list = matcher.withPhotoVariantIndex(catalog.products);
  const pages = [];
  const seen = new Set();
  list.forEach((p) => {
    if (priceFeed.isNonProductRow(p)) return;
    const slug = priceFeed.legacyProductSlug(p);
    if (!SLUG_OK.test(slug) || seen.has(slug)) return;        // ayni adres iki kez yazilmaz
    seen.add(slug);
    const base = phoneDisplayName(p);
    const variant = rules.displaySpec("spec", p.s);
    const name = clean(variant ? `${base} ${variant}` : base);
    // Gorsel: sitenin eslestirme mantigi; depoda GERCEKTEN olan ilk dosya.
    const file = matcher.candidates(p, repoPhotos)
      .map((u) => (u.startsWith(PHONE_PHOTO_BASE) ? decodeURIComponent(u.slice(PHONE_PHOTO_BASE.length)) : ""))
      .find((f) => f && f !== "gorsel-yok.jpg" && exists.has(f));
    const price = typeof p.p === "number" && isFinite(p.p) && p.p > 0 ? p.p : null;
    const specs = [
      ["RAM / Depolama", variant],
      ["Ekran", rules.displaySpec("screen", p.screen)],
      ["İşlemci", clean(p.processor)],
      ["Kamera", rules.displaySpec("camera", p.camera)],
      ["Batarya", rules.displaySpec("battery", p.battery)],
      ["Bağlantı", rules.displaySpec("connectivity", p.connectivity)],
    ].filter((r) => r[1]);
    const specOf = (k) => (specs.find((r) => r[0] === k) || [])[1] || "";
    const parts = [
      variant && `${variant} hafıza`,
      specOf("Ekran") && `${specOf("Ekran")} ekran`,
      specOf("İşlemci") && `${specOf("İşlemci")} işlemci`,
      specOf("Kamera") && `${specOf("Kamera")} kamera`,
      specOf("Batarya") && `${specOf("Batarya")} batarya`,
    ].filter(Boolean);
    const summary = [
      parts.length ? `${base}; ${parts.join(", ")} ile geliyor.` : "",
      specOf("Bağlantı") ? `Bağlantı: ${specOf("Bağlantı")}.` : "",
      parts.length ? `MİX GSM’de sıfır olarak satılıyor.` : `${base}, MİX GSM’de sıfır olarak satılıyor.`,
    ].filter(Boolean).join(" ");
    pages.push({
      kind: "phone", dir: PHONE_DIR, slug, name, base, summary, keySpecs: "", titleSpecs: "", model: clean(p.m).toLocaleUpperCase("tr-TR"),
      brand: clean(p.b), group: p.group === "PERSONAL_CARE" ? "PERSONAL_CARE" : "PHONE",
      price, stock: STOCK_LABEL_TR[p.stock] ? p.stock : "ASK", sold: false,
      image: file ? `/photos/${encodeURIComponent(file)}` : "",
      imageKind: "white",
      specs, note: "", condition: "https://schema.org/NewCondition",
      registration: clean(p.registration).toLocaleUpperCase("tr-TR"),   // yalniz Google beslemesi filtresi; sayfaya yazilmaz
      catalogHref: `/#urun/${slug}`,
      waLabel: clean(`${p.b} ${p.m}` + (clean(p.s) ? ` - ${p.s}` : "")),
    });
  });
  return pages;
}

// Laptop sahne gorselleri (zemini temizlenmis buyuk surum). Sitenin okudugu
// laptop-photos/stage/manifest.json; guvenilmeyen girdi gibi dogrulanir.
function readLaptopStage(siteRoot) {
  const out = new Map();
  try {
    const d = JSON.parse(fs.readFileSync(path.join(siteRoot, "laptop-photos", "stage", "manifest.json"), "utf8"));
    const files = d && d.files && typeof d.files === "object" ? d.files : {};
    Object.keys(files).forEach((name) => {
      const e = files[name];
      if (!e || !/^[A-Za-z0-9._-]+$/.test(name) || !/^[A-Za-z0-9._-]+\.lg\.webp$/.test(e.lg || "")) return;
      if (!fs.existsSync(path.join(siteRoot, "laptop-photos", "stage", e.lg))) return;
      out.set(name, { lg: e.lg, kind: e.type === "opaque" ? (e.bg === "scene" ? "scene" : "white") : "cut" });
    });
  } catch (e) { /* manifest yoksa orijinal fotograf kullanilir */ }
  return out;
}

function laptopPages(laptopCatalog, rules, repoLaptopImages, stage) {
  const exists = new Set(repoLaptopImages);
  const pages = [];
  const seen = new Set();
  // "-" gibi bos yer tutucular yazilmaz; "1 TB" degerine "GB" eklenmez.
  const unit = (v, u) => { const t = clean(v); return !t || t === "-" ? "" : new RegExp(u + "\\b", "i").test(t) || (u === "GB" && /\bTB\b/i.test(t)) ? t : `${t} ${u}`; };
  (laptopCatalog && Array.isArray(laptopCatalog.products) ? laptopCatalog.products : []).forEach((p) => {
    if (!p || !clean(p.brand) || !clean(p.model)) return;
    const slug = rules.laptopSlugOf(p);
    if (!SLUG_OK.test(slug) || seen.has(slug)) return;
    seen.add(slug);
    const cond = p.condition === "NEW" ? "Sıfır" : p.condition === "USED" ? "2. El" : "";
    const base = clean(`${p.brand} ${p.model}`);
    const name = clean(cond ? `${base} (${cond})` : base);
    const img = clean(p.img);
    const file = img.startsWith(LAPTOP_PHOTO_BASE) ? decodeURIComponent(img.slice(LAPTOP_PHOTO_BASE.length)) : "";
    const sold = p.stock === "OUT";
    const price = !sold && typeof p.price === "number" && isFinite(p.price) && p.price > 0 ? p.price : null;
    const ssd = clean(p.ssdGB);
    const specs = [
      ["Durum", cond],
      ["İşlemci", clean([p.cpu, p.cpuGen].map(clean).filter((x) => x && x !== "-").join(" "))],
      ["RAM", clean([unit(p.ramGB, "GB"), clean(p.ramType)].filter(Boolean).join(" "))],
      ["Depolama", !ssd ? "" : /ssd|nvme|hdd|emmc/i.test(ssd) ? unit(ssd.replace(/\s*(ssd|nvme|hdd|emmc).*$/i, ""), "GB") + " " + ssd.replace(/^.*?(ssd|nvme|hdd|emmc)/i, "$1") : unit(ssd, "GB") + " SSD"],
      ["Ekran kartı", clean([clean(p.gpu), unit(p.gpuVramGB, "GB"), unit(p.gpuTgpW, "W")].filter(Boolean).join(" · "))],
      ["Ekran", clean([clean(p.screen), unit(p.hz, "Hz")].filter(Boolean).join(" · "))],
      ["Klavye aydınlatma", clean(p.kbLight)],
      ["Kozmetik durum", clean(p.cosmetic)],
      ["Pil sağlığı", clean(p.batteryHealth)],
      ["Kutu", clean(p.box)],
      ["Adaptör", clean(p.adapter)],
      ["RAM yükseltme", clean(p.ramUpgrade)],
      ["M.2 yuvası", clean(p.m2Slot)],
      ["Kullanım amacı", clean(p.usage)],
    ].filter((r) => r[1]);
    const specOf = (k) => (specs.find((r) => r[0] === k) || [])[1] || "";
    const ramShort = unit(p.ramGB, "GB");
    const storage = specOf("Depolama");
    const keySpecs = [specOf("İşlemci"), ramShort && `${ramShort} RAM`, storage].filter(Boolean);
    const summary = [
      `${base}${cond ? `, ${cond.toLocaleLowerCase("tr-TR") === "sıfır" ? "sıfır" : "ikinci el"}` : ""} bir laptop`
        + (keySpecs.length || specOf("Ekran kartı") || specOf("Ekran")
          ? `: ${[specOf("İşlemci") && `${specOf("İşlemci")} işlemci`, ramShort && `${specOf("RAM")} RAM`, storage && `${storage} depolama`, specOf("Ekran kartı") && `${specOf("Ekran kartı")} ekran kartı`, specOf("Ekran") && `${specOf("Ekran")} ekran`].filter(Boolean).join(", ")}.`
          : "."),
      specOf("Kozmetik durum") ? `Kozmetik durumu ${specOf("Kozmetik durum")}.` : "",
      specOf("Pil sağlığı") ? `Pil sağlığı: ${specOf("Pil sağlığı")}.` : "",
      specOf("Kullanım amacı") ? `Önerilen kullanım: ${specOf("Kullanım amacı")}.` : "",
    ].filter(Boolean).join(" ");
    pages.push({
      kind: "laptop", dir: LAPTOP_DIR, slug, name, base, cond, usage: clean(p.usage),
      keySpecs: keySpecs.join(" · "),
      titleSpecs: [specOf("İşlemci"), [ramShort, storage].filter(Boolean).join("/").replace(/(\d) GB/g, "$1GB").replace(/(\d) TB/g, "$1TB")].filter(Boolean).join(" "),
      summary,
      brand: clean(p.brand), group: "LAPTOP",
      price, stock: sold ? "OUT" : STOCK_LABEL_TR[p.stock] ? p.stock : "ASK", sold,
      taksitPrice: typeof p.taksitPrice === "number" && isFinite(p.taksitPrice) ? p.taksitPrice : null,
      image: !file || !exists.has(file) ? ""
        : stage && stage.has(file) ? `/laptop-photos/stage/${encodeURIComponent(stage.get(file).lg)}`
        : `/laptop-photos/images/${encodeURIComponent(file)}`,
      imageKind: file && stage && stage.has(file) ? stage.get(file).kind : "white",
      specs, note: clean(p.description),
      condition: p.condition === "USED" ? "https://schema.org/UsedCondition" : "https://schema.org/NewCondition",
      catalogHref: `/#laptop/${slug}`,
      waLabel: clean(`${base}` + (p.id ? ` (${p.id})` : "")),
    });
  });
  return pages;
}

// ---------------------------------------------------------------- HTML
const STYLE = `
@font-face{font-family:"Inter";src:url("/fonts/inter-var-tr.woff2") format("woff2");font-weight:400 800;font-display:swap}
:root{--bg:#080808;--surface:#111;--surface-2:#171717;--text:#F5F5F5;--muted:#9a9a9a;--line:rgba(255,255,255,.1);--accent:#E63946;--wa:#25D366;--stage-hi:#E9EBEF;--stage-lo:#CDD2D9}
@media (prefers-color-scheme:light){:root{--bg:#FAFAFA;--surface:#F2F2F2;--surface-2:#fff;--text:#16181A;--muted:#5B5F66;--line:rgba(0,0,0,.12);--stage-hi:#F5F6F8;--stage-lo:#E3E6EB}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.5 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit}
.wrap{max-width:1040px;margin:0 auto;padding:0 20px 56px}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 0;border-bottom:1px solid var(--line)}
.brand-link{display:inline-flex;align-items:center;gap:10px;font-weight:700;letter-spacing:-.01em;text-decoration:none}
.brand-link img{width:28px;height:28px;border-radius:50%}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 18px;border-radius:12px;border:1px solid var(--line);text-decoration:none;font-size:15px;font-weight:600}
.btn.wa{background:var(--wa);color:#06210f;border-color:transparent}
.btn.sm{min-height:44px;font-size:14px;padding:0 14px}
.crumbs{margin:18px 0 0;padding:0;list-style:none;display:flex;flex-wrap:wrap;gap:6px;font-size:13px;color:var(--muted)}
.crumbs li+li::before{content:"/";margin-right:6px;opacity:.6}
.crumbs a{text-decoration:none}
.crumbs a:hover{color:var(--text)}
.product{display:grid;gap:24px;margin-top:18px}
.stage{border-radius:20px;background:radial-gradient(120% 95% at 50% 30%,var(--stage-hi) 0%,var(--stage-lo) 100%);display:flex;align-items:center;justify-content:center;padding:32px;min-height:280px}
.stage img{max-width:100%;max-height:360px;width:auto;height:auto;object-fit:contain}
.stage img[data-stage="white"]{mix-blend-mode:multiply}
.eyebrow{margin:0;font-size:13px;font-weight:600;letter-spacing:.04em;color:var(--muted)}
h1{margin:4px 0 0;font-size:clamp(26px,5.4vw,38px);line-height:1.12;letter-spacing:-.03em;font-weight:700}
.price{margin:18px 0 0;font-size:clamp(28px,6vw,36px);font-weight:700;letter-spacing:-.02em;line-height:1.1}
.price.ask{font-size:20px;color:var(--muted);font-weight:600}
.stockline{margin:8px 0 0;font-size:14px;font-weight:600;color:var(--muted)}
.stockline.in{color:#1a9c4a}
@media (prefers-color-scheme:light){.stockline.in{color:#137a38}}
.keyspecs{margin:8px 0 0;font-size:15px;color:var(--muted);font-weight:500}
.about{margin:0;font-size:15px;line-height:1.6}
.info.shop{margin-top:0}
.info.shop b{color:var(--text);font-weight:600}
.lead{margin-top:10px;color:var(--muted)}
.info li b{color:var(--text);font-weight:600}
table.cmp th,table.cmp td{padding-right:10px}
table.cmp thead th{color:var(--text);font-weight:700;width:auto}
table.cmp tbody th{width:28%}
.stockline.out{color:var(--accent)}
.taksit-btn{display:flex;justify-content:center;margin:16px 0 0;width:100%;background:var(--text);color:var(--bg);border-color:var(--text);font-weight:700}
.taksit{margin:16px 0 0;padding:12px 14px;border:1px solid var(--line);border-radius:12px;background:var(--surface)}
.taksit b{display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px 12px;font-size:15px;font-weight:600}
.taksit p{margin:6px 0 0;font-size:13px;line-height:1.5;color:var(--muted)}
.actions{display:flex;flex-wrap:wrap;gap:10px;margin:20px 0 0}
.actions .btn{flex:1 1 220px}
h2{margin:36px 0 10px;font-size:20px;letter-spacing:-.01em}
table{border-collapse:collapse;width:100%;font-size:15px}
th,td{padding:11px 0;text-align:left;border-bottom:1px solid var(--line);vertical-align:top}
th{width:42%;font-weight:500;color:var(--muted);padding-right:12px}
td{font-weight:500}
.note{margin:14px 0 0;color:var(--muted);font-size:15px}
.info{margin:22px 0 0;padding:0;list-style:none;display:grid;gap:8px;font-size:14px;color:var(--muted)}
.info li{padding-left:16px;position:relative}
.info li::before{content:"";position:absolute;left:0;top:.62em;width:6px;height:6px;border-radius:50%;background:var(--muted);opacity:.6}
.more{margin:0;padding:0;list-style:none;display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px}
.more a{display:flex;flex-direction:column;gap:2px;min-height:64px;justify-content:center;padding:10px 14px;border:1px solid var(--line);border-radius:12px;background:var(--surface-2);text-decoration:none;font-size:14px;font-weight:600;line-height:1.3}
.more a span{font-size:13px;font-weight:500;color:var(--muted)}
.more a:hover{border-color:var(--muted)}
a:focus-visible{outline:2px solid var(--text);outline-offset:2px;border-radius:8px}
footer{margin-top:48px;padding-top:18px;border-top:1px solid var(--line);color:var(--muted);font-size:14px}
footer p{margin:0 0 8px}
@media (min-width:860px){.wrap{padding:0 32px 72px}.product{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:40px;align-items:start}.stage{min-height:420px;position:sticky;top:20px}}
`.trim();

// Yalniz kampanya kutusu/afisi olan sayfalara eklenir (digerleri degismesin).
const STYLE_KMP = `
.kmp{display:grid;grid-template-columns:auto minmax(0,1fr);gap:14px;align-items:center;margin:16px 0 0;padding:12px;border:1px solid var(--accent);border-radius:16px;background:var(--surface-2)}
.kmp>div:only-child{grid-column:1/-1}
.kmp-img img{display:block;width:104px;height:130px;object-fit:cover;border-radius:10px}
.kmp p{margin:0}
.kmp-tag{font-size:13px;font-weight:600;color:var(--accent)}
.kmp .kmp-price{margin-top:4px;font-size:24px;font-weight:700;letter-spacing:-.02em}
.kmp-price s{font-size:16px;font-weight:500;color:var(--muted);letter-spacing:0;white-space:nowrap}
.kmp .kmp-note{margin-top:4px;font-size:13px;line-height:1.5;color:var(--muted)}
table.kmp-t tbody th{width:46%}
table.kmp-t td{white-space:nowrap}
table.kmp-t s{color:var(--muted)}
.posters{margin:0;padding:0;list-style:none;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px}
.posters a{display:block;text-decoration:none;font-size:14px;font-weight:600;line-height:1.35}
.posters img{display:block;width:100%;height:auto;aspect-ratio:4/5;border-radius:14px;margin-bottom:8px}
.posters span{display:block;font-weight:500;color:var(--muted)}
`.trim();

function headCommon({ title, description, url, image, token, ld, noindex, kmpStyle }) {
  // connect-src 'self': sayfanin kendi sitesine istek izni (sayfada kendi betigi yok; bu izin
  // tarayici/denetim araclarinin ayni siteden robots.txt okumasini engellememek icindir).
  // script-src degismez: yalniz sayac (varsa), satir ici betik YOK.
  const csp = "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'"
    + (token ? "; script-src https://static.cloudflareinsights.com; connect-src 'self' https://cloudflareinsights.com" : "; connect-src 'self'");
  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
${PAGE_MARKER}
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
<meta name="robots" content="${noindex ? "noindex, follow" : "index, follow"}">
<meta property="og:type" content="website">
<meta property="og:locale" content="tr_TR">
<meta property="og:site_name" content="MİX GSM">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(SITE_ORIGIN + (image || "/og-cover.jpg"))}">\n<meta name="theme-color" content="#080808">
<link rel="icon" href="/mix-gsm-logo.jpg" type="image/jpeg">
${ld.map((o) => `<script type="application/ld+json">${jsonLd(o)}</script>`).join("\n")}
<style>
${STYLE}${kmpStyle ? "\n" + STYLE_KMP : ""}
</style>
</head>`;
}

function topBar(biz) {
  return `<div class="top">
<a class="brand-link" href="/"><img src="/mix-gsm-logo.jpg" alt="" width="28" height="28">MİX GSM</a>
<a class="btn wa sm" href="${esc(biz.phone.whatsapp_url)}" rel="noopener noreferrer" target="_blank">WhatsApp’tan Yaz</a>
</div>`;
}

function footer(biz, token) {
  return `<footer>
<p>${esc(biz.address)}<br><a href="tel:${esc(biz.phone.e164)}">${esc(biz.phone.display)}</a></p>
<p><a href="/">Ana sayfa (ürün kataloğu)</a> · <a href="/fiyat-listesi/">Güncel fiyat listesi</a> · <a href="/${PHONE_DIR}/">Tüm ürünler</a> · <a href="/${GUIDE_DIR}/">Rehberler</a></p>
<p>Bu sayfa katalog verisinden otomatik oluşturulur. Sipariş öncesi stok ve fiyatı WhatsApp’tan teyit edin.</p>
</footer>
</div>
${token ? `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "${token}"}'></script>\n` : ""}</body>
</html>
`;
}

function requireBusiness(b) {
  const phone = b && b.contact && b.contact.status === "confirmed" && (b.contact.phones || []).find((x) => x.role === "order_whatsapp");
  const loc = b && b.location && b.location.status === "confirmed" && b.location.display && b.location.display.full;
  if (!phone || !loc) throw new Error("feed/business.public.json: onayli adres ve telefon bulunamadi");
  return { phone, address: loc };
}

// ---------------------------------------------------------------- telefon sayfasi yardimcilari
// Basliklarda okunakli yazim: "INFINIX NOTE 60 PRO" -> "Infinix Note 60 Pro".
// Rakamli kelimeler (17T, X8, 5G) ve kisaltmalar aynen kalir.
const NICE_WORDS = { IPHONE: "iPhone", ONEPLUS: "OnePlus", REDMAGIC: "RedMagic", POCO: "POCO", GT: "GT", XL: "XL", TB: "TB", GB: "GB" };
function niceName(s) {
  return clean(s).split(" ").map((w) => NICE_WORDS[w] || (/\d/.test(w) || !/^[A-Z]+$/.test(w) ? w : w[0] + w.slice(1).toLowerCase())).join(" ").replace(/^Red Magic RedMagic /, "Red Magic ");
}
// "12 GB / 256 GB" -> "12/256 GB" (insanlar boyle arar); digerleri oldugu gibi.
const shortVariant = (v) => clean(v).replace(/^(\d+) GB \/ (\d+) GB$/, "$1/$2 GB");
const variantOf = (pg) => (pg.specs.find((r) => r[0] === "RAM / Depolama") || [])[1] || "";
const isPhonePage = (pg) => pg.kind === "phone" && pg.group === "PHONE";
const niceFull = (pg) => clean(`${niceName(pg.base)} ${shortVariant(variantOf(pg))}`);

// Elle dogrulanmis ek ozellikler (kaynaklari dosyada). Dosya yoksa bolum cikmaz.
let phoneDetailsCache = null;
function phoneDetails(pg) {
  if (!phoneDetailsCache) {
    try { phoneDetailsCache = JSON.parse(fs.readFileSync(path.join(__dirname, "data", "phone-details.json"), "utf8")); } catch (e) { phoneDetailsCache = {}; }
  }
  const d = phoneDetailsCache[`${pg.brand}|${pg.model}`];
  return d && Array.isArray(d.ozellik) ? d.ozellik.filter((x) => x[0] && x[1]) : [];
}

// Sitede gosterilecek kampanya (feed/kampanya.json, site:true): normal fiyat
// degismez, yaninda kampanya fiyati gosterilir. Tarih gecince kendiliginden kalkar.
const CAMPAIGN_DIR = "kampanya/yilbasi";
const CAMPAIGN_SLUG = "yilbasi-telefon-kampanyasi";
const CAMPAIGN_URL = `/${GUIDE_DIR}/${CAMPAIGN_SLUG}/`;
function siteCampaign(pg, campaign) {
  const u = campaign && campaign.items.get(pg.slug);
  if (!u || !u.site || !isPhonePage(pg) || pg.price === null || pg.stock === "OUT" || u.fiyat >= pg.price) return null;
  return { price: u.fiyat, poster: /^[a-z0-9-]+$/.test(u.afis || "") ? `/${CAMPAIGN_DIR}/${u.afis}.webp` : "", note: clean(u.not || ""), until: campaign.until, untilText: campaign.untilText };
}

const pageUrl = (pg) => `${SITE_ORIGIN}/${pg.dir}/${pg.slug}/`;
const pagePath = (pg) => `/${pg.dir}/${pg.slug}/`;

function priceText(pg) {
  if (pg.sold) return "Satıldı";
  return pg.price === null ? "Fiyat için sorun" : `${fmtNum(pg.price)} TL`;
}

function renderProductPage(pg, all, biz, rules, token, campaign = null) {
  const kmp = siteCampaign(pg, campaign);
  const phone = isPhonePage(pg);
  const url = pageUrl(pg);
  const taksit = !pg.sold && pg.stock !== "OUT" && pg.price !== null ? rules.taksitInfo(pg.price, pg.taksitPrice) : null;
  const groupTitle = pg.kind === "laptop" ? "Laptoplar" : GROUP_TITLE_TR[pg.group];
  const groupHref = pg.kind === "laptop" ? `/${PHONE_DIR}/#laptoplar` : `/${PHONE_DIR}/#${pg.group === "PERSONAL_CARE" ? "kisisel-bakim" : "telefonlar"}`;

  const specText = pg.specs.slice(0, 5).map((r) => `${r[0]}: ${r[1]}`).join(", ");
  // Google'da gorunen aciklama: once fiyat, sonra sigdigi kadar ozellik, en sonda
  // kargo/taksit. ~155 karakteri gecmez (kelime ortasindan kesilmez).
  const closing = kmp ? "Nakit fiyat, ücretsiz kargo." : `Ücretsiz kargo${taksit ? `, ${rules.TAKSIT_MAX} aya kadar taksit` : ""}.`;
  const lead = kmp
    ? `${niceFull(pg)} yılbaşı fiyatı ${fmtNum(kmp.price)} TL (normal ${fmtNum(pg.price)} TL), ${kmp.untilText} kadar.`
    : `${phone ? niceFull(pg) : pg.name}${pg.price !== null ? ` fiyatı ${fmtNum(pg.price)} TL.` : ": güncel fiyatı WhatsApp’tan sorun."}`;
  const specBits = pg.specs.filter((r) => r[0] !== "Durum").slice(0, 4).map((r) => `${r[0]}: ${r[1]}.`);
  const description = pg.sold
    ? fitText([`${pg.name} MİX GSM’de satıldı.`, "Benzer modeller için katalogdaki güncel laptoplara bakın."], DESCRIPTION_MAX)
    : (() => {
      let body = lead;
      for (const bit of specBits) {
        if (clean(`${body} ${bit} ${closing}`).length > DESCRIPTION_MAX) break;
        body = clean(`${body} ${bit}`);
      }
      const full = clean(`${body} ${closing}`);
      return full.length <= DESCRIPTION_MAX ? full : fitText(full.split(" "), DESCRIPTION_MAX);
    })();
  // Baslik: laptopta islemci/RAM/depolama da baslikta (insanlar boyle arar).
  // Uzunsa once "Fiyatı", sonra marka eki dusurulur.
  const label = pg.titleSpecs ? clean(`${pg.base} ${pg.titleSpecs}${pg.cond ? ` (${pg.cond})` : ""}`) : pg.name;
  const title = pg.sold ? `${pg.name} (Satıldı) | MİX GSM`
    : firstFitting([
      ...(phone && pg.price !== null ? [
        `${niceFull(pg)} Fiyatı ve Özellikleri | MİX GSM`,
        `${niceFull(pg)} Fiyatı, Özellikleri | MİX GSM`,
        `${niceFull(pg)} Fiyatı | MİX GSM`,
        `${niceFull(pg)} | MİX GSM`,
      ] : []),
      `${label} ${pg.price !== null ? "Fiyatı" : "Fiyat ve Stok"} | MİX GSM`,
      `${label} | MİX GSM`,
      ...(pg.titleSpecs ? [label] : []),
      `${pg.name} ${pg.price !== null ? "Fiyatı" : "Fiyat ve Stok"} | MİX GSM`,
      `${pg.name} | MİX GSM`,
      label,
    ], TITLE_MAX);

  const product = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: pg.name,
    sku: pg.slug,
    brand: { "@type": "Brand", name: pg.brand },
    url,
  };
  if (pg.image) product.image = SITE_ORIGIN + pg.image;
  if (pg.summary || specText || pg.note) product.description = clean([pg.summary, pg.note].filter(Boolean).join(" ") || specText).slice(0, 500);
  if (!pg.sold && pg.price !== null) {
    product.offers = {
      "@type": "Offer", url, price: kmp ? kmp.price : pg.price, priceCurrency: "TRY",
      ...(kmp ? { priceValidUntil: kmp.until, priceSpecification: { "@type": "UnitPriceSpecification", priceType: "https://schema.org/StrikethroughPrice", price: pg.price, priceCurrency: "TRY" } } : {}),
      availability: STOCK_SCHEMA[pg.stock], itemCondition: pg.condition,
      seller: { "@type": "Organization", name: "MİX GSM", url: SITE_ORIGIN + "/" },
      hasMerchantReturnPolicy: RETURN_POLICY,
    };
    if (SHIPPING) {
      product.offers.shippingDetails = {
        "@type": "OfferShippingDetails",
        shippingRate: { "@type": "MonetaryAmount", value: SHIPPING.rate, currency: "TRY" },
        shippingDestination: { "@type": "DefinedRegion", addressCountry: "TR" },
        deliveryTime: {
          "@type": "ShippingDeliveryTime",
          handlingTime: { "@type": "QuantitativeValue", minValue: SHIPPING.handlingDays[0], maxValue: SHIPPING.handlingDays[1], unitCode: "DAY" },
          transitTime: { "@type": "QuantitativeValue", minValue: SHIPPING.transitDays[0], maxValue: SHIPPING.transitDays[1], unitCode: "DAY" },
        },
      };
    }
  }
  const crumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "MİX GSM", item: SITE_ORIGIN + "/" },
      { "@type": "ListItem", position: 2, name: groupTitle, item: SITE_ORIGIN + groupHref },
      { "@type": "ListItem", position: 3, name: pg.name, item: url },
    ],
  };

  const wa = `https://wa.me/${biz.phone.e164.replace("+", "")}?text=${encodeURIComponent(rules.productWhatsappText(pg.waLabel))}`;
  // Ayni markanin diger sayfalari (once ayni tur, katalog sirasi), en fazla 8.
  const sameBrand = (x) => x.brand.toLocaleUpperCase("tr") === pg.brand.toLocaleUpperCase("tr");
  const pool = all.filter((x) => x !== pg && x.kind === pg.kind && !x.sold);
  // Telefon: ayni modelin diger hafizalari ayri tabloda; asagida ayni markadan
  // fiyati en yakin modeller ve baska markalardan ayni butcedeki telefonlar.
  const siblings = phone ? all.filter((x) => isPhonePage(x) && sameBrand(x) && x.model === pg.model) : [];
  const near = (a, b) => Math.abs((a.price || 1e9) - (pg.price || 0)) - Math.abs((b.price || 1e9) - (pg.price || 0));
  const phonePool = phone ? pool.filter((x) => isPhonePage(x) && x.stock !== "OUT" && x.model !== pg.model) : [];
  const similar = phone && pg.price !== null
    ? phonePool.filter((x) => !sameBrand(x) && x.stock === "IN" && x.price !== null && Math.abs(x.price - pg.price) <= pg.price * 0.15).sort(near).slice(0, 6) : [];
  const others = phone ? phonePool.filter(sameBrand).sort(near).slice(0, 8) : pg.kind === "laptop"
    ? pool.filter(sameBrand).concat(pool.filter((x) => !sameBrand(x))).slice(0, 8)
    : pool.filter(sameBrand).slice(0, 8);
  const othersTitle = pg.kind === "laptop" ? "Diğer laptoplar" : phone ? `${niceName(pg.brand)}: diğer modeller` : `${pg.brand} — diğer modeller`;

  const stockClass = pg.stock === "IN" ? "in" : pg.stock === "OUT" ? "out" : "";
  const stockLabel = pg.sold ? "Bu model satıldı" : STOCK_LABEL_TR[pg.stock];

  const details = phone ? phoneDetails(pg) : [];
  const kmpBox = kmp ? `<div class="kmp">
${kmp.poster ? `<a class="kmp-img" href="${CAMPAIGN_URL}"><img src="${esc(kmp.poster)}" alt="${esc(`${niceFull(pg)} yılbaşı kampanyası afişi`)}" width="720" height="900" loading="lazy" decoding="async"></a>` : ""}
<div>
<p class="kmp-tag">Yılbaşı kampanyası, ${esc(kmp.untilText)} kadar</p>
<p class="kmp-price">${esc(fmtNum(kmp.price))} TL <s>${esc(fmtNum(pg.price))} TL</s></p>
<p class="kmp-note">Nakit fiyat, stoklarla sınırlı.${kmp.note ? ` ${esc(kmp.note)}.` : ""} <a href="${CAMPAIGN_URL}">Kampanyadaki telefonlar</a></p>
</div>
</div>` : "";
  const variantTable = siblings.length > 1 ? `<h2>${esc(niceName(pg.base))} fiyatları</h2>
<table>
<tbody>
${siblings.map((x) => {
    const k = siteCampaign(x, campaign);
    const cell = `${esc(priceText(x))}${k ? ` (kampanyada ${esc(fmtNum(k.price))} TL)` : ""}, ${esc(STOCK_LABEL_TR[x.stock].toLocaleLowerCase("tr"))}`;
    const v = esc(shortVariant(variantOf(x)) || niceName(x.base));
    return `<tr><th scope="row">${x === pg ? v : `<a href="${esc(pagePath(x))}">${v}</a>`}</th><td>${cell}</td></tr>`;
  }).join("\n")}
</tbody>
</table>` : "";

  return `${headCommon({ title, description, url, image: kmp && kmp.poster ? kmp.poster : pg.image, token, ld: [product, crumbs], noindex: pg.sold, kmpStyle: !!kmp })}
<body>
<div class="wrap">
${topBar(biz)}
<main>
<ol class="crumbs">
<li><a href="/">Ana sayfa</a></li>
<li><a href="${esc(groupHref)}">${esc(groupTitle)}</a></li>
<li>${esc(pg.brand)}</li>
</ol>
<div class="product">
${pg.image ? `<div class="stage"><img src="${esc(pg.image)}" alt="${esc(pg.name)}" data-stage="${pg.imageKind}" width="480" height="480" decoding="async" fetchpriority="high"></div>` : ""}
<div>
<p class="eyebrow">${esc(pg.brand)}</p>
<h1>${esc(pg.name)}</h1>
${pg.keySpecs ? `<p class="keyspecs">${esc(pg.keySpecs)}</p>\n` : ""}<p class="price${pg.sold || pg.price === null ? " ask" : ""}">${esc(priceText(pg))}</p>
<p class="stockline ${stockClass}">${esc(stockLabel)}</p>
${kmpBox ? kmpBox + "\n" : ""}${taksit ? `<a class="btn taksit-btn" href="/taksit/?fiyat=${Math.round(pg.price)}">Kredi kartı taksit hesapla →</a>` : ""}
<div class="actions">
<a class="btn wa" href="${esc(wa)}" rel="noopener noreferrer" target="_blank">${pg.sold ? "Benzerini WhatsApp’tan Sor" : "WhatsApp’tan Sor"}</a>
<a class="btn" href="${esc(pg.catalogHref)}">Katalogda Aç</a>
</div>
<ul class="info">
<li>Türkiye’nin 81 iline anlaşmalı kargo</li>
<li>Fiyat ve stok katalogla birlikte güncellenir; sipariş öncesi WhatsApp’tan teyit edin</li>
</ul>
</div>
</div>
${pg.specs.length ? `<h2>Özellikler</h2>
<table>
<tbody>
${pg.specs.map((r) => `<tr><th scope="row">${esc(r[0])}</th><td>${esc(r[1])}</td></tr>`).join("\n")}
</tbody>
</table>` : ""}
${details.length ? `<h2>Ayrıntılı özellikler</h2>
<table>
<tbody>
${details.map((x) => `<tr><th scope="row">${esc(x[0])}</th><td>${esc(x[1])}</td></tr>`).join("\n")}
</tbody>
</table>
<p class="note">Üretici bilgileridir; satıldığı bölgeye göre küçük farklar olabilir.</p>\n` : ""}${variantTable ? variantTable + "\n" : ""}${pg.note ? `<p class="note">${esc(pg.note)}</p>` : ""}
${pg.summary ? `<h2>Ürün hakkında</h2>
<p class="about">${esc(pg.summary)}</p>` : ""}
<h2>Alışveriş bilgileri</h2>
<ul class="info shop">
<li><b>Kargo:</b> Gaziantep’teki mağazamızdan Türkiye’nin 81 iline anlaşmalı kargo ile gönderilir. Kargo ücreti bize aittir; siparişten sonra ortalama 2 günde teslim edilir.</li>
<li><b>İade:</b> Teslimden itibaren 7 gün içinde iade; iade kargo ücreti alıcıya aittir. <a href="/iade-politikasi/">İade koşulları</a></li>
${taksit ? `<li><b>Taksit:</b> Kredi kartına ${rules.TAKSIT_MAX} aya kadar taksit (${esc(rules.TAKSIT_CARDS)}). <a href="/taksit/">Taksit hesapla</a></li>\n` : ""}<li><b>Mağazadan teslim:</b> ${esc(biz.address)}</li>
</ul>
${similar.length ? `<h2>Aynı bütçede diğer telefonlar</h2>
<ul class="more">
${similar.map((o) => `<li><a href="${esc(pagePath(o))}">${esc(niceFull(o))}<span>${esc(priceText(o))}</span></a></li>`).join("\n")}
</ul>\n` : ""}${others.length ? `<h2>${esc(othersTitle)}</h2>
<ul class="more">
${others.map((o) => `<li><a href="${esc(pagePath(o))}">${esc(o.name)}<span>${esc(priceText(o))}</span></a></li>`).join("\n")}
</ul>` : ""}
</main>
${footer(biz, token)}`;
}

// Yilbasi telefon kampanyasi: afisler + normal/kampanya fiyati tablosu. Kampanya
// bitince sayfa silinmez (paylasilan baglantilar bozulmasin), "sona erdi" der ve
// Google'dan cikar (noindex).
function renderCampaignPage(pages, campaign, biz, token) {
  const url = SITE_ORIGIN + CAMPAIGN_URL;
  const list = pages.map((pg) => ({ pg, k: siteCampaign(pg, campaign) })).filter((x) => x.k).sort((a, b) => a.k.price - b.k.price);
  const withPoster = list.filter((x) => x.k.poster);
  const crumbs = `<ol class="crumbs"><li><a href="/">Ana sayfa</a></li><li><a href="/${PHONE_DIR}/#telefonlar">Cep Telefonları</a></li><li>Yılbaşı kampanyası</li></ol>`;
  if (!list.length) {
    return `${headCommon({ title: "Yılbaşı Telefon Kampanyası Sona Erdi | MİX GSM", description: "Yılbaşı telefon kampanyası sona erdi. Güncel telefon fiyatları MİX GSM fiyat listesinde.", url, image: "", token, ld: [], noindex: true })}
<body>
<div class="wrap">
${topBar(biz)}
<main>
${crumbs}
<h1>Yılbaşı kampanyası sona erdi</h1>
<p class="note">Güncel fiyatlar için <a href="/fiyat-listesi/">fiyat listesine</a> bakın ya da WhatsApp’tan sorun.</p>
</main>
${footer(biz, token)}`;
  }
  const until = list[0].k.untilText;
  const first = list[0];
  const description = fitText([`Yılbaşı telefon fiyatları ${until} kadar:`, `${list.length} model,`, `${fmtNum(first.k.price)} TL’den başlıyor.`, "Türkiye geneline ücretsiz kargo,", "7 gün içinde iade."], DESCRIPTION_MAX);
  const itemList = { "@context": "https://schema.org", "@type": "ItemList", name: "Yılbaşı Telefon Kampanyası", numberOfItems: list.length,
    itemListElement: list.map((x, i) => ({ "@type": "ListItem", position: i + 1, name: niceFull(x.pg), url: pageUrl(x.pg) })) };
  return `${headCommon({ title: "Yılbaşı Telefon Kampanyası 2027 | MİX GSM", description, url, image: withPoster.length ? withPoster[withPoster.length - 1].k.poster : "", token, ld: [itemList], kmpStyle: true })}
<body>
<div class="wrap">
${topBar(biz)}
<main>
${crumbs}
<h1>Yılbaşı telefon kampanyası</h1>
<p class="note">${esc(until)} kadar, stoklarla sınırlı. Nakit fiyatlardır, kargo ücretsizdir.</p>
<h2>Kampanya fiyatları</h2>
<table class="cmp kmp-t">
<thead><tr><th scope="col">Model</th><th scope="col">Normal</th><th scope="col">Kampanya</th></tr></thead>
<tbody>
${list.map(({ pg, k }) => `<tr><th scope="row"><a href="${esc(pagePath(pg))}">${esc(niceFull(pg))}</a>${k.note ? ` (${esc(k.note.toLocaleLowerCase("tr"))})` : ""}</th><td><s>${esc(fmtNum(pg.price))} TL</s></td><td><b>${esc(fmtNum(k.price))} TL</b></td></tr>`).join("\n")}
</tbody>
</table>
${withPoster.length ? `<h2>Kampanya afişleri</h2>
<ul class="posters">
${withPoster.map(({ pg, k }) => `<li><a href="${esc(pagePath(pg))}"><img src="${esc(k.poster)}" alt="${esc(`${niceFull(pg)} yılbaşı kampanyası, ${fmtNum(k.price)} TL`)}" width="720" height="900" loading="lazy" decoding="async">${esc(niceFull(pg))}<span>${esc(fmtNum(k.price))} TL</span></a></li>`).join("\n")}
</ul>` : ""}
${SHOP_INFO(biz)}
</main>
${footer(biz, token)}`;
}

// Ana sayfadaki kampanya seridi: index.html'deki iki isaret arasi doldurulur/bosaltilir.
const HOME_START = "<!-- kampanya-serit:basla -->";
const HOME_END = "<!-- kampanya-serit:bitir -->";
function homeStrip(html, active, untilText) {
  const a = html.indexOf(HOME_START), b = html.indexOf(HOME_END);
  if (a < 0 || b < a) return html;
  const body = active ? `
<style>.ny-strip{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:4px 12px;margin:24px auto;width:min(100% - 32px,1120px);box-sizing:border-box;padding:16px 20px;border-radius:16px;background:#8f1d2c;color:#fff;text-decoration:none;font-size:16px;line-height:1.4;text-align:center}.ny-strip b{font-weight:700}.ny-strip:focus-visible{outline:2px solid currentColor;outline-offset:3px}</style>
<a class="ny-strip" href="${CAMPAIGN_URL}"><b>Yılbaşı telefon kampanyası</b><span>${esc(untilText)} kadar. Fiyatlara bakın →</span></a>
` : "\n";
  return html.slice(0, a + HOME_START.length) + body + html.slice(b);
}

// Ana sayfadaki Xiaomi 18 bolumunun gorselleri: kampanya surerken kampanya afisi,
// bitince urunun kendi fotografi. Urun ya da gorsel yoksa mevcut gorsel kalir.
function homeSpot(html, pages, campaign) {
  return html.replace(/(<a class="spot18-poster" href="#urun\/([a-z0-9-]+)"[^>]*>)<img [^>]*>(<\/a>)/g, (all, open, slug, close) => {
    const pg = pages.find((x) => x.slug === slug);
    if (!pg) return all;
    const k = siteCampaign(pg, campaign);
    if (k && k.poster) return `${open}<img src="${esc(k.poster.slice(1))}" alt="${esc(`${niceFull(pg)} yılbaşı kampanyası, ${fmtNum(k.price)} TL`)}" width="720" height="900" loading="lazy" decoding="async">${close}`;
    if (!pg.image) return all;
    return `${open}<img src="${esc(pg.image.slice(1))}" alt="${esc(niceFull(pg))}" data-foto width="720" height="900" loading="lazy" decoding="async">${close}`;
  });
}

function renderIndexPage(pages, biz, token) {
  const url = `${SITE_ORIGIN}/${PHONE_DIR}/`;
  const sections = [
    ["telefonlar", "Cep Telefonları", pages.filter((p) => p.kind === "phone" && p.group === "PHONE")],
    ["kisisel-bakim", "Kişisel Bakım", pages.filter((p) => p.kind === "phone" && p.group === "PERSONAL_CARE")],
    ["laptoplar", "Laptoplar", pages.filter((p) => p.kind === "laptop" && !p.sold)],
  ].filter((s) => s[2].length);
  const listed = sections.reduce((n, s) => n + s[2].length, 0);
  const description = `MİX GSM’deki tüm ürünlerin sayfaları: ${listed} ürün, güncel fiyat ve stok bilgisiyle. Türkiye geneline kargo.`;
  const itemList = {
    "@context": "https://schema.org", "@type": "ItemList", name: "MİX GSM Tüm Ürünler", numberOfItems: listed,
    itemListElement: sections.flatMap((s) => s[2]).map((p, i) => ({ "@type": "ListItem", position: i + 1, name: p.name, url: pageUrl(p) })),
  };
  let body = "";
  sections.forEach(([id, title, list]) => {
    body += `<h2 id="${id}">${esc(title)}</h2>\n<ul class="more">\n`
      + list.map((p) => `<li><a href="${esc(pagePath(p))}">${esc(p.name)}<span>${esc(priceText(p))}</span></a></li>`).join("\n")
      + "\n</ul>\n";
  });
  return `${headCommon({ title: "Tüm Ürünler: Telefon, Laptop ve Kişisel Bakım | MİX GSM", description, url, image: "", token, ld: [itemList] })}
<body>
<div class="wrap">
${topBar(biz)}
<main>
<h1>Tüm Ürünler</h1>
<p class="note">Her ürünün kendi sayfasında güncel fiyat, stok ve özellikler yer alır. Filtreleme ve karşılaştırma için <a href="/">kataloğu</a> kullanabilirsiniz.</p>
${body}</main>
${footer(biz, token)}`;
}


// ---------------------------------------------------------------- rehber sayfalari
// Yapay zeka aramalari ve Google icin "hangi telefonu/laptopu almaliyim"
// turu sayfalar. ICERIK KURALI: urun listeleri, fiyatlar ve ozellikler YALNIZ
// katalogdan gelir (her guncellemede otomatik yenilenir); elle yazilan metin
// genel secim tavsiyesidir, hicbir urun hakkinda katalogda olmayan iddia yoktur.
// Listesi 2 urunden az kalan rehber uretilmez (sayfa silinir).
const GUIDE_MIN_ITEMS = 2;
const fmtTL = (n) => `${fmtNum(n)} TL`;
const SHOP_INFO = (biz) => `<h2>Alışveriş bilgileri</h2>
<ul class="info shop">
<li><b>Kargo:</b> Türkiye’nin 81 iline anlaşmalı kargo. Kargo ücreti bize aittir; siparişten sonra ortalama 2 günde teslim edilir.</li>
<li><b>İade:</b> Teslimden itibaren 7 gün içinde iade; iade kargo ücreti alıcıya aittir. <a href="/iade-politikasi/">İade koşulları</a></li>
<li><b>Taksit:</b> Yapı Kredi World, VakıfBank World, QNB ve Enpara kredi kartlarına 8 aya kadar taksit. <a href="/taksit/">Taksit hesapla</a></li>
<li><b>Mağaza:</b> ${esc(biz.address)}</li>
</ul>`;

const PHONE_TIPS = [
  "<b>Depolama:</b> Fotoğraf ve video çekiyorsanız 256 GB, uzun yıllar kullanacaksanız 512 GB rahat ettirir.",
  "<b>Batarya:</b> mAh değeri büyüdükçe pil genellikle daha uzun dayanır; yoğun kullanımda 5000 mAh ve üstüne bakın.",
  "<b>İşlemci:</b> Oyun ve ağır uygulamalar için üst seri işlemciler (örneğin Snapdragon 8 serisi, Dimensity 9000 serisi, Apple A serisi) daha akıcıdır.",
  "<b>Bağlantı:</b> Türkiye’de 5G yaygınlaştıkça 5G destekli model, telefonu daha uzun süre güncel tutar.",
];
const LAPTOP_TIPS = [
  "<b>RAM:</b> Günlük ve ofis kullanımında 8 GB yeterli, çok sekmeli çalışma ve oyunda 16 GB önerilir.",
  "<b>Depolama:</b> SSD/NVMe disk, eski tip diske göre açılışı ve programları çok hızlandırır.",
  "<b>Ekran kartı:</b> Oyun ve grafik işleri için ayrı (harici) ekran kartı ve yüksek Hz’li ekran önemlidir.",
  "<b>İkinci el:</b> Kozmetik puanı, pil sağlığı ve adaptörün orijinal olup olmadığı ürün sayfasında yazar; satın almadan önce bakın.",
];

function guideDefs(pages) {
  const phones = pages.filter((p) => p.kind === "phone" && p.group === "PHONE" && p.stock === "IN" && p.price !== null);
  const laptops = pages.filter((p) => p.kind === "laptop" && !p.sold && p.stock === "IN" && p.price !== null);
  const byPrice = (a, b) => a.price - b.price;
  const list = [
    {
      slug: "20000-tl-alti-telefon", kind: "list",
      title: "20.000 TL Altı Telefonlar: Güncel Fiyatlar",
      h1: "20.000 TL altı telefonlar",
      intro: "MİX GSM’de şu an stokta olan, nakit fiyatı 20.000 TL ve altındaki sıfır telefonlar, fiyatına göre sıralı. Liste katalogla birlikte otomatik güncellenir.",
      items: phones.filter((p) => p.price <= 20000).sort(byPrice), tips: PHONE_TIPS,
    },
    {
      slug: "20000-40000-tl-arasi-telefon", kind: "list",
      title: "20.000–40.000 TL Arası Telefonlar: Güncel Fiyatlar",
      h1: "20.000–40.000 TL arası telefonlar",
      intro: "Orta-üst segment: MİX GSM’de stokta olan, nakit fiyatı 20.000 ile 40.000 TL arasındaki sıfır telefonlar, fiyatına göre sıralı.",
      items: phones.filter((p) => p.price > 20000 && p.price <= 40000).sort(byPrice), tips: PHONE_TIPS,
    },
    {
      slug: "ust-segment-telefon", kind: "list",
      title: "Üst Segment Telefonlar (40.000 TL Üstü): Güncel Fiyatlar",
      h1: "Üst segment telefonlar (40.000 TL üstü)",
      intro: "Amiral gemisi modeller: MİX GSM’de stokta olan, nakit fiyatı 40.000 TL’nin üstündeki sıfır telefonlar, fiyatına göre sıralı.",
      items: phones.filter((p) => p.price > 40000).sort(byPrice), tips: PHONE_TIPS,
    },
    {
      slug: "oyun-laptopu", kind: "list",
      title: "Oyun Laptopları: Stoktaki Modeller ve Fiyatları",
      h1: "Oyun laptopları",
      intro: "MİX GSM’de şu an stokta olan, oyun için ayrılmış sıfır ve ikinci el laptoplar, fiyatına göre sıralı. İşlemci, RAM ve ekran kartı bilgisi her ürünün yanında.",
      items: laptops.filter((p) => /gaming|oyun/i.test(p.usage)).sort(byPrice), tips: LAPTOP_TIPS,
    },
    {
      slug: "ofis-ve-ogrenci-laptopu", kind: "list",
      title: "Ofis ve Öğrenci Laptopları: Stoktaki Modeller",
      h1: "Ofis ve öğrenci laptopları",
      intro: "İş, ders ve günlük kullanım için MİX GSM’de şu an stokta olan sıfır ve ikinci el laptoplar, fiyatına göre sıralı.",
      items: laptops.filter((p) => /ofis|öğrenci|ogrenci|günlük|gunluk/i.test(p.usage)).sort(byPrice), tips: LAPTOP_TIPS,
    },
  ];
  // Karsilastirmalar: katalogdaki model adlariyla (her modelin tum varyantlari).
  const PAIRS = [
    ["MI 15T PRO", "MI 17T PRO"],
    ["MI 17T", "MI 17T PRO"],
    ["REDMI NOTE 14 PRO PLUS 5G", "REDMI NOTE 15 PRO PLUS 5G"],
    ["S25 ULTRA", "S26 ULTRA"],
    ["IPHONE 17 PRO", "IPHONE 18 PRO"],
    // Instagram'da en cok izlenen kiyaslar (31.12.2026 Metricool): ayni eslesmeler sitede de olsun.
    ["MI 17 PRO MAX", "MI 18 PRO MAX GLOBAL"],
    ["MI 18 PRO", "MI 18 PRO MAX GLOBAL"],
    ["IPHONE 17 PRO MAX", "MI 17 PRO MAX"],
  ];
  const all = pages.filter((p) => p.kind === "phone" && p.group === "PHONE");
  PAIRS.forEach(([a, b]) => {
    const A = all.filter((p) => p.model === a), B = all.filter((p) => p.model === b);
    if (!A.length || !B.length) return;
    const nameA = A[0].base, nameB = B[0].base;
    list.push({
      slug: `${normSlug(nameA)}-vs-${normSlug(nameB)}`, kind: "compare",
      title: `${nameA} vs ${nameB}: Farklar ve Fiyatlar`,
      h1: `${nameA} vs ${nameB}`,
      intro: `${nameA} ile ${nameB} arasındaki farklar: ekran, işlemci, kamera, batarya ve MİX GSM’deki güncel fiyatlar. Tablo katalogdaki bilgilerden otomatik oluşturulur.`,
      a: A, b: B, items: A.concat(B), tips: PHONE_TIPS,
    });
  });
  return list.filter((g) => g.kind === "compare" || g.items.length >= GUIDE_MIN_ITEMS);
}
const normSlug = (t) => clean(t).toLocaleLowerCase("tr-TR").replace(/ı/g, "i").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ö/g, "o").replace(/ç/g, "c").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function itemSpecLine(p) {
  if (p.kind === "laptop") return p.keySpecs || "";
  const get = (k) => (p.specs.find((r) => r[0] === k) || [])[1] || "";
  return [get("İşlemci"), get("Batarya")].filter(Boolean).join(" · ");
}

function compareTable(g) {
  const pick = (list, k) => { const v = [...new Set(list.map((p) => (p.specs.find((r) => r[0] === k) || [])[1]).filter(Boolean))]; return v.join(" · "); };
  const minPrice = (list) => { const ps = list.filter((p) => p.price !== null && p.stock !== "OUT").map((p) => p.price); return ps.length ? `${fmtTL(Math.min(...ps))}’den başlayan` : "Fiyat için sorun"; };
  const rows = [["Güncel fiyat", minPrice(g.a), minPrice(g.b)]].concat(
    ["RAM / Depolama", "Ekran", "İşlemci", "Kamera", "Batarya", "Bağlantı"].map((k) => [k, pick(g.a, k), pick(g.b, k)]).filter((r) => r[1] || r[2]));
  const diffs = rows.slice(1).filter((r) => r[1] && r[2] && r[1] !== r[2]).map((r) => `<li><b>${esc(r[0])}:</b> ${esc(g.a[0].base)} ${esc(r[1])}, ${esc(g.b[0].base)} ${esc(r[2])}.</li>`);
  const same = rows.slice(1).filter((r) => r[1] && r[1] === r[2]).map((r) => r[0]);
  return `<table class="cmp">
<thead><tr><th scope="col"></th><th scope="col">${esc(g.a[0].base)}</th><th scope="col">${esc(g.b[0].base)}</th></tr></thead>
<tbody>
${rows.map((r) => `<tr><th scope="row">${esc(r[0])}</th><td>${esc(r[1] || "—")}</td><td>${esc(r[2] || "—")}</td></tr>`).join("\n")}
</tbody>
</table>
${diffs.length ? `<h2>Öne çıkan farklar</h2>\n<ul class="info">\n${diffs.join("\n")}\n</ul>` : ""}
${same.length ? `<p class="note">Aynı olanlar: ${esc(same.join(", "))}.</p>` : ""}`;
}

function renderGuidePage(g, guides, biz, token) {
  const url = `${SITE_ORIGIN}/${GUIDE_DIR}/${g.slug}/`;
  const count = g.items.length;
  const description = fitText([g.intro.split(". ")[0] + ".", `${count} model, güncel fiyatlarla.`, "Ücretsiz kargo, 8 aya kadar taksit."], DESCRIPTION_MAX);
  const title = firstFitting([`${g.title} | MİX GSM`, g.title, `${g.h1} Fiyatları | MİX GSM`, `${g.h1} | MİX GSM`, g.h1], TITLE_MAX);
  const ld = [
    { "@context": "https://schema.org", "@type": "ItemList", name: g.h1, numberOfItems: count,
      itemListElement: g.items.map((p, i) => ({ "@type": "ListItem", position: i + 1, name: p.name, url: pageUrl(p) })) },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "MİX GSM", item: SITE_ORIGIN + "/" },
      { "@type": "ListItem", position: 2, name: "Rehberler", item: `${SITE_ORIGIN}/${GUIDE_DIR}/` },
      { "@type": "ListItem", position: 3, name: g.h1, item: url }] },
  ];
  const listHtml = `<ul class="more">\n${g.items.map((p) => `<li><a href="${esc(pagePath(p))}">${esc(p.name)}<span>${esc([priceText(p), itemSpecLine(p)].filter(Boolean).join(" · "))}</span></a></li>`).join("\n")}\n</ul>`;
  const others = guides.filter((x) => x !== g);
  return `${headCommon({ title, description, url, image: "", token, ld })}
<body>
<div class="wrap">
${topBar(biz)}
<main>
<ol class="crumbs">
<li><a href="/">Ana sayfa</a></li>
<li><a href="/${GUIDE_DIR}/">Rehberler</a></li>
</ol>
<h1>${esc(g.h1)}</h1>
<p class="about lead">${esc(g.intro)}</p>
${g.kind === "compare" ? compareTable(g) + `\n<h2>Tüm sürümler ve fiyatlar</h2>\n${listHtml}` : `<h2>Stoktaki modeller (${count})</h2>\n${listHtml}`}
<h2>Seçerken nelere bakmalı?</h2>
<ul class="info">
${g.tips.map((t) => `<li>${t}</li>`).join("\n")}
</ul>
${SHOP_INFO(biz)}
${others.length ? `<h2>Diğer rehberler</h2>\n<ul class="more">\n${others.map((o) => `<li><a href="/${GUIDE_DIR}/${o.slug}/">${esc(o.h1)}</a></li>`).join("\n")}\n</ul>` : ""}
</main>
${footer(biz, token)}`;
}

function renderGuideIndex(guides, biz, token) {
  const url = `${SITE_ORIGIN}/${GUIDE_DIR}/`;
  const ld = [{ "@context": "https://schema.org", "@type": "ItemList", name: "MİX GSM Rehberler", numberOfItems: guides.length,
    itemListElement: guides.map((g, i) => ({ "@type": "ListItem", position: i + 1, name: g.h1, url: `${url}${g.slug}/` })) }];
  const section = (kind, title) => {
    const l = guides.filter((g) => g.kind === kind);
    return l.length ? `<h2>${title}</h2>\n<ul class="more">\n${l.map((g) => `<li><a href="/${GUIDE_DIR}/${g.slug}/">${esc(g.h1)}<span>${g.items.length} model</span></a></li>`).join("\n")}\n</ul>\n` : "";
  };
  return `${headCommon({ title: "Telefon ve Laptop Rehberleri | MİX GSM", description: "Bütçeye göre telefon listeleri, oyun ve ofis laptopları, model karşılaştırmaları. Fiyatlar MİX GSM kataloğuyla otomatik güncellenir.", url, image: "", token, ld })}
<body>
<div class="wrap">
${topBar(biz)}
<main>
<h1>Rehberler</h1>
<p class="note">Hangi telefonu ya da laptopu alacağınıza karar vermenize yardımcı listeler. Ürünler ve fiyatlar MİX GSM kataloğundan otomatik gelir.</p>
${section("list", "Bütçeye ve kullanıma göre")}${section("compare", "Karşılaştırmalar")}</main>
${footer(biz, token)}`;
}

// llms.txt: yapay zeka asistanlari icin sitenin kisa ozeti (llmstxt.org onerisi).
// Yalniz dogrulanmis isletme bilgisi ve sayfa adresleri; fiyat yazilmaz.
function renderLlmsTxt(pages, guides, biz) {
  const n = (k) => pages.filter((p) => !p.sold && (k === "laptop" ? p.kind === "laptop" : p.kind === "phone" && p.group === k)).length;
  return `# MİX GSM

> Gaziantep merkezli telefon ve teknoloji mağazası. Sıfır cep telefonu, sıfır ve ikinci el laptop, Dyson/Braun/Philips kişisel bakım ürünleri satar; Türkiye’nin 81 iline kargo ile gönderir.

- Adres: ${biz.address}
- Telefon / WhatsApp sipariş: ${biz.phone.display}
- Kargo: Türkiye geneli, kargo ücreti mağazaya ait, siparişten sonra ortalama 2 günde teslim
- İade: Teslimden itibaren 7 gün; iade kargo ücreti alıcıya ait
- Taksit: Yapı Kredi World, VakıfBank World, QNB ve Enpara kredi kartlarına en fazla 8 taksit (hesaplayıcı: https://mixgsm.tr/taksit/)
- 9, 12, 18 veya 24 ay gibi 8 aydan uzun taksit yapılmaz
- Teknik servis: telefon ekran, batarya, şarj soketi ve yazılım onarımı; laptop ve masaüstü PC tamir/bakım. Türkiye geneli kargoyla tamir: arıza kontrolü ücretsiz, dönüş kargosu mağazaya ait, değişen parçaya 3 ay garanti (https://mixgsm.tr/teknik-servis/)
- Takas ve ikinci el telefon alım-satımı yapılmaz
- Fiyatlar dolar kuruna göre değişebilir; sipariş öncesi WhatsApp’tan teyit edilir

## Ürünler

- [Tüm ürünler](${SITE_ORIGIN}/${PHONE_DIR}/): ${n("PHONE")} telefon, ${n("laptop")} laptop, ${n("PERSONAL_CARE")} kişisel bakım ürünü; her ürünün kendi sayfası, güncel fiyatı ve stok durumu
- [Güncel fiyat listesi](${SITE_ORIGIN}/fiyat-listesi/): tüm telefonların fiyat ve stok tablosu
- [Ana sayfa ve katalog](${SITE_ORIGIN}/): arama, filtre ve karşılaştırma

## Rehberler

${guides.map((g) => `- [${g.h1}](${SITE_ORIGIN}/${GUIDE_DIR}/${g.slug}/)`).join("\n")}

## Hizmetler

- [Telefon tamiri ve teknik servis](${SITE_ORIGIN}/teknik-servis/): kargoyla Türkiye geneli tamir, ücretsiz arıza kontrolü, 3 ay parça garantisi

## Politikalar

- [İade ve değişim politikası](${SITE_ORIGIN}/iade-politikasi/)
`;
}

// ---------------------------------------------------------------- uretim
// Sayfa modelleri (HTML cizilmeden): urun sayfalarinin ve fiyat listesinin
// (generate-price-page.js) ortak kaynagi; adres/slug mantigi tek yerde kalir.
function pageModels(siteRoot) {
  const read = (rel) => JSON.parse(fs.readFileSync(path.join(siteRoot, rel), "utf8"));
  const catalog = read("catalog.json");
  if (!catalog || !Array.isArray(catalog.products) || !catalog.products.length) throw new Error("catalog.json bos/gecersiz - urun sayfalari GUNCELLENMEDI.");
  let laptopCatalog = null;
  try { laptopCatalog = read("catalog-laptop.json"); } catch (e) { laptopCatalog = null; }   // laptop verisi yoksa yalniz telefon
  const rules = loadSiteRules(siteRoot);
  const matcher = loadSiteImageMatcher(siteRoot);
  // Urun sayfalari 29 Aralik duzenlemesinin 12 Ocak olcumu bitene kadar eski
  // fotografla kalir; bu tarihten sonraki ilk uretimde damgasiza gecer.
  matcher.setHideWatermarked(Date.now() >= CLEAN_PHOTOS_FROM);
  const listDir = (rel) => (fs.existsSync(path.join(siteRoot, rel)) ? fs.readdirSync(path.join(siteRoot, rel)) : []);
  const pages = phonePages(catalog, rules, matcher, listDir("photos"))
    .concat(laptopPages(laptopCatalog, rules, listDir(path.join("laptop-photos", "images")), readLaptopStage(siteRoot)));
  if (!pages.some((p) => p.kind === "phone")) throw new Error("Telefon urunu bulunamadi - urun sayfalari GUNCELLENMEDI.");
  return { pages, rules };
}

function buildAll(siteRoot) {
  const read = (rel) => JSON.parse(fs.readFileSync(path.join(siteRoot, rel), "utf8"));
  const biz = requireBusiness(read(path.join("feed", "business.public.json")));
  const { pages, rules } = pageModels(siteRoot);
  const token = readCounterToken(siteRoot);

  const campaign = readCampaign(siteRoot);
  const files = new Map();                                    // goreli yol -> icerik
  pages.forEach((pg) => files.set(`${pg.dir}/${pg.slug}/index.html`, renderProductPage(pg, pages, biz, rules, token, campaign)));
  files.set(`${PHONE_DIR}/index.html`, renderIndexPage(pages, biz, token));
  const guides = guideDefs(pages);
  guides.forEach((g) => files.set(`${GUIDE_DIR}/${g.slug}/index.html`, renderGuidePage(g, guides, biz, token)));
  if (guides.length) files.set(`${GUIDE_DIR}/index.html`, renderGuideIndex(guides, biz, token));
  files.set(`${GUIDE_DIR}/${CAMPAIGN_SLUG}/index.html`, renderCampaignPage(pages, campaign, biz, token));
  const llms = renderLlmsTxt(pages, guides, biz);
  return { pages, files, guides, llms, campaignActive: pages.some((pg) => siteCampaign(pg, campaign)) };
}

// Google Merchant Center yerel urun listelemesi (Gaziantep magazasi) icin iki TSV:
// urun verisi + magaza stok verisi. Merchant bu adresleri gunluk ceker.
// Yalniz fiyatli, gorselli, stokta (IN) urun gider. Telefonlarda yalniz "KAYITLI"
// olanlar: kayit durumu urun sayfalarinda hassas bilgi olarak gizli; kayitsiz ya
// da durumu belirsiz telefon herkese acik Google listesine girmez (isletme karari).
// Google'in Isletme Profiline verdigi magaza kodu (yeni profil ekraninda degistirilemiyor).
// Profil degisirse Merchant Center -> Isletme Profili baglantisindaki kodla guncelle.
const GOOGLE_STORE_CODE = "17557344197910298668";
const GOOGLE_PRODUCTS_FEED = "feed/google-urunler.tsv";
const GOOGLE_STOCK_FEED = "feed/google-magaza-stok.tsv";

const GOOGLE_CAMPAIGN_FILE = "feed/kampanya.json";
// Google Merchant listesine hic gonderilmeyen markalar (isletme karari, 29 Aralik 2026).
const GOOGLE_EXCLUDED_BRANDS = new Set(["DYSON"]);

// Gecici kampanya fiyatlari: YALNIZ magaza stok dosyasina yazilir, site fiyati
// degismez. Dosya yok/bozuk ya da tarih disindaysa kampanya yokmus gibi davranir.
function readCampaign(siteRoot, now = new Date()) {
  try {
    const c = JSON.parse(fs.readFileSync(path.join(siteRoot, GOOGLE_CAMPAIGN_FILE), "utf8"));
    const t = (s) => Date.parse(String(s).replace(/([+-]\d\d)(\d\d)$/, "$1:$2"));
    if (!(t(c.baslangic) <= now.getTime() && now.getTime() <= t(c.bitis))) return null;
    return {
      dates: `${c.baslangic}/${c.bitis}`,
      until: String(c.bitis).slice(0, 10),
      homeStrip: c.anaSayfaSeridi === true,
      untilText: clean(c.bitisYazi || `${Number(String(c.bitis).slice(8, 10))}.${String(c.bitis).slice(5, 7)}.${String(c.bitis).slice(0, 4)} tarihine`),
      items: new Map(c.urunler.filter((u) => u.id && u.fiyat > 0).map((u) => [u.id, u])),
    };
  } catch (e) {
    return null;
  }
}

function googleFeedFiles(pages, campaign = null) {
  const cell = (v) => clean(v).replace(/\t/g, " ");
  const tsv = (rows) => rows.map((r) => r.map(cell).join("\t")).join("\n") + "\n";
  const items = pages.filter((pg) => pg.price && pg.image && pg.stock === "IN" && !pg.sold
    && !GOOGLE_EXCLUDED_BRANDS.has(clean(pg.brand).toUpperCase())
    && (pg.kind !== "phone" || pg.group !== "PHONE" || pg.registration === "KAYITLI"));
  const price = (pg) => `${pg.price.toFixed(2)} TRY`;
  const products = [["id", "title", "description", "link", "image_link", "availability", "price", "condition", "brand", "identifier_exists"]]
    .concat(items.map((pg) => [
      pg.slug,
      pg.name.slice(0, 150),
      [pg.name + ".", pg.specs.map(([k, v]) => `${k}: ${v}`).join(", "), pg.note].filter(Boolean).join(" ").slice(0, 5000),
      pageUrl(pg),
      SITE_ORIGIN + pg.image,
      "in_stock",
      price(pg),
      pg.condition.endsWith("UsedCondition") ? "used" : "new",
      pg.brand,
      "no",
    ]));
  const stock = [["store_code", "id", "price", "availability"].concat(campaign ? ["sale_price", "sale_price_effective_date"] : [])]
    .concat(items.map((pg) => {
      if (!campaign) return [GOOGLE_STORE_CODE, pg.slug, price(pg), "in_stock"];
      const u = campaign.items.get(pg.slug);
      const row = (p, sale, dates) => [GOOGLE_STORE_CODE, pg.slug, p, "in_stock", sale, dates];
      if (!u || u.fiyat >= pg.price) return row(price(pg), "", "");
      const sale = `${u.fiyat.toFixed(2)} TRY`;
      return u.indirim === false ? row(sale, "", "") : row(price(pg), sale, campaign.dates);
    }));
  return new Map([[GOOGLE_PRODUCTS_FEED, tsv(products)], [GOOGLE_STOCK_FEED, tsv(stock)]]);
}

// Diskte bu scriptin urettigi (isaret tasiyan) sayfalar.
function existingGenerated(siteRoot) {
  const out = [];
  [PHONE_DIR, LAPTOP_DIR, GUIDE_DIR].forEach((dir) => {
    const abs = path.join(siteRoot, dir);
    if (!fs.existsSync(abs)) return;
    const top = path.join(abs, "index.html");
    if (fs.existsSync(top) && fs.readFileSync(top, "utf8").includes(PAGE_MARKER)) out.push(`${dir}/index.html`);
    fs.readdirSync(abs, { withFileTypes: true }).filter((e) => e.isDirectory()).forEach((e) => {
      const f = path.join(abs, e.name, "index.html");
      if (fs.existsSync(f) && fs.readFileSync(f, "utf8").includes(PAGE_MARKER)) out.push(`${dir}/${e.name}/index.html`);
    });
  });
  return out;
}

function sync(siteRoot, files, write) {
  let written = 0, removed = 0;
  files.forEach((content, rel) => {
    const abs = path.join(siteRoot, rel);
    const current = fs.existsSync(abs) ? fs.readFileSync(abs, "utf8").replace(/\r\n/g, "\n") : null;
    if (current === content) return;
    written++;
    if (!write) return;
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content, "utf8");
  });
  existingGenerated(siteRoot).filter((rel) => !files.has(rel)).forEach((rel) => {
    removed++;
    if (!write) return;
    const abs = path.join(siteRoot, rel);
    fs.unlinkSync(abs);
    const dir = path.dirname(abs);
    if (![PHONE_DIR, LAPTOP_DIR, GUIDE_DIR].includes(path.basename(dir)) && !fs.readdirSync(dir).length) fs.rmdirSync(dir);
  });
  return { written, removed };
}

// Site haritasi icin adresler (generate-sitemap.js kullanir).
function listPageUrls(siteRoot) {
  const { pages, guides, campaignActive } = buildAll(siteRoot);
  const guideUrls = guides.length ? [`${SITE_ORIGIN}/${GUIDE_DIR}/`].concat(guides.map((g) => `${SITE_ORIGIN}/${GUIDE_DIR}/${g.slug}/`)) : [];
  return [`${SITE_ORIGIN}/${PHONE_DIR}/`].concat(guideUrls, campaignActive ? [SITE_ORIGIN + CAMPAIGN_URL] : [], pages.filter((p) => !p.sold).map(pageUrl));
}

function main() {
  const check = process.argv.includes("--check");
  const { pages, files, llms, campaignActive } = buildAll(ROOT);              // hata olursa hicbir dosya yazilmaz
  const campaign = readCampaign(ROOT);
  const home = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  files.set("index.html", homeSpot(homeStrip(home, campaignActive && campaign.homeStrip, campaign ? campaign.untilText : ""), pages, campaign));
  const { written, removed } = sync(ROOT, new Map([...files, ...googleFeedFiles(pages, campaign), ["llms.txt", llms]]), !check);
  if (check) {
    if (written || removed) { console.log(`::error::urun sayfalari guncel degil: ${written} degisecek, ${removed} silinecek (node scripts/generate-product-pages.js)`); process.exitCode = 1; }
    else console.log(`Urun sayfalari guncel (${pages.length} urun).`);
    return;
  }
  console.log(`Urun sayfalari: ${pages.length} urun; ${written} dosya yazildi, ${removed} dosya silindi.`);
}

if (require.main === module) {
  try { main(); } catch (err) { console.error("HATA:", err.message); process.exit(1); }
}

module.exports = { GUIDE_DIR, guideDefs, pageModels, pageUrl, buildAll, sync, existingGenerated, listPageUrls, loadSiteRules, phonePages, laptopPages, renderProductPage, googleFeedFiles, readCampaign, niceName, homeStrip, homeSpot, PAGE_MARKER, PHONE_DIR, LAPTOP_DIR };
