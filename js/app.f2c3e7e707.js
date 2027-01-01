// MIX GSM - site uygulama kodu. Degistirdikten sonra: node scripts/asset-version.js
// REDESIGN SAĞLAMLAŞTIRMA — KAPSÜLLEME: tüm uygulama kodu tek bir fonksiyon
// kapsamında. Telefon durumu (products, cat, q, sort, favs, compareList…) ve
// laptop durumu (LaptopStore, LaptopFilters…) artık global DEĞİL; satır içi
// olay kalmadığı için hiçbir fonksiyonun global olması gerekmiyor. Dışarıya
// hiçbir şey açılmaz (eski window.MIXGSM tanılama arayüzü kaldırıldı).
(function () {
// GÜVENLİK (tıklama tuzağı / clickjacking): GitHub Pages "frame-ancestors" başlığı
// gönderemiyor. Site başka bir sitenin çerçevesi (iframe) içinde açılırsa içerik
// gizlenir ve ziyaretçiye siteyi kendi sekmesinde açan tek bir bağlantı gösterilir.
if (window.top !== window.self) {
  const guard = () => {
    const a = document.createElement('a');
    a.href = location.href; a.target = '_top'; a.rel = 'noopener';
    a.textContent = 'MİX GSM sitesini açmak için dokunun';
    a.style.cssText = 'display:block;padding:24px;font:600 16px system-ui,sans-serif;text-align:center;color:#111;background:#fff';
    document.body.replaceChildren(a);
  };
  if (document.body) guard(); else document.addEventListener('DOMContentLoaded', guard, { once: true });
  return;
}
// TELEFON FOTOĞRAFLARI KENDİ ALAN ADIMIZDAN: ürün fotoğrafları artık
// raw.githubusercontent.com yerine aynı siteden (/photos/...) yüklenir. Telefon
// ikinci bir sunucuya bağlanmaz, tarayıcı önbelleği 5 yerine 10 dakikadır.
// Veri (Sheet/katalog) ve doğrulama kuralları DEĞİŞMEDİ: Sheet'e yine GitHub
// linki yazılır; yalnız ekrana basılırken adres çevrilir.
const PHOTO_RAW_BASE = 'https://raw.githubusercontent.com/mixgsm/mixgsm/main/photos/';
const PHOTO_SITE_BASE = '/photos/';
const PHONE_NO_PHOTO_SRC = PHOTO_SITE_BASE + 'gorsel-yok.jpg';
function sitePhotoUrl(url) {
  const u = String(url || '');
  return u.startsWith(PHOTO_RAW_BASE) ? PHOTO_SITE_BASE + u.slice(PHOTO_RAW_BASE.length) : u;
}
// GÜVENLİK AĞI: yeni yüklenen bir fotoğraf sitede birkaç dakika gecikmeli
// yayına girer. Aynı siteden yüklenemeyen fotoğraf BİR KEZ eski GitHub
// adresinden denenir; o da olmazsa mevcut yedek zinciri (sonraki fotoğraf /
// "görsel yok") aynen çalışır. Diğer hata dinleyicilerinden ÖNCE kaydedilir.
document.addEventListener('error', e => {
  const t = e.target;
  if (!t || t.tagName !== 'IMG') return;
  let path = '';
  try {
    const u = new URL(t.currentSrc || t.src, location.href);
    if (u.origin === location.origin && u.pathname.startsWith(PHOTO_SITE_BASE)) path = u.pathname.slice(PHOTO_SITE_BASE.length);
  } catch (err) { return; }
  if (!path || !/^[A-Za-z0-9._%-]+$/.test(path) || t.dataset.rawRetry === path) return;
  t.dataset.rawRetry = path;   // her fotoğraf için yalnız bir kez
  e.stopImmediatePropagation();
  t.src = PHOTO_RAW_BASE + path;
}, true);
// Ortak body-scroll-kilidi (telefon VE laptop tum modal/cekmece acilis-kapanis
// noktalari tarafindan kullanilir). Duz "overflow:hidden" iOS Safari'de arka
// plan icerigin hala kaydirilabilir kalmasina yol acabiliyordu; bu yuzden
// position:fixed + scroll-offset restorasyonu tekniğine geçildi. Idempotent:
// zaten kilitliyken tekrar cagrilirsa (ic ice acilan modal) mevcut scroll
// offset'inin ustune yazmaz.
// ERİŞİLEBİLİRLİK: "hareketi azalt" tercihinde JS'ten başlatılan kaydırmalar da
// anında olur (CSS'teki scroll-behavior kuralı JS'teki behavior:'smooth'u ezmez).
function smoothOrAuto() {
  return (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) ? 'auto' : 'smooth';
}

let bodyScrollLockY = 0;
function lockBodyScroll() {
  if (document.body.style.position === 'fixed') return;
  bodyScrollLockY = window.scrollY || window.pageYOffset || 0;
  document.body.style.position = 'fixed';
  document.body.style.top = '-' + bodyScrollLockY + 'px';
  document.body.style.left = '0';
  document.body.style.right = '0';
  document.body.style.width = '100%';
  document.body.style.overflow = 'hidden';
}
function unlockBodyScroll() {
  document.body.style.position = '';
  document.body.style.top = '';
  document.body.style.left = '';
  document.body.style.right = '';
  document.body.style.width = '';
  document.body.style.overflow = '';
  // ONEMLI (2 ayri incelikle test edilerek bulundu):
  // 1) Site genelinde "html { scroll-behavior: smooth }" tanimli oldugu icin
  //    duz window.scrollTo(0, y) burada da animasyonlu/yavas calisiyor ve
  //    modal kapanisinda gozle gorulur, istenmeyen bir "kayma" efekti
  //    yaratiyor -> behavior:'instant' ile bu bypass ediliyor.
  // 2) position:fixed kaldirildiginda tarayici sayfa yuksekligini (ve dolayisiyla
  //    max scroll degerini) SENKRON olarak yeniden hesaplamiyor; bir sonraki
  //    satirda hemen scrollTo cagirilirsa bazen eski/kismi (kucuk) bir
  //    scrollHeight'a gore kirpilmis, YANLIS bir konuma atlayabiliyor. Asagidaki
  //    offsetHeight okumasi senkron bir reflow'u zorlayarak bunu engelliyor.
  void document.body.offsetHeight;
  window.scrollTo({ top: bodyScrollLockY, left: 0, behavior: 'instant' });
}

// DENETİM 2026-10-03 — ORTAK PENCERE/ÇEKMECE DURUMU: telefon ve laptop
// pencereleri eskiden kaydırma kilidini yalnız KENDİ listesine bakarak
// açıyordu (ör. laptop formu açıkken KVKK penceresi kapanınca arka plan
// kayabiliyordu). Artık tek liste: herhangi biri açıksa kilit kalır.
const OVERLAYS = [
  ['modal', 'open'], ['comparemodal', 'open'], ['favmodal', 'open'], ['findermodal', 'open'],
  ['legalmodal', 'open'], ['lightbox', 'active'], ['filterPanel', 'open'],
  ['laptopModal', 'open'], ['laptopFinderModal', 'open'], ['laptopFilterPanel', 'open']
];
function anyOverlayOpen() {
  return OVERLAYS.some(([id, cls]) => { const el = document.getElementById(id); return !!(el && el.classList.contains(cls)); });
}
function unlockBodyScrollIfIdle() {
  if (!anyOverlayOpen() && document.body.style.position === 'fixed') unlockBodyScroll();
}

let products = [];
let cat = "ALL", group = "ALL", q = "", sort = "default";
// Gelismis filtreler (Faz 11)
let ramFilter = "ALL", only5G = false, minBattery = 0, priceMin = null, priceMax = null;
// Akilli kullanim alani pilleri (Faz - Asama 1): sadece gercek sutun
// verisine (kamera MP, islemci metni) dayanan ek filtreler. "Oyun" pili
// eklenmedi - GPU/ekran yenileme hizi gibi veriler katalogda yok, bu yuzden
// uydurma bir kritere gore etiketlemek istemedik.
let minCamera = 0, minPerf = 0;
// IMEI/kayit durumu sitede GOSTERILMEZ ve filtrelenmez (sahip karari 2026-11-25;
// urun sayfasi/fiyat listesiyle ayni kural). Veri yalniz Google beslemesi
// filtresi icin katalogda kalir.
const favKey = "mixgsm-favorites-v15";
let favs = [];
// Karsilastirma listesi (favorilerden bagimsiz, gecici, sayfa yenilenince sifirlanir).
let compareList = [];
// "Sadece Farkları Göster" - karsilastirma tablosunda urunler arasinda AYNI
// olan satirlari gizleme tercihi (gecici, sayfa yenilenince sifirlanir).
let compareDiffOnly = false;
try {
  const saved = JSON.parse(localStorage.getItem(favKey) || "[]");
  // GÜVENİLMEYEN GİRDİ: tarayıcıda elle/eklentiyle değiştirilmiş kayıt
  // favori listesini bozmasın - yalnız makul uzunlukta metin anahtarlar,
  // tekrarsız ve sınırlı sayıda kabul edilir.
  favs = Array.isArray(saved)
    ? [...new Set(saved.filter(k => typeof k === 'string' && k.length > 0 && k.length <= 300))].slice(0, 200)
    : [];
} catch(e) { favs = [] }

// GUVENLIK/DAYANIKLILIK: localStorage.setItem gizli (private/incognito)
// sekmede, depolama kotasi dolduğunda veya kullanici tarayici ayarlarindan
// depolamayi engellediginde hata firlatabilir. Bu durumda favori islemi
// sadece bu oturumda (sayfa hafizasinda) calismaya devam etsin, tum site
// cokmesin - kullaniciya sessizce bir kez bilgi verilir.
let favStorageWarned = false;
function saveFavsToStorage() {
  try {
    localStorage.setItem(favKey, JSON.stringify(favs));
  } catch (e) {
    if (!favStorageWarned) {
      favStorageWarned = true;
      showToast('Favoriler bu oturumda çalışıyor ancak tarayıcınızda saklanamıyor.');
    }
  }
}

// Favori anahtari: depolama formati degismiyor (eski kayitli favoriler
// bozulmasin diye), ama KARSILASTIRMA normalizeTR ile yapiliyor - boylece
// sheet'te marka/model yazimindaki kucuk farklar (bosluk, buyuk/kucuk harf
// vb.) favorinin sessizce "kaybolmasina" sebep olmuyor.
function favKeyOf(p) { return `${p.b}|${p.m}|${p.s}`; }
function normalizedFavKey(rawKey) {
  return String(rawKey || '').split('|').map(part => normalizeTR(part)).join('|');
}
function isFav(p) {
  const target = normalizedFavKey(favKeyOf(p));
  return favs.some(k => normalizedFavKey(k) === target);
}

// --- Gelismis filtre yardimcilari (Faz 11) ---
// RAM/Hafiza sutunu serbest metin ("8 GB / 256 GB" gibi) - ilk sayiyi RAM
// olarak okuyoruz. Format uymuyorsa null donuyor (o urun RAM filtresine dahil edilmez).
function extractRAM(specText) {
  const text = String(specText || '');
  // Sadece "RAM / Depolama" formatinda ("8 GB / 256 GB" gibi) ilk sayiyi RAM
  // kabul ediyoruz. iPhone gibi tek sayili ("128 GB") girislerde bu aslinda
  // sadece depolama olabilir, RAM oldugundan emin olamayiz - bu yuzden
  // filtreye hic dahil etmiyoruz (yanlis bilgi vermemek icin).
  if (!text.includes('/')) return null;
  const m = text.match(/(\d+)\s*gb/i);
  return m ? `${m[1]} GB` : null;
}

// Baglanti sutununda gercekten "5G" yaziyor mu (kelime olarak) kontrol eder;
// "4,5 G" gibi farkli bir ifadeyi 5G ile karistirmaz.
function is5GConnectivity(connText) {
  const text = String(connText || '');
  // Once "4.5G" / "4,5 G" gibi ifadeleri metinden cikar - bunlar gercek 5G
  // degildir, "5G" ile karistirilmamali.
  const cleaned = text.replace(/4\s*[.,]\s*5\s*g/gi, '');
  // Kalan metinde, hemen onunde baska bir rakam/nokta olmayan bagimsiz "5G" var mi?
  return /(?:^|[^0-9.,])5\s*g\b/i.test(cleaned);
}

function getAvailableRAMs() {
  const set = new Set();
  products.forEach(p => {
    if (p.group !== 'PHONE') return;
    const ram = extractRAM(p.s);
    if (ram) set.add(ram);
  });
  return Array.from(set).sort((a, b) => parseInt(a) - parseInt(b));
}

function renderRamFilterOptions() {
  const wrap = document.getElementById('ramFilterGroup');
  if (!wrap) return;
  const rams = getAvailableRAMs();
  if (!rams.length) { wrap.innerHTML = '<span style="color:var(--muted);font-size:12px;">Katalogda RAM verisi bulunamadı.</span>'; return; }
  wrap.innerHTML = '<button data-ram="ALL" class="active">Tümü</button>' +
    rams.map(r => `<button data-ram="${escapeHtml(r)}">${escapeHtml(r)}</button>`).join('');
  wrap.querySelectorAll('button').forEach(b => {
    b.addEventListener('click', () => {
      ramFilter = b.dataset.ram;
      wrap.querySelectorAll('button').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      render();
    });
  });
}

const grid = document.querySelector("#grid");
const count = document.querySelector("#count");
const fmt = n => n.toLocaleString("tr-TR");

// ================================================================
// ÖZELLİK GÖSTERİMİ (2026-11) — Sheet'teki değer DEĞİŞMEZ; yalnız ekrana
// basılırken yazım toparlanır (filtreler, favori anahtarı, ürün bağlantısı
// ve WhatsApp mesajı ham değeri kullanmaya devam eder). Yeni bilgi
// üretilmez: yalnız eksik birim ("6,9" -> "6,9 inç"), yazım birliği
// ("7700MAH" -> "7700 mAh", "4,5 G" -> "4.5G", "1024 GB" -> "1 TB"), açık
// yazım hatası ("13 MB" kamera -> "13 MP") ve boş işareti ("-" -> boş).
// ================================================================
function displaySpec(kind, value) {
  const v = String(value == null ? '' : value).trim();
  if (!v || /^[-–—.]+$/.test(v)) return '';
  if (kind === 'screen') return /^\d{1,2}(?:[.,]\d{1,2})?$/.test(v) ? v + ' inç' : v;
  if (kind === 'battery') { const m = v.match(/^(\d{3,6})\s*mah$/i); return m ? m[1] + ' mAh' : v; }
  if (kind === 'camera') { const m = v.match(/^(\d{1,3})\s*(?:mp|mb)$/i); return m ? m[1] + ' MP' : v; }
  if (kind === 'connectivity') { const m = v.match(/^(\d)(?:[.,](\d))?\s*g$/i); return m ? m[1] + (m[2] ? '.' + m[2] : '') + 'G' : v; }
  if (kind === 'spec') return v.replace(/\b1024\s*GB\b/gi, '1 TB').replace(/\b2048\s*GB\b/gi, '2 TB');
  return v;
}

// ================================================================
// TAKSİT (2026-11) — kredi kartına 3 taksit bilgisi.
// İşletme kuralı: taksitli toplam = nakit/havale fiyatının %13 fazlası (TAKSIT_RATE).
// Aylık tutar 50 TL'ye yuvarlanır ve "yaklaşık" olarak gösterilir; kesin
// tutar WhatsApp'ta teyit edilir (metinde yazıyor). Oran, taksit sayısı ve
// geçerli kartlar YALNIZ buradan değişir. Fiyatı olmayan / satılmış /
// tükenmiş üründe hiçbir şey gösterilmez (uydurma tutar yok).
// 2026-11-12: Laptop Sheet'inde "Taksitli Fiyat (TL)" (AL sütunu) doluysa
// taksitli toplam OLDUĞU GİBİ o rakamdır (afişlerle aynı); aylık tutar
// toplam/3'ün TL'ye yuvarlanmışıdır. Boşsa yukarıdaki %13 kuralı (TAKSIT_RATE) geçerlidir.
// ================================================================
const TAKSIT_COUNT = 3;
const TAKSIT_RATE = 0.13; // %13 (Kasim 2026'da artirildi); laptopta afis fiyati taksitPrice esas
const TAKSIT_CARDS = 'Yapı Kredi World, VakıfBank World, QNB ve Enpara kredi kartları';
const TAKSIT_MAX = 8; // Aralik 2026: 8 aya kadar taksit; tutarlari musteri /taksit hesaplayicisinda bulur
function taksitInfo(price, fixedTotal) {
  if (typeof price !== 'number' || !isFinite(price) || price <= 0) return null;
  if (typeof fixedTotal === 'number' && isFinite(fixedTotal) && fixedTotal >= price) {
    return { monthly: Math.round(fixedTotal / TAKSIT_COUNT), total: fixedTotal, fixed: true };
  }
  const monthly = Math.round(price * (1 + TAKSIT_RATE) / TAKSIT_COUNT / 50) * 50;
  if (!(monthly > 0)) return null;
  return { monthly, total: monthly * TAKSIT_COUNT };
}
// Kart altı tek satır (HTML). Yalnız sayı + sabit metin içerir.
function taksitCardLine(price, available, fixedTotal) {
  const t = available ? taksitInfo(price, fixedTotal) : null;
  return t ? `<span class="taksit-line">Kredi kartına ${TAKSIT_MAX} aya kadar taksit</span>` : '';
}
// Ürün penceresindeki taksit kutusu (DOM/textContent ile yazılır).
function renderTaksitBox(id, price, available, fixedTotal) {
  const box = document.getElementById(id);
  if (!box) return;
  // Aralik 2026 (sahip karari): pencerede taksit rakami gosterilmez; yalnizca
  // hesaplayiciya giden dugme. Musteri tutari /taksit sayfasinda kendisi bulur.
  const ok = available && typeof price === 'number' && isFinite(price) && price > 0;
  box.textContent = '';
  box.hidden = !ok;
  if (!ok) return;
  const link = document.createElement('a');
  link.className = 'taksit-link';
  link.href = '/taksit/?fiyat=' + Math.round(price);
  link.textContent = 'Kredi kartı taksit hesapla →';
  box.appendChild(link);
}

// PERFORMANS: arama/filtre/görsel eşleştirme aynı metinleri defalarca
// normalize ediyor; metin girdiler küçük bir önbellekten döner (sonuç aynı).
function normalizeTR(v) {
  if (typeof v !== 'string') return normalizeTRRaw(v);
  let out = normalizeTRCache.get(v);
  if (out === undefined) {
    if (normalizeTRCache.size >= 20000) normalizeTRCache.clear();
    out = normalizeTRRaw(v);
    normalizeTRCache.set(v, out);
  }
  return out;
}
function normalizeTRRaw(v) {
  return (v||"").toLocaleLowerCase("tr-TR")
    .replace(/ı/g,"i").replace(/İ/g,"i").replace(/ş/g,"s").replace(/Ş/g,"s")
    .replace(/ğ/g,"g").replace(/Ğ/g,"g").replace(/ü/g,"u").replace(/Ü/g,"u")
    .replace(/ö/g,"o").replace(/Ö/g,"o").replace(/ç/g,"c").replace(/Ç/g,"c")
    .replace(/[^a-z0-9]+/g," ").trim();
}
const normalizeTRCache = new Map();

// İşletme sahibinin seçim sütunları (telefon "Ana Sayfa", laptop "Vitrin"):
// yalnız açık "Evet" seçim sayılır. scripts/lib/catalog-schema.js isYes ile aynı.
const YES_VALUES = new Set(['evet', 'yes', 'true', '1']);
function isYes(v) {
  return YES_VALUES.has(normalizeTR(v == null ? '' : String(v)));
}

// Urun paylasim linki icin okunabilir "slug" uretir (orn. "xiaomi-poco-x8-pro-256-8").
// Marka+model tabanina, varsa RAM/hafiza varyant bilgisindeki sayilar eklenir,
// boylece ayni modelin farkli varyantlari BIRBIRINDEN FARKLI link uretir.
function productBaseSlug(p) {
  return normalizeTR(`${p.b} ${p.m}`).trim().replace(/\s+/g, '-');
}

function productVariantSuffix(p) {
  const nums = String(p.s || '').match(/\d+/g);
  return nums && nums.length ? nums.join('-') : '';
}

function productSlug(p) {
  const base = productBaseSlug(p);
  const suffix = productVariantSuffix(p);
  return suffix ? `${base}-${suffix}` : base;
}

// ESKI (varyantsiz) linkler bozulmasin diye: once yeni (tam) formatla arar,
// bulamazsa marka+model tabanina gore ilk eslesen urune duser.
function findProductBySlug(slug) {
  if (!slug) return -1;
  const exactIdx = products.findIndex(p => productSlug(p) === slug);
  if (exactIdx > -1) return exactIdx;
  return products.findIndex(p => productBaseSlug(p) === slug);
}

// Telefon ve laptop arama kutularinin ALGORITMASI (sorguyu normalize edip
// token'lara bolme, her token icin hedef metinde substring arama, eslesen
// token sayisini skor olarak dondurme) birebir ayniydi; yalnizca hangi
// alanlarin arama hedefine dahil edildigi (sema) farkliydi. Bu yuzden
// SADECE ortak skor hesaplama mantigi tek fonksiyona cikarildi; her taraf
// kendi hedef metnini (kendi sema/alanlariyla) eskisi gibi kendisi kurar -
// davranista hicbir fark yaratmaz (bkz. denetim raporu, once/sonra testiyle
// dogrulandi).
function computeSearchScore(query, targetText) {
  if (!query) return 0;
  const qn = normalizeTR(query);
  const target = normalizeTR(targetText);
  let score = 0;
  qn.split(/\s+/).filter(Boolean).forEach(t => {
    if (target.includes(t)) score += 1;
  });
  return score;
}

function searchScore(p, query) {
  return computeSearchScore(query, p.b + " " + p.m + " " + p.s);
}

// Google arama sonuclarinda urunlerin zengin gorunum (fiyat/stok) alabilmesi
// icin, Google Sheet'ten o an gelen GERCEK urun verisinden (uydurma hicbir
// sey eklenmeden) schema.org Product/ItemList yapisal verisi uretir.
function updateProductSchema() {
  const el = document.getElementById('ld-products');
  if (!el) return;
  const items = products.filter(p => !isNonProductRow(p) && p.p !== null);
  const listItems = items.slice(0, 80).map((p, i) => {
    const availability = p.stock === 'IN' ? 'https://schema.org/InStock'
      : p.stock === 'OUT' ? 'https://schema.org/OutOfStock'
      : 'https://schema.org/LimitedAvailability';
    // Sitede gosterilen gorselle ayni gercek gorseli kullan (sayfadaki
    // eslestirme mantigiyla birebir tutarli olsun diye).
    // Google için tam adres: fotoğraf kendi alan adımızdan (mixgsm.tr/photos/...).
    const shownImage = displayImageCandidates(p)[0] || '';
    const productImage = shownImage.startsWith('/') ? 'https://mixgsm.tr' + shownImage : shownImage;
    return {
      "@type": "ListItem",
      "position": i + 1,
      "item": {
        "@type": "Product",
        "name": `${p.b} ${p.m}`.trim(),
        "image": productImage,
        "brand": { "@type": "Brand", "name": p.b },
        "url": `https://mixgsm.tr/#urun/${productSlug(p)}`,
        "offers": {
          "@type": "Offer",
          "priceCurrency": "TRY",
          "price": p.p,
          "availability": availability,
          "url": `https://mixgsm.tr/#urun/${productSlug(p)}`
        }
      }
    };
  });
  const schema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "itemListElement": listItems
  };
  el.textContent = JSON.stringify(schema);
}

// Hero gorseli icin GERCEK, stokta olan bir telefon secer (en yuksek fiyatli
// stoktaki telefon = genelde amiral gemisi modeli - uydurma/rastgele internet
// gorseli KULLANILMAZ, sadece katalogdaki gercek urun gorseli). Stokta uygun
// urun yoksa gorsel alani sessizce gizlenir, hicbir urun "satista" gibi
// gosterilmez.
// waitForPhotoDiscovery: hero ürününün görseli sabit listede yoksa ve arka
// planda GitHub fotoğraf araması yapılacaksa, hero (LCP) önce "görsel yok"
// resmiyle açılıp sonra değişmesin; mevcut "yükleniyor" hali korunur. Arama
// bitince (başarılı/başarısız) discoverExtraPhotosInBackground hero'yu yeniden çizer.
// Açılış ürünleri: Sheet'te "Ana Sayfa = Evet" olanlar (Sheet sırasıyla,
// telefon ya da kişisel bakım; aynı model bir kez). Seçim yoksa ya da seçilenlerin
// hiçbiri stokta/fiyatlı değilse eski otomatik kural: stoktaki en pahalı telefon.
function heroProducts() {
  const available = products.filter(p => !isNonProductRow(p) && p.stock === 'IN' && p.p !== null);
  const seen = new Set();
  const chosen = available.filter(p => {
    if (!p.home) return false;
    const key = normalizeTR(`${p.b} ${p.m}`);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (chosen.length) return chosen;
  return available.filter(p => p.group === 'PHONE').sort((a, b) => b.p - a.p).slice(0, 1);
}

// "IPHONE" + "IPHONE 18 PRO" -> "IPHONE 18 PRO" (marka tekrarlanmasın).
function productLabel(p) {
  const label = normalizeTR(p.m).startsWith(normalizeTR(p.b)) ? p.m : `${p.b} ${p.m}`;
  return label.trim();
}

// --- DÖNEN AÇILIŞ -------------------------------------------------------
// Birden çok seçim varsa HERO_ROTATE_MS'de bir yumuşak geçişle sıradakine
// geçer. Hareket azaltma tercihinde, sekme gizliyken, açılış ekranda değilken
// ya da kullanıcı üzerindeyken (dokunma/fare/odak) durur. Görsel önceden
// yüklenir; yüklenemeyen ürün atlanır.
const HERO_ROTATE_MS = 4000;
const HERO_NO_PHOTO = /gorsel-yok\.jpg(?:[?#]|$)/i;
const hero = { list: [], i: 0, timer: null, visible: true, paused: false, userPaused: false, bound: false, interacted: false };
// DENETİM 2026-10-03 — LCP: dönüş, ziyaretçinin İLK etkileşiminden (dokunma,
// tıklama, tuş, kaydırma) sonra başlar. Ölçümde açılış görseli ~0,9 sn'de
// boyanıyor, fakat 4 sn sonra dönüşle gelen ikinci görsel (alanı biraz daha
// büyük) "en büyük boyama" sayılıp LCP'yi ~5,7 sn'ye taşıyordu. Tarayıcı
// LCP'yi ilk etkileşimde kesinleştirdiği için bu sıra LCP'yi etkilemez; dönüş
// özelliği ve durdur/başlat düğmesi aynen duruyor. Eski davranış için false.
const HERO_ROTATE_AFTER_INTERACTION = true;

function heroReduceMotion() {
  return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}
// Veri tasarrufu açıkken dönüş ek görsel indirmesin.
function heroSaveData() {
  return !!(navigator.connection && navigator.connection.saveData);
}

// DENETİM 2026-10-03: görünür durdur/başlat düğmesi (WCAG 2.2.2). Dönüş
// yoksa (tek ürün, hareket azaltma, veri tasarrufu) düğme gizli.
function updateHeroRotateBtn() {
  const btn = document.getElementById('heroRotateBtn');
  if (!btn) return;
  // Düğme yalnız dönüş gerçekten çalışırken (ya da kullanıcı durdurmuşken) görünür.
  const canRotate = hero.list.length > 1 && !heroReduceMotion() && !heroSaveData() && (!!hero.timer || hero.userPaused);
  btn.hidden = !canRotate;
  btn.setAttribute('aria-pressed', String(hero.userPaused));
  btn.setAttribute('aria-label', hero.userPaused ? 'Ürün geçişini başlat' : 'Ürün geçişini durdur');
}

function showHeroItem(i, animate) {
  const img = document.getElementById('heroProductImg');
  const stage = document.getElementById('heroStage');
  const pickBtn = document.getElementById('heroPick');
  const p = hero.list[i];
  if (!img || !p) return;
  const src = displayImageCandidates(p)[0];
  const apply = () => {
    hero.i = i;
    img.src = src;
    img.alt = productLabel(p);
    img.style.display = 'block';
    if (pickBtn) {
      pickBtn.dataset.i = String(products.indexOf(p));
      // Dar sahnede marka adı etiketi kesiyordu; etikette yalnız model adı.
      const pickName = String(p.m || '').trim();
      const pickPrice = p.p === null ? '' : `${fmt(p.p)} TL`;
      // WCAG 2.5.3: aria-label yok; erişilebilir ad görünen içerikten
      // (ad + fiyat + gizli ", ürünü incele") türetilir.
      document.getElementById('heroPickName').textContent = pickName;
      document.getElementById('heroPickPrice').textContent = pickPrice;
      pickBtn.hidden = false;
    }
    if (stage) { stage.classList.add('has-pick'); stage.classList.remove('is-fading'); }
    img.classList.remove('is-fading');
  };
  if (!animate) return apply();
  const pre = new Image();
  pre.onload = () => {
    img.classList.add('is-fading');
    if (stage) stage.classList.add('is-fading');
    setTimeout(apply, 300);
  };
  pre.onerror = () => {                                   // yüklenemeyen ürün dönüşten çıkar
    hero.list = hero.list.filter(x => x !== p);
    if (hero.list.length < 2) stopHeroRotation();
  };
  pre.src = src;
}

function stopHeroRotation() {
  if (hero.timer) { clearInterval(hero.timer); hero.timer = null; }
}

function startHeroRotation() {
  stopHeroRotation();
  updateHeroRotateBtn();
  if (hero.list.length < 2 || heroReduceMotion() || heroSaveData()) return;
  if (HERO_ROTATE_AFTER_INTERACTION && !hero.interacted) {
    if (!hero.waiting) {
      hero.waiting = true;
      const go = () => {
        if (hero.interacted) return;
        hero.interacted = true;
        ['pointerdown', 'keydown', 'wheel', 'scroll'].forEach(t => window.removeEventListener(t, go, true));
        startHeroRotation();
      };
      ['pointerdown', 'keydown', 'wheel', 'scroll'].forEach(t => window.addEventListener(t, go, { capture: true, passive: true }));
    }
    return;
  }
  hero.timer = setInterval(() => {
    if (document.hidden || !hero.visible || hero.paused || hero.userPaused || hero.list.length < 2) return;
    showHeroItem((hero.i + 1) % hero.list.length, true);
  }, HERO_ROTATE_MS);
  updateHeroRotateBtn();
}

function bindHeroPauseOnce() {
  const stage = document.getElementById('heroStage');
  if (hero.bound || !stage) return;
  hero.bound = true;
  const pause = v => () => { hero.paused = v; };
  stage.addEventListener('pointerenter', pause(true));
  stage.addEventListener('pointerleave', pause(false));
  stage.addEventListener('focusin', pause(true));
  stage.addEventListener('focusout', pause(false));
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => { hero.visible = entries[0].isIntersecting; }).observe(stage);
  }
  const btn = document.getElementById('heroRotateBtn');
  if (btn) btn.addEventListener('click', () => {
    hero.userPaused = !hero.userPaused;
    updateHeroRotateBtn();
  });
  // "Hareketi azalt" sayfa açıkken değişirse dönüş anında durur/başlar.
  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotion = () => startHeroRotation();
    if (mq.addEventListener) mq.addEventListener('change', onMotion);
    else if (mq.addListener) mq.addListener(onMotion);
  }
}

function renderHeroProduct(waitForPhotoDiscovery) {
  const img = document.getElementById('heroProductImg');
  const empty = document.getElementById('heroVisualEmpty');
  if (!img || !empty) return;
  const list = heroProducts();
  if (!list.length) {
    stopHeroRotation();
    img.style.display = 'none'; empty.style.display = 'block'; empty.textContent = 'Güncel katalog için ürünleri inceleyin.';
    return;
  }
  if (waitForPhotoDiscovery && HERO_NO_PHOTO.test(displayImageCandidates(list[0])[0])) return;
  // PERFORMANS (LCP): önce yalnız İLK görselli seçim hesaplanıp gösterilir
  // (find ilk eşleşmede durur); dönüş listesinin tamamı boşta hesaplanır.
  const hasPhoto = p => !HERO_NO_PHOTO.test(displayImageCandidates(p)[0]);
  const current = hero.list[hero.i];
  const target = current && list.includes(current) && hasPhoto(current) ? current : (list.find(hasPhoto) || list[0]);
  hero.list = [target];
  showHeroItem(0, false);                                  // aynı ürün: sıra baştan başlamaz
  empty.style.display = 'none';
  bindHeroPauseOnce();
  updateHeroRotateBtn();
  // Dönüş: ilk görsel YÜKLENDİKTEN sonra ve tarayıcı boştayken kurulur.
  const shown = hero.list[hero.i];
  const finish = () => scheduleIdle(() => {
    const withPhoto = list.filter(hasPhoto);
    hero.list = withPhoto.length ? withPhoto : [shown];
    hero.i = Math.max(0, hero.list.indexOf(shown));
    startHeroRotation();
  });
  if (img.complete && img.naturalWidth) finish();
  else { img.addEventListener('load', finish, { once: true }); img.addEventListener('error', finish, { once: true }); }
}

function isNonProductRow(p) {
  const brand = normalizeTR(p.b || '');
  const model = normalizeTR(p.m || '');
  const text = `${brand} ${model}`.trim();

  // Marka/model başlıkları ve boş satırlar ürün değildir.
  if(!brand || !model) return true;

  const titleTerms = [
    'marka model','urun tanimi','modelleri','modeller',
    'guncelleme','whatsapp','fiyat listesi','iletisim',
    'urunleri','urunler','liste'
  ];
  if(titleTerms.some(term => text.includes(term))) return true;

  // "APPLE IPHONE", "IPHONE", "SAMSUNG" gibi yalnızca marka başlıkları.
  const brandOnly = new Set([
    'apple','apple iphone','iphone',
    'samsung','xiaomi','redmi','poco',
    'infinix','tecno','oneplus','google','pixel',
    'dyson','braun','philips'
  ]);
  if(brandOnly.has(model)) return true;

  // Marka ve model aynıysa ürün değildir.
  if(model === brand || model.replace(/\s+/g,'') === brand.replace(/\s+/g,'')) return true;

  return false;
}


function normalizeGithubImageUrl(value) {
  const raw = String(value || '').trim();
  if(!raw) return '';

  // GÜVENLİK: Yalnızca MİX GSM GitHub deposundaki /photos/ görselleri kabul
  // edilir. Onemli: sadece BASLANGICI degil, TUM string'i (sonuna kadar $)
  // ve sadece guvenli dosya adi karakterlerini (harf/rakam/nokta/tire/alt
  // cizgi/% kodlama) kabul ediyoruz. Eskiden sadece "basliyor mu" kontrol
  // ediliyordu; bu, Sheets'teki gorsel hucresine izinli linkin ARDINDAN
  // fazladan karakter (orn. " onerror=...) eklenerek HTML'e enjekte
  // edilebilecegi gercek bir XSS acigiydi. Simdi tam ve guvenli eslesme
  // sart, aksi halde link reddedilir (gorsel "bulunamadi" yedegine duser).
  const directMatch = raw.match(/^https:\/\/raw\.githubusercontent\.com\/mixgsm\/mixgsm\/main\/photos\/[A-Za-z0-9._%-]+$/i);
  if (directMatch) {
    return raw;
  }

  // GitHub blob linkini raw linke çevir (aynı güvenli karakter seti şartıyla).
  const blob = raw.match(/^https:\/\/github\.com\/mixgsm\/mixgsm\/blob\/main\/photos\/([A-Za-z0-9._%-]+)$/i);
  if(blob) {
    return `https://raw.githubusercontent.com/mixgsm/mixgsm/main/photos/${blob[1]}`;
  }

  return '';
}

// PERFORMANS: görsel eşleştirme her ürün × her dosya için aynı adları
// tekrar tekrar temizliyordu (yavaş telefonlarda ~2 sn ana iş parçacığı).
// Saf (girdisi aynıysa çıktısı aynı) fonksiyonlar küçük bir önbellekle
// sarılır; eşleştirme kuralları ve sonuçları DEĞİŞMEZ.
const IMAGE_MEMO_LIMIT = 20000;
function memoizeString(fn) {
  const cache = new Map();
  return function (value) {
    const key = String(value ?? '');
    let out = cache.get(key);
    if (out === undefined) {
      if (cache.size >= IMAGE_MEMO_LIMIT) cache.clear();
      out = fn(value);
      cache.set(key, out);
    }
    return out;
  };
}

const cleanImageName = memoizeString(function cleanImageNameRaw(value) {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/İ/g,'I').replace(/Ş/g,'S').replace(/Ğ/g,'G')
    .replace(/Ü/g,'U').replace(/Ö/g,'O').replace(/Ç/g,'C')
    .replace(/[^A-Z0-9]+/g,'-')
    .replace(/^-+|-+$/g,'');
});

const GITHUB_PHOTO_FILES = [
  '.gitkeep',
  'APPLE-IPHONE-16-PRO-MAX.jpg','APPLE-IPHONE-16-PRO.jpg','APPLE-IPHONE-16.jpg','APPLE-IPHONE-17-PRO-MAX.jpg','APPLE-IPHONE-17-PRO.jpg','APPLE-IPHONE-17.jpg','IPHONE-18-PRO.jpg','IPHONE-18-PRO-MAX.jpg',
  'BRAUN-SILK-EXPERT-PRO-5.jpg','BRAUN-SKIN-I-EXPERT.jpg',
  'DYSON-AIRWRAP-LONG.jpg','Dyson-airstart.jpg','Dyson-coanda.jpg','Dyson-gen5-detect-submarine.jpg','Dyson-v16-piston-animal.jpg',
  'GOOGLE-PIXEL-10-PRO-XL.jpg',
  'INFINIX-GT-50-PRO.jpg','INFINIX-HOT-60-PRO-2.png','INFINIX-HOT-60-PRO-PLUS.webp','INFINIX-HOT-60-PRO.webp','INFINIX-HOT-60I-5G.jpg','INFINIX-NOTE-50-2.jpg','INFINIX-NOTE-50-PRO-PLUS-2.jpg','INFINIX-NOTE-50-PRO-PLUS.webp','INFINIX-NOTE-50-PRO.webp','INFINIX-NOTE-50.webp','INFINIX-NOTE-60-PRO.webp','INFINIX-SMART-10-PLUS.png','INFINIX-SMART-10.webp','INFINIX-SMART-20.jpg',
  'MI-15.webp','MI-15T-PRO.jpg','MI-15T.jpg','MI-17-PRO-MAX.webp','MI-17-PRO.jpg','MI-17-PRO.webp','MI-17-ULTRA.jpg','MI-17-ULTRA.webp','MI-17.jpg','MI-17.webp','MI-17T-PRO.jpg','MI-17T.jpg',
  'ONEPLUS-11.jpg','ONEPLUS-12.webp','ONEPLUS-15.jpg','ONEPLUS-15.webp','PHILIPS-LUMEA-LAZER.jpg',
  'POCO-C85-2.jpg','POCO-C85-3.jpg','POCO-C85.jpg','POCO-F8-PRO.jpg','POCO-F8-ULTRA.jpg','POCO-F9-PRO.jpg','POCO-F9-ULTRA.jpg','POCO-X8-PRO-MAX.jpg','POCO-X8-PRO.jpg',
  'REDMAGIC-11-PRO-PLUS.webp','REDMAGIC-11-PRO.jpg','REDMAGIC-11-PRO.webp','REDMAGIC-11S-PRO.webp',
  'REDMI-15.jpg','REDMI-15C.jpg','REDMI-A7-PRO.jpg','REDMI-NOTE-14-PRO-PLUS-5G.jpg','REDMI-NOTE-14-PRO.webp','REDMI-NOTE-14.webp','REDMI-NOTE-15-PRO-5G.jpg','REDMI-NOTE-15-PRO-PLUS-5G.jpg','REDMI-NOTE-15-PRO.jpg','REDMI-NOTE-15.jpg','REDMI-NOTE-17-PRO-MAX.jpg',
  'SAMSUNG-S24-ULTRA.jpg','SAMSUNG-S25-ULTRA.jpg','SAMSUNG-S26-ULTRA.jpg','SAMSUNG-Z-FOLD-6.webp','SAMSUNG-Z-FOLD-7.jpg',
  'TECNO-CAMON-40-PREMIER.webp','TECNO-CAMON-40-PRO-5G.webp','TECNO-CAMON-50-PRO-5G.webp','TECNO-CAMON-NOTE-50-ULTRA.jpg','TECNO-POVA-CURVE-2-5G.jpg','TECNO-POVA-SLIM-5G.jpg','TECNO-SPARK-40-C.jpg','TECNO-SPARK-GO-3.jpg',
  'dyson-coanda-x2.png','dyson-gen5-detect-absolute.jpg','dyson-v15-detect-absolute.jpg','gorsel-yok.jpg',
  'm_infinix-smart-20-5.jpg',
  'm_samsung-galaxy-s26-ultra-15.jpg','m_samsung-galaxy-z-fold7-20.jpg',
  'poco-x7-pro.webp'
].filter(Boolean);

// KOPYA FOTOGRAFLAR: Depoda baska bir dosyanin BIREBIR kopyasi olan
// fotograflar (ayni resim, farkli dosya adi). Galeride ayni resim iki kez
// gorunmesin diye eslestirmeye hic alinmazlar (depoda dursalar bile).
const DUPLICATE_PHOTO_FILES = new Set([
  'm_apple-iphone-16-pro-max-1tb-5.jpg',
  'm_apple-iphone-16-pro-256gb-3.jpg',
  'm_apple-iphone-16-4.jpg',
  'm_apple-iphone-17-pro-max-2tb-10.jpg',
  'm_apple-iphone-17-pro-1tb-4.jpg',
  'm_apple-iphone-17-2.jpg',
  'Braun-pro-5.jpg',
  'Braun-skin-i.jpg',
  'DYSON-AIRWRAP.jpg',
  'Dyson-airwarp.jpg',
  'm_google-pixel-10-pro-xl-14.jpg',
  'm_infinix-gt-50-pro-6.jpg',
  'm_infinix-hot-60-pro-9.png',
  'm_infinix-hot-60-pro-plus-7.webp',
  'b_infinix-hot-60-pro-10.webp',
  'm_infinix-hot-60i-5g-21.jpg',
  'infinix-note-50-6.webp',
  'm_infinix-note-50-1.jpg',
  'm_infinix-note-50-pro-plus-15.jpg',
  'k_infinix-note-50-pro-plus-1.webp',
  'b_infinix-note-50-pro-1.webp',
  'k_infinix-note-50-4.webp',
  'm_infinix-note-60-pro-2.webp',
  'm_infinix-smart-10-plus-7.png',
  'm_infinix-smart-10-2.webp',
  'xiaomi-17-ultra-2.jpg',
  'xiaomi-17-2.jpg',
  'm_oneplus-11-3.jpg',
  'm_oneplus-12-6.webp',
  'oneplus-15-2.jpg',
  'm_oneplus-15-13.webp',
  'm_nubia-red-magic-11-pro-plus-1.webp',
  'm_nubia-red-magic-11-pro-1tb-16.webp',
  'm_nubia-redmagic-11s-pro-14.webp',
  'REDMI-NOTE-17-PRO-MAX-512.webp',
  'xiaomi-redmi-note-17-pro-max-2.jpg',
  'm_samsung-galaxy-s24-ultra-5.jpg',
  'm_samsung-galaxy-s25-ultra-512gb-2.jpg',
  'm_samsung-galaxy-z-fold6-32.webp',
  'm_tecno-camon-40-premier-4.webp',
  'm_tecno-camon-40-pro-5g-12gb-4.webp',
  'm_tecno-camon-50-pro-5g-3.webp',
  'm_tecno-camon-50-ultra-12-256gb-15.jpg',
  'm_tecno-pova-curve-2-5g-10.jpg',
  'm_tecno-pova-slim-5g-1.jpg',
  'm_tecno-spark-40c-2.jpg',
  'm_tecno-spark-go-3-2.jpg',
  'redmi-17-6.webp'
].map(f => f.toLowerCase()));

// DAMGALI FOTOGRAFLAR (1 Ocak 2027): uzerinde baska sitenin yazisi (GSMArena,
// Weibo) olan dosyalar. Modelin damgasiz fotografi varsa bunlar gosterilmez;
// yoksa urun gorselsiz kalmasin diye gosterilmeye devam eder.
const WATERMARKED_PHOTO_FILES = new Set([
  'INFINIX-SMART-20.jpg','IPHONE-18-PRO-MAX.jpg','IPHONE-18-PRO.jpg','MI-15T-2.jpg',
  'MI-15T-PRO-2.jpg','MI-15T-PRO-3.jpg','MI-15T-PRO.jpg','MI-15T.jpg',
  'MI-17-PRO.jpg','MI-17-ULTRA.jpg','MI-17.jpg','MI-17T-PRO.jpg',
  'MI-17T.jpg','oneplus-15-2.jpg','ONEPLUS-15.jpg','POCO-F9-PRO.jpg',
  'POCO-F9-ULTRA.jpg','POCO-X8-PRO-2.jpg','REDMAGIC-11-PRO.jpg','REDMI-NOTE-14-PRO-5G-2.jpg',
  'REDMI-NOTE-14-PRO-5G-3.jpg','REDMI-NOTE-14-PRO-5G-4.jpg','REDMI-NOTE-14-PRO-PLUS-5G-2.jpg','REDMI-NOTE-14-PRO-PLUS-5G-3.jpg',
  'REDMI-NOTE-14-PRO-PLUS-5G.jpg','REDMI-NOTE-15-PRO-5G.jpg','REDMI-NOTE-15-PRO-PLUS-5G-4.jpg','REDMI-NOTE-15-PRO-PLUS-5G.jpg',
  'REDMI-NOTE-17-PRO-MAX.jpg','SAMSUNG-S26-ULTRA.jpg','SAMSUNG-Z-FOLD-7.jpg','xiaomi-17-1.webp',
  'xiaomi-17-2.jpg','xiaomi-17-3.jpg','xiaomi-17-pro-2.jpg','xiaomi-17-pro-max-2.jpg',
  'xiaomi-17-pro-max-3.jpg','xiaomi-17-ultra-2.jpg','xiaomi-17-ultra-3.jpg','xiaomi-17-ultra-8.webp',
  'xiaomi-17t-1.jpg','xiaomi-17t-2.jpg','xiaomi-17t-pro-2.jpg','xiaomi-redmi-note-17-1.jpg',
  'xiaomi-redmi-note-17-2.jpg','xiaomi-redmi-note-17-pro-2.jpg','xiaomi-redmi-note-17-pro-max-2.jpg','xiaomi-redmi-note-17-pro.jpg',
].map(f => f.toLowerCase()));
let HIDE_WATERMARKED_PHOTOS = true;
const isWatermarkedPhoto = file => WATERMARKED_PHOTO_FILES.has(String(file).toLowerCase());
// Damgasizlar arasinda ana fotograf olmasi istenen dosya; modelin TUM hafiza
// varyantlarinda one gelir (yoksa sira numarasi ve varyant sirasi gecerli).
const CLEAN_LEAD_PHOTOS = {
  'IPHONE|IPHONE-18-PRO': 'iphone-18-pro-1.webp',
  'IPHONE|IPHONE-18-PRO-MAX': 'iphone-18-pro-max-6.webp',
  'XIAOMI|MI-17-PRO-MAX': 'MI-17-PRO-MAX.webp',
  'XIAOMI|MI-17T': 'xiaomi-17t-6.webp',
  'XIAOMI|MI-17T-PRO': 'xiaomi-17t-pro-7.webp'
};

// Sabit listede eslesme bulunamayan YENI urunler icin, sadece ihtiyac aninda
// GitHub'daki fotograf klasorunun canli listesiyle bir kez tamamlanir.
let EXTRA_PHOTO_FILES = [];

function githubPhotoUrl(file) {
  return `https://raw.githubusercontent.com/mixgsm/mixgsm/main/photos/${encodeURIComponent(file)}`;
}

const imageMatchKey = memoizeString(function imageMatchKeyRaw(value) {
  return cleanImageName(value)
    .replace(/^M-/, '')
    .replace(/^B-/, '')
    .replace(/^K-/, '')
    .replace(/^APPLE-IPHONE-/, 'IPHONE-')
    .replace(/^APPLE-(?=\d)/, 'IPHONE-')          // "APPLE-18-PRO-1.jpg" = iPhone 18 Pro
    .replace(/^GOOGLE-PIXEL-/, 'PIXEL-')
    .replace(/^SAMSUNG-GALAXY-/, 'SAMSUNG-')
    .replace(/^NUBIA-RED-/, 'RED-')
    .replace(/^REDMAGIC-/, 'RED-')
    .replace(/^XIAOMI-(?=(REDMI|POCO)-)/, '')      // "xiaomi-redmi-note-17-2.jpg" = Redmi Note 17
    .replace(/^XIAOMI-/, 'MI-');
});

function imageTokens(value) {
  return imageMatchKey(value).split('-').filter(Boolean);
}

// Sabit tablolar her çağrıda yeniden kurulmasın diye fonksiyon dışında.
const IMAGE_IGNORED_TOKENS = new Set([
  'GB','TB','G','RAM','ROM','BLACK','WHITE','BLUE','GREEN','GRAY','GREY',
  'GLOBAL','EU','TR','COMPLETE','EPILASYON','5G','4G','4','5'
]);
const IMAGE_EXACT_ALIASES = {
  'PHILIPS|PHILIPS-LUMEA-LAZER-EPILASYON': ['PHILIPS-LUMEA-LAZER.jpg'],
  'DYSON|DYSON-AIRWRAP-LONG-COMPLETE': ['DYSON-AIRWRAP-LONG.jpg'],
  'XIAOMI|REDMI-A7-PRO': ['REDMI-A7-PRO.jpg'],
  'XIAOMI|REDMI-15C': ['REDMI-15C.jpg'],
  // POCO C85: kendi ürün fotoğrafları (25 Kasım 2026'da eklendi; önceden Redmi 15C görseli kullanılıyordu).
  'XIAOMI|POCO-C85': ['POCO-C85.jpg', 'POCO-C85-2.jpg', 'POCO-C85-3.jpg'],
  'XIAOMI|REDMI-15': ['REDMI-15.jpg'],
  'XIAOMI|REDMI-NOTE-14': ['REDMI-NOTE-14.webp'],
  'XIAOMI|REDMI-NOTE-14-PRO-5G': ['REDMI-NOTE-14-PRO.webp'],
  'XIAOMI|REDMI-NOTE-14-PRO-PLUS-5G': ['REDMI-NOTE-14-PRO-PLUS-5G.jpg'],
  'XIAOMI|REDMI-NOTE-15': ['REDMI-NOTE-15.jpg'],
  'XIAOMI|REDMI-NOTE-15-PRO-4-5G': ['REDMI-NOTE-15-PRO.jpg'],
  'XIAOMI|REDMI-NOTE-15-PRO-5G': ['REDMI-NOTE-15-PRO-5G.jpg'],
  'XIAOMI|REDMI-NOTE-15-PRO-PLUS-5G': ['REDMI-NOTE-15-PRO-PLUS-5G.jpg'],
  'XIAOMI|POCO-X7-PRO': ['poco-x7-pro.webp'],
  'XIAOMI|POCO-X8-PRO': ['POCO-X8-PRO.jpg'],
  'XIAOMI|POCO-X8-PRO-MAX': ['POCO-X8-PRO-MAX.jpg'],
  'XIAOMI|POCO-F8-PRO': ['POCO-F8-PRO.jpg'],
  'XIAOMI|POCO-F8-ULTRA': ['POCO-F8-ULTRA.jpg'],
  'XIAOMI|POCO-F9-PRO': ['POCO-F9-PRO.jpg'],
  'XIAOMI|POCO-F9-ULTRA': ['POCO-F9-ULTRA.jpg'],
  'XIAOMI|REDMI-NOTE-17-PRO-MAX-5G': ['REDMI-NOTE-17-PRO-MAX.jpg'],
  'XIAOMI|MI-15T': ['MI-15T.jpg'],
  'XIAOMI|MI-15T-PRO': ['MI-15T-PRO.jpg'],
  'XIAOMI|MI-17T': ['MI-17T.jpg'],
  'XIAOMI|MI-17T-PRO': ['MI-17T-PRO.jpg'],
  'XIAOMI|MI-15': ['MI-15.webp'],
  'XIAOMI|MI-17': ['MI-17.jpg'],
  'XIAOMI|MI-17-PRO': ['MI-17-PRO.jpg'],
  'XIAOMI|MI-17-PRO-MAX': ['MI-17-PRO-MAX.webp'],
  'XIAOMI|MI-17-ULTRA': ['MI-17-ULTRA.jpg'],
  'XIAOMI|MI-17-ULTRA-GLOBAL': ['MI-17-ULTRA.jpg'],
  'XIAOMI|MI-17-ULTRA-LEICA-EDITION': ['MI-17-ULTRA.jpg'],
  'INFINIX|SMART-10': ['INFINIX-SMART-10.webp'],
  'INFINIX|SMART-10-PLUS': ['INFINIX-SMART-10-PLUS.png'],
  'INFINIX|NOTE-50-PRO': ['INFINIX-NOTE-50-PRO.webp'],
  'INFINIX|NOTE-50-PRO-PLUS': ['INFINIX-NOTE-50-PRO-PLUS.webp'],
  'RED-MAGIC|REDMAGIC-11-PRO': ['REDMAGIC-11-PRO.jpg'],
  'ONEPLUS|ONEPLUS-15': ['ONEPLUS-15.jpg'],
  'RED-MAGIC|REDMAGIC-11S-PRO': ['REDMAGIC-11S-PRO.webp'],
  'IPHONE|IPHONE-16': ['APPLE-IPHONE-16.jpg'],
  'IPHONE|IPHONE-16-PRO': ['APPLE-IPHONE-16-PRO.jpg'],
  'IPHONE|IPHONE-16-PRO-MAX': ['APPLE-IPHONE-16-PRO-MAX.jpg'],
  'IPHONE|IPHONE-17': ['APPLE-IPHONE-17.jpg'],
  'IPHONE|IPHONE-17-PRO': ['APPLE-IPHONE-17-PRO.jpg'],
  'IPHONE|IPHONE-17-PRO-MAX': ['APPLE-IPHONE-17-PRO-MAX.jpg'],
  'IPHONE|IPHONE-18-PRO': ['IPHONE-18-PRO.jpg'],
  'IPHONE|IPHONE-18-PRO-MAX': ['IPHONE-18-PRO-MAX.jpg']
};

// Puan yalnız marka + model + dosya adına bağlı: ürün başına bir iç tablo.
const imageFileScoreCache = new Map();
function imageFileScore(p, file) {
  const productKey = `${p.b ?? ''}\u0000${p.m ?? ''}`;
  let byFile = imageFileScoreCache.get(productKey);
  if (!byFile) {
    if (imageFileScoreCache.size >= 2000) imageFileScoreCache.clear();
    byFile = new Map();
    imageFileScoreCache.set(productKey, byFile);
  }
  let score = byFile.get(file);
  if (score === undefined) {
    score = imageFileScoreRaw(p, file);
    byFile.set(file, score);
  }
  return score;
}

// Urune bagli sabit parcalar (marka/model temizligi, model kelimeleri, takma ad
// dosyalari). Yalniz marka + model metnine baglidir.
const imageProductPartsCache = new Map();
function imageProductPartsOf(p) {
  const key = `${p.b ?? ''}\u0000${p.m ?? ''}`;
  let parts = imageProductPartsCache.get(key);
  if (!parts) {
    if (imageProductPartsCache.size >= 2000) imageProductPartsCache.clear();
    const brand = cleanImageName(p.b);
    const model = cleanImageName(p.m);
    let modelTokens = imageTokens(model).filter(t => !IMAGE_IGNORED_TOKENS.has(t));
    if (brand === 'XIAOMI') modelTokens = modelTokens.filter(t => t !== 'XIAOMI');
    const aliasFiles = IMAGE_EXACT_ALIASES[`${brand}|${model}`];
    parts = { brand, modelTokens, aliasLower: aliasFiles ? new Set(aliasFiles.map(f => f.toLowerCase())) : null };
    imageProductPartsCache.set(key, parts);
  }
  return parts;
}
// Dosyaya bagli sabit parcalar. Yalniz dosya adina baglidir.
const imageFilePartsOf = memoizeString(function imageFilePartsRaw(file) {
  const name = String(file ?? '');
  const fileKey = cleanImageName(name.replace(/\.[^.]+$/, ''));
  return {
    fileKey,
    lower: name.toLowerCase(),
    matchKey: imageMatchKey(fileKey),
    fileTokens: imageTokens(fileKey).filter(t => !IMAGE_IGNORED_TOKENS.has(t)),
  };
});

function imageFileScoreRaw(p, file) {
  if (!file || file === '.gitkeep' || file === 'gorsel-yok.jpg') return -999;

  // PERFORMANS: urune ve dosyaya bagli sabit parcalar bir kez hesaplanir
  // (imageProductPartsOf / imageFilePartsOf); puanlama mantigi AYNEN asagida.
  const pp = imageProductPartsOf(p);
  const fp = imageFilePartsOf(file);
  const brand = pp.brand;
  const fileKey = fp.fileKey;

  // NOT: Anahtarlar cleanImageName(marka)+'|'+cleanImageName(model) formatiyla
  // BIREBIR eslesecek sekilde (tire ile, bosluksuz) yazilmalidir - aksi halde
  // bu liste sessizce devre disi kalir ve asagidaki genel puanlama mantigina
  // duser (bu, daha once Pro/Pro Max/Plus modellerinin birbirine karismasina
  // sebep olan gercek bir hataydi).

  if (pp.aliasLower && pp.aliasLower.has(fp.lower)) return 1000;

  if (brand === 'APPLE' && !fileKey.includes('IPHONE')) return -999;
  if (brand === 'SAMSUNG' && !fileKey.includes('SAMSUNG')) return -999;
  if (brand === 'ONEPLUS' && !fileKey.includes('ONEPLUS')) return -999;
  if (brand === 'INFINIX' && !fileKey.includes('INFINIX')) return -999;
  if (brand === 'TECNO' && !fileKey.includes('TECNO')) return -999;
  if (brand === 'DYSON' && !fileKey.includes('DYSON')) return -999;
  if (brand === 'BRAUN' && !fileKey.includes('BRAUN')) return -999;
  if (brand === 'PHILIPS' && !fileKey.includes('PHILIPS')) return -999;
  if (brand === 'GOOGLE' && !fileKey.includes('PIXEL')) return -999;
  if (brand === 'REDMI' && !fileKey.includes('REDMI')) return -999;
  if (brand === 'POCO' && !fileKey.includes('POCO')) return -999;
  // "xiaomi-17-2.jpg" gibi yüklemeler de Xiaomi sayılır (anahtar MI-17-2 olur).
  if (brand === 'XIAOMI' && !/^(MI|REDMI|POCO)-/.test(fp.matchKey)) return -999;

  const modelTokens = pp.modelTokens;

  const matched = modelTokens.filter(t => fileKey.includes(t));
  if (!matched.length) return -999;

  // Nesil/model numarasi (S24, IPHONE-16, NOTE-15 gibi salt sayisal token'lar)
  // dosya adinda hic gecmiyorsa, bu farkli bir nesil/model demektir; boyle bir
  // eslesmeye asla izin verme (Pro/Pro Max/Ultra karismasiyla ayni kategori hata
  // - ornegin stokta olmayan "iPhone 15 Pro Max" icin yanlislikla "iPhone 16 Pro
  // Max" gorseli secilmesin diye).
  const missingTokens = modelTokens.filter(t => !matched.includes(t));
  if (missingTokens.some(t => /^\d+$/.test(t))) return -999;

  // Dosya adinda modelde olmayan fazladan kelime varsa (PRO/PLUS/MAX/ULTRA gibi
  // ayirici ekler dahil), bu dosya farkli/daha ust bir varyant olabilir demektir.
  // Boyle dosyalari cezalandirarak, tam eslesen dosyanin her zaman kazanmasini saglar.
  const fileTokens = fp.fileTokens;
  const extraTokens = fileTokens.filter(t => !modelTokens.includes(t));

  let score = matched.length * 20;
  if (modelTokens.length && matched.length === modelTokens.length) score += 20;
  else if (modelTokens.length >= 2 && matched.length >= modelTokens.length - 1) score += 10;

  score -= extraTokens.length * 25;

  if (/^(m_|b_|k_)/i.test(file)) score -= 4;
  if (fp.lower.endsWith('.jpg')) score += 1;
  if (fp.lower === `${fileKey}.jpg`.toLowerCase()) score += 3;

  return score;
}
// GUVENILIRLIK: tarayicinin fetch() fonksiyonu varsayilan olarak SURESIZ
// bekleyebilir. Agin yavas/takildigi durumlarda (ozellikle yeni bir
// telefonun ilk hucresel baglantisinda) istek hicbir zaman ne basarili
// olup ne de hataya dusuyordu - bu yuzden kullanici "Katalog yukleniyor..."
// ekraninda sonsuza kadar kalabiliyordu.
//
// ONEMLI DUZELTME: sadece fetch()'in kendisini degil, cevabin GOVDESINI
// (ornegin buyuk/yavas akan bir TSV/JSON govdesi) okuma suresini deayni
// zaman siniri icine alan bir yardimci. Onceki basit "fetch'i sarmala"
// yaklasimi sadece HTTP basliklari gelene kadar korumaliydi; sunucu
// basliklari hemen donup govdeyi yavas/damla damla gonderirse (once
// hic gozlemlemedigimiz ama gercek cihazlarda karsilasilan bir durum)
// istek yine sonsuza kadar takilabiliyordu. Bu fonksiyon, verilen islevi
// (fetch + .text()/.json() gibi govde okumasi dahil) TEK bir AbortController
// ile sarmalar; sure dolarsa hem baglanti hem de devam eden govde okumasi
// iptal edilir ve normal hata/fallback akisina (catch bloklari) duseriz.
// Google Sheets veri kaynagini, kolon yapisini veya urun objesini
// DEGISTIRMIYOR - sadece "sonsuza kadar bekleme" sorununu cozuyor.
function withTimeout(taskFn, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return Promise.resolve()
    .then(() => taskFn(controller.signal))
    .finally(() => clearTimeout(timer));
}

// PERFORMANS: GitHub API (IP başına saatte 60 istek sınırı) her sayfa
// açılışında değil, tarayıcı oturumu başına en fazla bir kez çağrılır.
// Katalog İLK render'ı bu isteği BEKLEMEZ: oturum önbelleği varsa render'dan
// önce senkron okunur; yoksa istek arka planda yapılır ve yeni dosya
// bulunursa katalog bir kez yeniden çizilir.
// v2: liste artık önce CI'ın ürettiği feed/photos.json'dan gelir; v1
// önbelleği (yalnız API) yeni ek fotoğrafları gizleyebileceği için okunmaz.
const EXTRA_PHOTOS_SESSION_KEY = 'mixgsm-extra-photos-v2';
const EXTRA_PHOTOS_TIMEOUT_MS = 6000;
const PHOTO_FILE_NAME = /^[A-Za-z0-9._%-]+\.(jpg|jpeg|png|webp)$/i;
let extraPhotosResolved = false;

// Banner/başlık satırları (isNonProductRow) hiçbir görselle eşleşmez; onları
// saymak, gerek yokken her oturumda GitHub API çağrısı yaptırıyordu.
function hasUnmatchedProducts(productList) {
  return productList.some(p => {
    if (isNonProductRow(p) || normalizeGithubImageUrl(p.img)) return false;
    return !GITHUB_PHOTO_FILES.some(file => imageFileScore(p, file) > 0);
  });
}

function loadCachedExtraPhotoFiles() {
  if (extraPhotosResolved) return;
  try {
    const cached = JSON.parse(sessionStorage.getItem(EXTRA_PHOTOS_SESSION_KEY) || 'null');
    if (Array.isArray(cached) && cached.every(n => typeof n === 'string' && PHOTO_FILE_NAME.test(n))) {
      EXTRA_PHOTO_FILES = cached;
      extraPhotosResolved = true;
    }
  } catch (e) { /* bozuk/erişilemeyen önbellek: ağdan denenecek */ }
}

// Fotoğraf adları: 1) CI'ın ürettiği aynı-kaynak feed/photos.json (limitsiz,
// her yeni yüklemede yenilenir), 2) yalnız gerekirse GitHub API (saatte 60).
async function fetchPhotoNames(allowApi) {
  try {
    const manifest = await withTimeout(async (signal) => {
      const res = await fetch('feed/photos.json', { cache: 'no-cache', signal });
      if (!res.ok) return null;
      return res.json();
    }, EXTRA_PHOTOS_TIMEOUT_MS);
    if (manifest && Array.isArray(manifest.files)) return manifest.files;
  } catch (e) { /* liste yok/erişilemedi: API yedeği */ }
  if (!allowApi) return null;
  const data = await withTimeout(async (signal) => {
    const res = await fetch('https://api.github.com/repos/mixgsm/mixgsm/contents/photos', {
      headers: { 'Accept': 'application/vnd.github+json' }, signal
    });
    if (!res.ok) return null;
    return res.json();
  }, EXTRA_PHOTOS_TIMEOUT_MS);
  return Array.isArray(data) ? data.map(item => item && item.name) : null;
}

// Ad listesini (doğrulayarak) uygular; yeni dosya varsa true döner.
function applyPhotoNames(names) {
  if (!Array.isArray(names)) return false;
  const known = new Set(GITHUB_PHOTO_FILES.map(f => f.toLowerCase()));
  EXTRA_PHOTO_FILES = names
    .filter(name => typeof name === 'string' && PHOTO_FILE_NAME.test(name) && !known.has(name.toLowerCase()));
  extraPhotosResolved = true;
  try { sessionStorage.setItem(EXTRA_PHOTOS_SESSION_KEY, JSON.stringify(EXTRA_PHOTO_FILES)); } catch (e) { /* kota/gizli mod */ }
  return EXTRA_PHOTO_FILES.length > 0;
}

// Yeni (sabit listede olmayan) dosya bulunursa true döner.
async function fetchExtraPhotoFiles(allowApi) {
  const names = await fetchPhotoNames(allowApi);
  if (!names) return false;
  return applyPhotoNames(names);
}

// DENETİM 2026-10-03 — PERFORMANS: feed/photos.json katalogla PARALEL
// istenir ki açılış görseli doğru dosyayla İLK seferde istensin. Önceden liste
// katalog çizildikten SONRA geliyor; açılış önce bir görseli indirip sonra
// başka bir dosyaya geçiyordu (çift indirme + görsel değişimi). Yalnız aynı
// kaynak listesi; GitHub API yedeği eskisi gibi arka planda.
let earlyPhotoNames = null;
function startEarlyPhotoNames() {
  if (!earlyPhotoNames) earlyPhotoNames = fetchPhotoNames(false).catch(() => null);
  return earlyPhotoNames;
}
const EARLY_PHOTO_WAIT_MS = 1500;

// Ek fotoğraflar (galeri) için liste her oturumda bir kez okunur; GitHub
// API yedeği yalnız hiç görseli eşleşmeyen ürün varsa kullanılır.
function discoverExtraPhotosInBackground() {
  if (extraPhotosResolved) return;
  fetchExtraPhotoFiles(hasUnmatchedProducts(products)).then(found => {
    renderHeroProduct();                 // açılış görseli ağır işlerden ÖNCE
    if (found) {
      render();
      scheduleIdle(updateProductSchema);
    }
  }).catch(() => {
    // GitHub API yok/limit/zaman aşımı: sabit liste + "görsel yok" yedeği çalışmaya devam eder.
    renderHeroProduct();
  });
}

// "12 GB / 1024 GB" -> "1TB", "8 GB / 512 GB" -> "512GB", "256 GB" -> "256GB".
// Depolama = metindeki SON sayı (RAM ilk sayıdır). 1024 GB ve katları TB'ye çevrilir.
function storageLabel(s) {
  const nums = String(s || '').match(/\d+/g);
  if (!nums) return '';
  const gb = Number(nums[nums.length - 1]);
  if (!gb || gb < 16) return '';
  return gb >= 1024 && gb % 1024 === 0 ? `${gb / 1024}TB` : `${gb}GB`;
}

function storageVariantFile(baseFile, s, files) {
  const label = storageLabel(s);
  if (!label || !baseFile) return '';
  const stem = baseFile.replace(/\.[^.]+$/, '').toUpperCase();
  const want = `${stem}-${label}`;
  return files.find(f => f.replace(/\.[^.]+$/, '').toUpperCase() === want) || '';
}

// GALERİ: aynı modelin ek fotoğrafları dosya adının sonundaki sıra
// numarasıyla ayrılır ("MODEL-2.jpg", "MODEL_3.webp"). Sıra numarası
// yalnızca SONDAKİ 1-2 haneli parçadır ve yalnız kazanan dosyanın model
// anahtarından sonra geliyorsa kabul edilir; böylece "NOTE-14" gibi model
// numaraları sıra numarası sanılmaz, "PRO-MAX-1" de "PRO"ya eklenmez.
const MAX_PRODUCT_IMAGES = 8;
const PHOTO_SEQ_SUFFIX = /-(\d{1,2})$/;

// Depolama etiketi ("-256GB", "-1TB") aynı telefonun görünümünü değiştirmez.
function photoModelKey(file) {
  return imageMatchKey(String(file).replace(/\.[^.]+$/, ''))
    .replace(/-\d+(GB|TB)(?=-|$)/g, '');
}

function photoSeqOf(key, base) {
  if (key === base) return 0;
  if (!key.startsWith(base + '-')) return -1;
  const rest = key.slice(base.length + 1);
  return /^\d{1,2}$/.test(rest) ? Number(rest) : -1;
}

function sameModelPhotos(p, winnerFile, files) {
  const winnerKey = photoModelKey(winnerFile);
  const bases = [winnerKey];
  // Kazanan dosya kendisi sıra numaralıysa ("APPLE-18-PRO-1") numarasız
  // hali de taban olur; ama yalnız model hâlâ eşleşiyorsa ("REDMI-NOTE-14"
  // -> "REDMI-NOTE" model numarasını kaybettiği için reddedilir).
  const stripped = winnerKey.replace(PHOTO_SEQ_SUFFIX, '');
  if (stripped !== winnerKey && imageFileScore(p, stripped + '.jpg') > 0) bases.push(stripped);
  // Ürün adının kendisi de tabandır: ana görsel "REDMI-NOTE-14-PRO.webp"
  // iken "REDMI-NOTE-14-PRO-5G-2.jpg" (ürün: REDMI NOTE 14 PRO 5G) eklenir;
  // "REDMI-NOTE-15-PRO.jpg" ise "REDMI NOTE 15 PRO 5G" ürününe eklenmez.
  const productKey = photoModelKey(String(p.m || '') + '.x');
  if (productKey && !bases.includes(productKey)) bases.push(productKey);

  return files
    .filter(f => f !== winnerFile && imageFileScore(p, f) > -999)
    .map(f => {
      const key = photoModelKey(f);
      const seq = Math.max(...bases.map(b => photoSeqOf(key, b)));
      return { f, seq };
    })
    .filter(x => x.seq >= 0)
    .sort((a, b) => a.seq - b.seq || a.f.localeCompare(b.f))
    .map(x => x.f);
}

function uniqueImageUrls(urls) {
  const seen = new Set();
  return urls.filter(u => {
    if (!u) return false;
    let k = u;
    try { k = decodeURIComponent(u); } catch (e) { /* bozuk kodlama: ham hali */ }
    k = k.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// VARYANT FOTOĞRAFI: aynı modelin (marka + model) RAM/hafıza varyantları
// katalog sırasıyla 0, 1, 2… numaralanır (photoVariant). Liste değiştirilmez,
// numaralı kopyası döner.
function withPhotoVariantIndex(list) {
  const seen = new Map();
  return list.map(p => {
    const key = imageMatchKey(`${p.b || ''} ${p.m || ''}`);
    const photoVariant = seen.get(key) || 0;
    seen.set(key, photoVariant + 1);
    return { ...p, photoVariant };
  });
}

// Aynı adlı .jpg / .webp tek fotoğraf sayılır. shift. fotoğraf (az ise başa
// dönerek) öne alınır, diğerleri sırasını korur.
function rotatePhotosForVariant(files, shift) {
  const stemOf = f => String(f).replace(/\.[^.]+$/, '').toLowerCase();
  const stems = [...new Set(files.map(stemOf))];
  if (!shift || stems.length < 2) return files;
  const lead = stems[shift % stems.length];
  return files.filter(f => stemOf(f) === lead).concat(files.filter(f => stemOf(f) !== lead));
}

// Dönen liste hem kartın/ana görselin yedek zinciri (ilk öğe gösterilir)
// hem de ürün penceresindeki galeridir.
// Sonuç yalnız marka/model/varyant/Sheet görseli ve fotoğraf listesine
// bağlı; liste (EXTRA_PHOTO_FILES) değişince önbellek kendiliğinden boşalır.
// Çağıranlar diziyi değiştirse bile önbellek bozulmasın diye kopya döner.
let imageCandidatesCache = new Map();
let imageCandidatesCacheFiles = null;
function imageCandidatesForProduct(p) {
  if (imageCandidatesCacheFiles !== EXTRA_PHOTO_FILES) {
    imageCandidatesCache = new Map();
    imageCandidatesCacheFiles = EXTRA_PHOTO_FILES;
  }
  const key = [p.b, p.m, p.s, p.img, p.photoVariant || 0].map(v => String(v ?? '')).join('\u0000');
  let list = imageCandidatesCache.get(key);
  if (!list) {
    list = imageCandidatesForProductRaw(p);
    imageCandidatesCache.set(key, list);
  }
  return list.slice();
}

function imageCandidatesForProductRaw(p) {
  // 1) G sütunundaki GitHub URL'si (işletme sahibinin seçimi) HER ZAMAN ilk.
  //    Artık tek başına dönmez: aynı modelin depodaki fotoğrafları galeride
  //    ve Sheet görseli yüklenemezse yedek olarak kalır.
  const sheetImage = normalizeGithubImageUrl(p.img);

  // 2) Sabit liste + (varsa) CI'ın ürettiği / API'den bulunan yeni dosyalar.
  const allPhotoFiles = GITHUB_PHOTO_FILES.concat(EXTRA_PHOTO_FILES)
    .filter(f => !DUPLICATE_PHOTO_FILES.has(String(f).toLowerCase()));
  const ranked = allPhotoFiles
    .map(file => ({ file, score: imageFileScore(p, file) }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score || a.file.localeCompare(b.file));

  if (!ranked.length) return [sheetImage || githubPhotoUrl('gorsel-yok.jpg')];

  // Aynı ürün için en güçlü birkaç gerçek dosya (eşit puanlı biçimler vb.).
  const topScore = ranked[0].score;
  const winner = ranked[0].file;
  const nearTop = ranked.filter(x => x.score >= topScore - 2).slice(0, 4).map(x => x.file);

  // DEPOLAMA VARYANTI: kazanan model dosyasının "-256GB / -512GB / -1TB"
  // uzantılı hali varsa öne alınır (yalnız kazanan dosyanın adı temel
  // alındığı için başka modelle karışamaz; RAM dikkate alınmaz).
  let variantFile = storageVariantFile(winner, p.s, allPhotoFiles);

  // DAMGASIZ FOTOĞRAF: galeri aynı kurallarla kurulur; içinde damgasız dosya
  // varsa damgalılar çıkarılır. Başka modelin fotoğrafı asla eklenmez.
  let gallery = [winner].concat(sameModelPhotos(p, winner, allPhotoFiles));
  let near = nearTop;
  let leadFixed = false;
  const cleanPhotos = HIDE_WATERMARKED_PHOTOS ? gallery.filter(f => !isWatermarkedPhoto(f)) : [];
  if (cleanPhotos.length) {
    const lead = CLEAN_LEAD_PHOTOS[`${cleanImageName(p.b)}|${cleanImageName(p.m)}`];
    leadFixed = cleanPhotos.includes(lead);
    gallery = leadFixed ? [lead].concat(cleanPhotos.filter(f => f !== lead)) : cleanPhotos;
    near = nearTop.filter(f => !isWatermarkedPhoto(f));
    if (isWatermarkedPhoto(variantFile)) variantFile = '';
  }

  // VARYANT FOTOĞRAFI: Sheet görseli ya da hafıza dosyası yoksa modelin
  // fotoğrafları bu varyantın sırasından başlar (galeri hepsini tutar).
  const shift = sheetImage || variantFile || leadFixed ? 0 : (p.photoVariant || 0);
  const modelFiles = rotatePhotosForVariant(gallery, shift);

  const files = [variantFile]
    .concat(modelFiles, near)
    .filter(Boolean);
  const urls = uniqueImageUrls([sheetImage].concat(files.map(githubPhotoUrl)));
  return urls.slice(0, MAX_PRODUCT_IMAGES);
}

// Ekrana basılan fotoğraf adresleri: eşleştirme sonucu (GitHub adresi) aynı
// siteye çevrilir. Eşleştirme mantığı ve CI görsel kontrolü GitHub adresiyle
// çalışmaya devam eder (imageCandidatesForProduct değişmedi).
function displayImageCandidates(p) {
  return imageCandidatesForProduct(p).map(sitePhotoUrl);
}

function tryNextProductImage(img) {
  try {
    const sources = JSON.parse(img.dataset.imageSources || '[]');
    const index = Number(img.dataset.imageIndex || 0) + 1;

    if(index < sources.length) {
      img.dataset.imageIndex = String(index);
      img.src = sources[index];
      return;
    }
  } catch(e) {}

  img.onerror = null;
  img.src = PHONE_NO_PHOTO_SRC;
}

function autoImageMarkup(p) {
  const sources = displayImageCandidates(p);

  if(!sources.length) {
    return `<img src="${PHONE_NO_PHOTO_SRC}" alt="${escapeHtml(p.m)}" loading="lazy" decoding="async">`;
  }

  const encoded = JSON.stringify(sources).replace(/'/g,'&#39;');

  return `<img src="${escapeHtml(sources[0])}"
    data-image-sources='${encoded}'
    data-image-index="0"
    alt="${escapeHtml(p.b)} ${escapeHtml(p.m)}"
    loading="lazy" decoding="async">`;
}

// Google Sheets'e ulasilamadiginda gosterilecek son basarili katalogu
// tarayicida saklamak icin ayri bir anahtar (favoriler anahtariyla
// karismasin diye). Sadece bir DAYANIKLILIK/yedek mekanizmasidir; Google
// Sheets veri kaynagini degistirmez, sadece baglanti hatasinda devreye girer.
const catalogCacheKey = "mixgsm-catalog-cache-v1";

function saveCatalogCache(list, generatedAt) {
  try {
    localStorage.setItem(catalogCacheKey, JSON.stringify({ ts: Date.now(), products: list, generatedAt: generatedAt || null }));
  } catch (e) { /* kota/gizli mod - sessizce yoksay, site calismaya devam eder */ }
}

function loadCatalogCache() {
  try {
    const raw = JSON.parse(localStorage.getItem(catalogCacheKey) || "null");
    const list = raw ? sanitizePhoneList(raw.products) : [];
    if (hasRealPhoneProduct(list)) return { list, generatedAt: toCatalogTime(raw.generatedAt) };
  } catch (e) { /* bozuk cache - yoksay */ }
  return null;
}

// GÜVENLİK/VERİ DOĞRULAMA: catalog.json, localStorage önbelleği ve Sheets
// verisi GÜVENİLMEYEN girdi kabul edilir. Her ürün, render'dan önce bu şemaya
// zorlanır: metin alanları yalnızca metin, fiyat yalnızca makul aralıkta tam
// sayı (değilse null = "WhatsApp'tan Sor"), stok yalnızca IN/OUT/ASK
// (bilinmeyen = ASK), etiket/kategori yalnızca bilinen değerler, görsel URL'si
// yeniden beyaz listeden geçer. Alan adları ve anlamları DEĞİŞMEZ.
const PHONE_PRICE_MIN = 100;
const PHONE_PRICE_MAX = 300000;
const LAPTOP_PRICE_MIN = 1000;
const LAPTOP_PRICE_MAX = 500000;
const STOCK_VALUES = ['IN', 'OUT', 'ASK'];
const PHONE_CAT_VALUES = ['APPLE', 'SAMSUNG', 'XIAOMI', 'INFINIX_TECNO', 'OTHER'];
const PHONE_TAGS = { 'MİX GSM Öneriyor': 'tag-oneri', 'Fırsat': 'tag-firsat', 'Popüler': 'tag-populer', 'Yeni': 'tag-yeni' };
const PHONE_TEXT_FIELDS = ['b', 'm', 's', 'battery', 'screen', 'processor', 'camera', 'connectivity', 'registration', 'warranty'];

function toText(v) {
  if (typeof v === 'string') return v;
  return typeof v === 'number' && Number.isFinite(v) ? String(v) : '';
}
function toPrice(v, min, max) {
  return Number.isInteger(v) && v >= min && v <= max ? v : null;
}
function toStock(v) {
  return STOCK_VALUES.includes(v) ? v : 'ASK';
}

function sanitizePhoneProduct(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const p = {};
  PHONE_TEXT_FIELDS.forEach(k => { p[k] = toText(raw[k]); });
  p.p = toPrice(raw.p, PHONE_PRICE_MIN, PHONE_PRICE_MAX);
  p.stock = toStock(raw.stock);
  p.cat = PHONE_CAT_VALUES.includes(raw.cat) ? raw.cat : 'OTHER';
  p.group = raw.group === 'PERSONAL_CARE' ? 'PERSONAL_CARE' : 'PHONE';
  p.img = normalizeGithubImageUrl(raw.img);
  const tagClass = PHONE_TAGS[raw.tagLabel] || '';
  p.tagLabel = tagClass ? raw.tagLabel : '';
  p.tagClass = tagClass;
  p.home = raw.home === true;          // Sheet "Ana Sayfa" seçimi (JSON/önbellek/yedek)
  return p;
}

function sanitizePhoneList(list) {
  return Array.isArray(list) ? list.map(sanitizePhoneProduct).filter(Boolean) : [];
}

// DENETİM 2026-10-03: yalnız başlık/banner satırlarından oluşan (ya da boş)
// liste geçerli katalog SAYILMAZ; bir sonraki kaynağa (Sheets -> önbellek) geçilir.
function hasRealPhoneProduct(list) {
  return Array.isArray(list) && list.some(p => !isNonProductRow(p));
}

// Katalog üretim zamanı (catalog*.json "generatedAt", CI yazar). Yalnız geçerli
// ve makul (gelecekte olmayan) bir ISO zaman kabul edilir; yoksa gösterilmez.
// Sayfanın açılış saati ASLA ürün güncelleme zamanı gibi gösterilmez.
function toCatalogTime(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return null;
  const t = Date.parse(value);
  if (!Number.isFinite(t) || t > Date.now() + 36e5 || t < Date.UTC(2024, 0, 1)) return null;
  return new Date(t).toISOString();
}
// PERFORMANS: toLocaleString(..., { timeZone }) ilk cagrida tarih/saat dilimi
// verisini yukledigi icin yavas telefonda acilista ~100 ms ana is parcacigini
// kilitliyordu. Turkiye 2016'dan beri yaz/kis saati uygulamadan sabit UTC+3;
// cikti tr-TR + Europe/Istanbul bicimiyle birebir ayni ("25 Kasım 14:47";
// 2024-2030 arasi binlerce zamanla karsilastirildi, test: app-hardening).
const TR_MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
function istanbulTimeLabel(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return String(iso || '').slice(0, 16).replace('T', ' ');
  const d = new Date(t + 3 * 36e5);
  const p2 = n => String(n).padStart(2, '0');
  return `${d.getUTCDate()} ${TR_MONTHS[d.getUTCMonth()]} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;
}
function showCatalogTime(elId, iso, prefix) {
  const el = document.getElementById(elId);
  if (!el) return;
  el.textContent = '';
  if (!iso) { el.hidden = true; return; }
  const label = istanbulTimeLabel(iso);
  el.appendChild(document.createTextNode(prefix + ': '));
  const time = document.createElement('time');
  time.dateTime = iso;
  time.textContent = label;
  el.appendChild(time);
  el.hidden = false;
}

// --- PAYLAŞILABİLİR FİLTRELER (DENETİM 2026-10-03) -------------------------
// Adres çubuğunun ?sorgu kısmı kullanılır; #urun/, #laptop/ ve bölüm
// bağlantıları (hash) AYNEN çalışır, geri/ileri geçmişine kayıt EKLENMEZ
// (replaceState). URL'den gelen her değer doğrulanır: izinli değer listeleri,
// uzunluk ve sayı sınırları; geçersiz değer sessizce varsayılana döner.
const URL_SORTS = ['default', 'low', 'high', 'name'];
const URL_LAPTOP_SORTS = ['default', 'low', 'high', 'new', 'deal'];
const URL_TEXT_MAX = 60;
const URL_PRICE_MAX = 2000000;
const URL_FILTER_KEYS = ['magaza', 'ara', 'marka', 'kategori', 'sira', 'min', 'max', 'lara', 'lmarka', 'ldurum', 'lsira', 'lmin', 'lmax'];
function cleanUrlText(v) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, URL_TEXT_MAX);
}
function cleanUrlPrice(v) {
  const t = String(v == null ? '' : v);
  if (!/^\d{1,7}$/.test(t)) return null;
  const n = parseInt(t, 10);
  return n <= URL_PRICE_MAX ? n : null;
}
function readUrlFilterState(search) {
  let params;
  try { params = new URLSearchParams(String(search || '').slice(0, 1000)); } catch (e) { params = new URLSearchParams(''); }
  const get = k => params.get(k);
  const marka = get('marka'), kat = get('kategori'), sira = get('sira');
  const lmarka = get('lmarka'), ldurum = get('ldurum'), lsira = get('lsira');
  return {
    store: get('magaza') === 'laptop' ? 'laptop' : 'phone',
    q: cleanUrlText(get('ara')),
    cat: PHONE_CAT_VALUES.includes(marka) ? marka : 'ALL',
    group: kat === 'PHONE' || kat === 'PERSONAL_CARE' ? kat : 'ALL',
    sort: URL_SORTS.includes(sira) ? sira : 'default',
    priceMin: cleanUrlPrice(get('min')),
    priceMax: cleanUrlPrice(get('max')),
    lq: cleanUrlText(get('lara')),
    // Laptop markası katalogdan gelir; burada yalnız biçim, veri gelince varlığı denetlenir.
    lbrand: lmarka && /^[A-Z0-9ÇĞİÖŞÜ][A-Z0-9ÇĞİÖŞÜ .&-]{0,23}$/.test(lmarka) ? lmarka : 'ALL',
    lcond: ldurum === 'NEW' || ldurum === 'USED' ? ldurum : 'ALL',
    lsort: URL_LAPTOP_SORTS.includes(lsira) ? lsira : 'default',
    lmin: cleanUrlPrice(get('lmin')),
    lmax: cleanUrlPrice(get('lmax'))
  };
}
const urlFilterState = readUrlFilterState(location.search);
let activateStorefrontFn = null;     // initStorefrontToggle atar (popstate de kullanır)

let filterUrlTimer = null;
function syncFilterUrl() {
  clearTimeout(filterUrlTimer);
  filterUrlTimer = setTimeout(() => {
    try {
      const params = new URLSearchParams(location.search);
      URL_FILTER_KEYS.forEach(k => params.delete(k));
      const put = (k, v, def) => { if (v !== null && v !== undefined && v !== '' && v !== def) params.set(k, String(v)); };
      const laptopBtn = document.getElementById('toggleBtnLaptop');
      const laptopActive = !!(laptopBtn && laptopBtn.classList.contains('active'));
      if (laptopActive) {
        params.set('magaza', 'laptop');
        put('lara', laptopQ.slice(0, URL_TEXT_MAX)); put('lmarka', LaptopFilters.brand, 'ALL');
        put('ldurum', LaptopFilters.condition, 'ALL'); put('lsira', laptopSort, 'default');
        put('lmin', LaptopFilters.priceMin); put('lmax', LaptopFilters.priceMax);
      } else {
        put('ara', q.slice(0, URL_TEXT_MAX)); put('marka', cat, 'ALL'); put('kategori', group, 'ALL');
        put('sira', sort, 'default'); put('min', priceMin); put('max', priceMax);
      }
      const qs = params.toString();
      const next = location.pathname + (qs ? '?' + qs : '') + location.hash;
      if (next !== location.pathname + location.search + location.hash) history.replaceState(history.state, '', next);
    } catch (e) { /* geçmiş API'si yok/engelli: filtreler yine çalışır */ }
  }, 250);
}

// INP: pencere/çekmece açılırken odak, ekran çizildikten SONRA verilir.
// Kilitten (body position:fixed) hemen sonra focus() tüm sayfanın yeniden
// yerleşimini o anda zorluyordu; yavaş telefonda pencere açılışı ~50-80 ms
// uzuyordu. Erişilebilirlik aynı: odak yine kapat düğmesine / ilk alana
// gider, yalnız bir kare sonra.
function afterPaint(fn) {
  requestAnimationFrame(() => setTimeout(fn, 0));
}
function focusAfterPaint(el) {
  if (!el) return;
  // Pencere bu arada kapandıysa (ör. hemen Esc) odak geri ALINMAZ: kapanış
  // odağı açan düğmeye zaten iade etti.
  const host = el.closest('.open');
  afterPaint(() => {
    if (!el.isConnected || (host && !host.classList.contains('open'))) return;
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
  });
}

function scheduleIdle(fn) {
  if ('requestIdleCallback' in window) window.requestIdleCallback(() => fn(), { timeout: 2000 });
  else setTimeout(fn, 200);
}

// Adres çubuğundaki slug'ı çözer; bozuk %-kodlamada hata fırlatmak yerine ''
// döner (bulunamayan ürün gibi davranır, katalog yükleme akışı bozulmaz).
function safeDecodeSlug(value) {
  try { return decodeURIComponent(value); } catch (e) { return ''; }
}

function openProductFromHash() {
  const hashMatch = location.hash.match(/^#urun\/(.+)$/);
  if (!hashMatch) return;
  const slug = safeDecodeSlug(hashMatch[1]);
  const idx = findProductBySlug(slug);
  if (idx > -1) renderProductModal(products[idx]);
}

// Fotoğraf eşleştirme önbelleğini parça parça doldurur (her parça en fazla
// ~30 ms; arada setTimeout(0) ile ana iş parçacığı serbest kalır). Hata
// olursa sessizce biter: önbellek dolmasa da çizim adımları aynı hesabı
// kendileri yapar.
async function warmImageCandidates(list) {
  try {
    const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
    let sliceStart = now();
    for (const p of list || []) {
      if (!p || isNonProductRow(p)) continue;
      imageCandidatesForProduct(p);
      if (now() - sliceStart > 30) {
        await new Promise(resolve => setTimeout(resolve, 0));
        sliceStart = now();
      }
    }
  } catch (e) { /* çizim adımları aynı hesabı yeniden yapar */ }
}

// Katalog verisi geldiğinde (catalog.json / Sheets / önbellek) ORTAK gösterim
// adımları - eskiden üç yerde birebir kopyaydı. fromCache: bağlantı sorunu
// nedeniyle son bilinen katalog gösteriliyor ("güncel olmayabilir" uyarısı).
async function showPhoneCatalog(list, fromCache, generatedAt) {
  // STOKTA OLMAYANLAR GİZLİ (2026-11-13): tabloda "❌ YOK" yazan ürünler
  // sitede hiç listelenmez. Tablodan silinmez; durum MEVCUT yapılınca geri gelir.
  products = withPhotoVariantIndex((list || []).filter(p => p && p.stock !== 'OUT'));
  if (!fromCache) saveCatalogCache(products, generatedAt);
  const cacheNoticeEl = document.getElementById('cacheNotice');
  if (cacheNoticeEl) cacheNoticeEl.style.display = fromCache ? 'block' : 'none';
  showCatalogTime('catalogUpdated', generatedAt, 'Liste güncellemesi');
  loadCachedExtraPhotoFiles();
  if (!extraPhotosResolved && !fromCache) {
    const names = await Promise.race([startEarlyPhotoNames(), new Promise(r => setTimeout(() => r(null), EARLY_PHOTO_WAIT_MS))]);
    if (names) applyPhotoNames(names);
  }
  // PERFORMANS (2026-11-25): ürün fotoğrafı eşleştirmesi (ilk seferde tüm
  // ürünler x tüm dosyalar) tek parça ~0,3 sn'lik iş olarak yavaş telefonda
  // dokunuşları geciktiriyordu. Aynı hesap burada küçük parçalara bölünüp
  // araya tarayıcıya nefes aldırılarak önbelleğe alınır; aşağıdaki hero,
  // kartlar ve arama motoru verisi hazır sonucu kullanır. Sonuçlar değişmez
  // (aynı fonksiyon, aynı ürün nesneleri, aynı fotoğraf listesi).
  await warmImageCandidates(products);
  // PERFORMANS: hero (LCP) görseli yalnızca ürün listesine bağlı. src'si
  // kataloğun tamamı çizilmeden ÖNCE atanır ve tarayıcıya kısa bir ara
  // verilir: görsel isteği ancak çalışan görev bitince gönderildiği için ara
  // olmadan indirme, ~100 kartlık render bitene kadar başlamazdı.
  renderHeroProduct(!fromCache && !extraPhotosResolved && hasUnmatchedProducts(products));
  await new Promise(resolve => setTimeout(resolve, 0));
  renderRamFilterOptions();
  render();
  computeBudgetThreshold();
  openProductFromHash();
  scheduleIdle(updateProductSchema);       // arama motoru verisi: ilk boyamayı bekletmez
  if (!fromCache) discoverExtraPhotosInBackground();
}

// GUVENILIRLIK (same-origin ONCELIKLI yol): musteri tarayicisi katalogu
// ONCE, mixgsm.tr ile AYNI ADRESTEN (same-origin) sunulan "catalog.json"
// dosyasindan yuklemeyi dener. Bu dosya, Google Sheets verisinden GitHub
// Actions tarafindan periyodik olarak otomatik uretilir (bkz.
// .github/workflows/update-catalog.yml + scripts/generate-catalog.js).
// Same-origin bir statik dosya oldugu icin tarayicinin Google Sheets'e
// dogrudan baglanmasini GEREKTIRMEZ - CORS, yonlendirme (redirect) veya
// Google tarafinda yasanabilecek herhangi bir aksama bu yolu ETKILEMEZ.
// Bu dosya henuz olusturulmamissa / bozuksa / bos donerse (ornegin Actions
// ilk kez hic calismadiysa), asagida HIC DEGISTIRILMEDEN duran mevcut
// "Google Sheets'ten dogrudan yukle" yontemine sessizce duser - musteri
// bunu hicbir zaman fark etmez, urun veri yapisi/kolonlari DEGISMEZ.
// ÖNBELLEK: URL sabit (<head>'deki preload ile eşleşsin diye). 'no-cache' =
// tarayıcı her açılışta ETag ile sunucuya sorar (değişmediyse 304). Eski
// "?t=Date.now()" CDN'i zaten atlatmıyordu (GitHub Pages CDN sorgu
// parametresini yok sayıyor); güncellik yine CDN süresiyle (10 dk) sınırlı.
async function loadCatalogFromSameOrigin() {
  return withTimeout(async (signal) => {
    const res = await fetch('catalog.json', { cache: 'no-cache', signal });
    if (!res.ok) throw new Error('catalog.json yok/erişilemedi (HTTP ' + res.status + ')');
    const data = await res.json();
    const list = data ? sanitizePhoneList(data.products) : [];
    if (!hasRealPhoneProduct(list)) {
      throw new Error('catalog.json boş/geçersiz');
    }
    return { list, generatedAt: toCatalogTime(data.generatedAt) };
  }, 5000);
}

// Katalog yukleme AKISININ giris noktasi (eskiden DOMContentLoaded
// dogrudan loadFromGoogleSheets() cagiriyordu). Sirasiyla: (1) same-origin
// catalog.json -> basarisizsa (2) mevcut, hic degismemis Google Sheets
// dogrudan yontemi (kendi 2-denemeli timeout + cache + hata-mesaji
// mantigiyla birlikte, asagida oldugu gibi). Boylece Google Sheets veri
// kaynagi/kolon yapisi/urun objesi TAMAMEN AYNI kalir; sadece "once nereden
// denenecegi" degisir.
async function loadCatalog() {
  grid.innerHTML = '<div class="empty">Katalog yükleniyor... ⏳</div>';
  startEarlyPhotoNames();

  // ONEMLI: try/catch SADECE catalog.json'u getirip dogrulama adimini
  // sarmalar. Eger burasi (asagida) genis tutulup render() vb. adimlari da
  // icine alsaydi, catalog.json BASARIYLA gelmis olsa bile render asamasinda
  // olusabilecek ALAKASIZ bir hata yanlislikla "same-origin basarisiz oldu"
  // sanilip GEREKSIZ YERE Google Sheets'e ikinci bir istek atardi. Simdi
  // sadece gercek fetch/dogrulama hatasi fallback'i tetikliyor.
  let sameOriginProducts;
  try {
    sameOriginProducts = await loadCatalogFromSameOrigin();
  } catch (sameOriginErr) {
    // catalog.json yoksa/basarisizsa, ASAGIDA HIC DEGISMEYEN mevcut Google
    // Sheets dogrudan yontemine (kendi tum guvenlik aglariyla) sessizce dus.
    await loadFromGoogleSheets();
    return;
  }

  await showPhoneCatalog(sameOriginProducts.list, false, sameOriginProducts.generatedAt);
}

// Google Sheets'ten TEK bir dogrudan deneme yapar: fetch + HTTP durum
// kontrolu + govde (TSV metni) okuma - tumu ayni "timeoutMs" suresi
// icinde. withTimeout() sayesinde sadece baglanti degil, govdenin
// tamamen okunmasi da bu sure siniri icinde kalmak zorunda.
async function fetchSheetsTsvOnce(url, timeoutMs) {
  return withTimeout(async (signal) => {
    const res = await fetch(url + '&t=' + Date.now(), { cache: 'no-store', signal });
    if (!res.ok) throw new Error("Excel'e ulaşılamadı.");
    return res.text();
  }, timeoutMs);
}

// TSV AYRIŞTIRICI — scripts/lib/tsv.js ile BİREBİR AYNI (testi:
// scripts/tests/tsv.test.js iki kopyayı aynı girdilerle karşılaştırır).
// Tırnaklı hücre, hücre içi satır sonu/sekme ve "" kaçışı desteklenir; eski
// satır/sekme bölme yöntemi böyle bir hücrede sütunları kaydırıyordu.
function parseTsvRows(text) {
  const s = String(text == null ? "" : text).replace(/^﻿/, "");
  const n = s.length;
  const rows = [];
  let row = [];
  let i = 0;
  if (!n) return rows;
  while (i < n) {
    let field;
    let end = -1;
    if (s[i] === '"') {
      let j = i + 1;
      let buf = "";
      let closed = false;
      while (j < n) {
        if (s[j] === '"') {
          if (s[j + 1] === '"') { buf += '"'; j += 2; continue; }
          closed = true;
          j++;
          break;
        }
        buf += s[j];
        j++;
      }
      if (closed && (j >= n || s[j] === "\t" || s[j] === "\n" || s[j] === "\r")) {
        field = buf;
        end = j;
      }
    }
    if (end < 0) {
      let k = i;
      while (k < n && s[k] !== "\t" && s[k] !== "\n") k++;
      field = s.slice(i, k);
      if (field.endsWith("\r")) field = field.slice(0, -1);
      end = k;
    }
    row.push(field);
    i = end;
    if (s[i] === "\r") i++;
    if (i >= n) break;
    if (s[i] === "\t") {
      i++;
      if (i >= n) row.push("");
      continue;
    }
    if (s[i] === "\n") {
      i++;
      rows.push(row);
      row = [];
    }
  }
  if (row.length) rows.push(row);
  return rows;
}

// Hucre temizligi: bas/son bosluk ve \r atilir; hucre ici satir sonlari tek
// bosluga indirilir (marka/model/fiyat gibi tek satirlik alanlar icin).
// keepNewlines: aciklama gibi cok satirli metin alanlarinda satir sonu korunur.
function cleanCell(value, keepNewlines) {
  const v = String(value == null ? "" : value).replace(/\r/g, "");
  return (keepNewlines ? v.replace(/[ \t]*\n[ \t]*/g, "\n").replace(/\n{3,}/g, "\n\n") : v.replace(/\s*\n\s*/g, " ")).trim();
}

async function loadFromGoogleSheets() {
  const url = "https://docs.google.com/spreadsheets/d/1PN8gIIC4f57y9R0vy2p6SaLpeCwWWetM1Ga-Xkbrv6o/export?format=tsv&gid=121333260";
  try {
    grid.innerHTML = '<div class="empty">Katalog yükleniyor... ⏳</div>';

    // GUVENILIRLIK: ilk deneme 9 saniye icinde (baglanti + govde okuma dahil)
    // tamamlanmazsa ya da aginda TEK seferlik gecici bir sorun olursa
    // (ornegin mobil veride ilk baglanti), hemen pes edip kullaniciyi hataya
    // dusurmek yerine 6 saniye sure siniriyla BIR kez daha deniyoruz. Ikisi
    // de basarisiz/zaman asimina ugrarsa asagidaki catch blogu (mevcut
    // cache -> hata mesaji sirasiyla) hic degismeden calisir - kullanici
    // hicbir zaman sonsuza kadar "Katalog yukleniyor..." ekraninda kalmaz.
    let tsv;
    try {
      tsv = await fetchSheetsTsvOnce(url, 9000);
    } catch (firstAttemptErr) {
      tsv = await fetchSheetsTsvOnce(url, 6000);
    }

    const rows = parseTsvRows(tsv);
    let newProducts = [];
    let startIndex = rows[0] && rows[0].join('\t').includes('MARKA') ? 1 : 0;

    for(let i = startIndex; i < rows.length; i++) {
      const cols = rows[i].map(c => cleanCell(c));
      if(!cols.some(Boolean)) continue;
      
      let marka = (cols[0] || '').toUpperCase();
      let model = (cols[1] || '').toUpperCase();
      if(!marka && !model) continue;
      
      let stokWords = normalizeTR(cols[4] || '').split(/\s+/);
      // Stok cozumu = mixgsm-ops/contract/enums.json ile AYNI kural: ASK sozcugu -> ASK | acik olumsuz
      // sozcuk -> OUT | olumlu sozcuk -> IN | TANINMAYAN/BOS -> ASK (bilinmeyen urun OUT gosterilmez).
      let stockStatus = 'ASK';
      if (stokWords.some(w => ['sor', 'sorunuz', 'soru'].includes(w))) {
        stockStatus = 'ASK';
      } else if (stokWords.some(w => ['var', 'stokta', 'mevcut', 'evet'].includes(w)) &&
                 !stokWords.some(w => ['yok', 'tukendi', '0', 'hayir', 'false', 'degil'].includes(w))) {
        stockStatus = 'IN';
      } else if (stokWords.some(w => ['yok', 'tukendi', '0', 'hayir', 'false', 'degil'].includes(w))) {
        stockStatus = 'OUT';
      }
      
      // Fiyat: veri yok / hatali / sifir / metin (orn. "SORUNUZ") - tum bu
      // durumlarda musteriye YANLIS ya da UYDURMA bir rakam gostermek yerine
      // "WhatsApp'tan Sor" gosteriyoruz (finalPrice = null). Gercek, makul
      // araliktaki (100 TL - 300.000 TL) bir sayi varsa onu kullaniyoruz.
      let rawPrice = cols[3] || '';
      let isNegativePrice = /^\s*-/.test(rawPrice);
      let cleanPrice = rawPrice.replace(/[,.]\d{1,2}(?!\d)/g, '').replace(/[^0-9]/g, '');
      let parsedPrice = cleanPrice ? parseInt(cleanPrice, 10) : NaN;
      let finalPrice = (!isNegativePrice && Number.isFinite(parsedPrice) && parsedPrice >= 100 && parsedPrice <= 300000) ? parsedPrice : null;

      let catType = "OTHER";
      if(marka.includes('APPLE') || marka.includes('IPHONE')) catType = "APPLE";
      else if(marka.includes('SAMSUNG')) catType = "SAMSUNG";
      else if(marka.includes('XIAOMI') || marka.includes('REDMI') || marka.includes('POCO')) catType = "XIAOMI";
      else if(marka.includes('INFINIX') || marka.includes('TECNO')) catType = "INFINIX_TECNO";
      
      let groupType = "PHONE";
      const katStr = (cols[5] || '').toLowerCase();
      if(katStr.includes('bakım') || marka.includes('DYSON') || marka.includes('BRAUN') || marka.includes('PHILIPS')) {
        groupType = "PERSONAL_CARE";
      }

      // Etiket (N=GARANTİ, O=ETİKET) - sadece taniyabildigimiz 4 kelimeden biri
      // yazilmissa gosteriyoruz; baska/hatali bir sey yazilmissa hic etiket
      // gostermiyoruz (yanlis/anlamsiz etiket cikmasin diye).
      let warrantyText = (cols[13] || '').trim();
      let tagRaw = normalizeTR(cols[14] || '');
      let tagLabel = '', tagClass = '';
      if (tagRaw.includes('mix') && tagRaw.includes('oneri')) { tagLabel = 'MİX GSM Öneriyor'; tagClass = 'tag-oneri'; }
      else if (tagRaw.includes('firsat')) { tagLabel = 'Fırsat'; tagClass = 'tag-firsat'; }
      else if (tagRaw.includes('populer')) { tagLabel = 'Popüler'; tagClass = 'tag-populer'; }
      else if (tagRaw.includes('yeni')) { tagLabel = 'Yeni'; tagClass = 'tag-yeni'; }

      newProducts.push({
        b: marka, m: model, s: cols[2] || '',
        p: finalPrice,
        stock: stockStatus, cat: catType, group: groupType,
        img: normalizeGithubImageUrl(cols[6] || ''),
        battery: cols[7] || '', screen: cols[8] || '',
        processor: cols[9] || '', camera: cols[10] || '',
        connectivity: cols[11] || '', registration: cols[12] || '',
        warranty: warrantyText, tagLabel: tagLabel, tagClass: tagClass,
        home: isYes(cols[15])            // P sütunu "Ana Sayfa" (isteğe bağlı)
      });
    }
    
    // Paylasilan bir urun linkiyle gelindiyse (#urun/xxx) showPhoneCatalog
    // katalog cizildikten sonra ilgili urunu otomatik acar.
    const sheetProducts = sanitizePhoneList(newProducts);
    if (!hasRealPhoneProduct(sheetProducts)) throw new Error('Sheets verisi boş');
    await showPhoneCatalog(sheetProducts, false, null);
  } catch (err) {
    // DAYANIKLILIK: canli Google Sheets baglantisi basarisiz oldu. Eger daha
    // once basariyla yuklenmis bir katalog tarayicida sakliysa, musteriyi
    // tamamen bos/hata ekraniyla karsilamak yerine o son bilinen katalogu
    // ACIKCA "guncel olmayabilir" uyarisiyla birlikte gosteriyoruz. Cache de
    // yoksa mevcut hata ekrani aynen korunuyor.
    const cached = loadCatalogCache();
    if (cached) {
      try {
        await showPhoneCatalog(cached.list, true, cached.generatedAt);
        return;
      } catch (renderErr) { /* cache verisiyle render de basarisiz olursa asagidaki genel hataya dus */ }
    }
    count.textContent = 'Katalog yüklenemedi';   // "Yükleniyor..." takılı kalmasın
    grid.innerHTML = `<div class="empty">Katalog şu anda yenileniyor. Lütfen sayfayı yenileyin veya WhatsApp üzerinden güncel stok/fiyat sorabilirsiniz.<br><br><a href="https://wa.me/905424818255" target="_blank" rel="noopener noreferrer" class="btn-whatsapp" style="display:inline-flex;margin-top:15px;justify-content:center;"><svg class="icon"><use href="#ic-chat"></use></svg> WhatsApp'tan Ürün Sor</a></div>`;
  }
}

// WHATSAPP ÜRÜN MESAJI (telefon + laptop ortak biçim): yalnız katalogdaki
// marka/model/varyant metni kullanılır; fazla boşluklar toplanır, metin
// linke eklenirken encodeURIComponent ile kodlanır (çağıran taraf).
function productWhatsappText(label) {
  const clean = String(label || '').replace(/\s+/g, ' ').trim();
  return `Merhaba İsa Bey, ${clean} için güncel stok ve fiyat bilgisi alabilir miyim?`;
}

// Footer telif yılı: HTML'de yazılı yıl (JS çalışmazsa görünen) güncel
// yıl ile değiştirilir; yıl her yıl elle güncellenmek zorunda kalmaz.
(function setFooterYear() {
  const el = document.getElementById('footerYear');
  if (el) el.textContent = String(new Date().getFullYear());
})();

function escapeHtml(value) {
  // Tek tırnak da kaçırılır: şablon bir gün tek tırnaklı özniteliğe
  // taşınsa bile veri özniteliği kapatıp yeni öznitelik ekleyemesin.
  return String(value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

// REDESIGN SAĞLAMLAŞTIRMA: telefon kartı TEK yerde üretilir (katalog +
// vitrinler). Satır içi onclick YOK; tıklamalar data-action ile merkezi
// dinleyiciye (initActionDelegation) gider. İşaretleme ve sınıflar aynı.
function phoneCardHtml(p, extraAttrs) {
  const badge = p.stock === 'IN' ? '<span class="stock">● Stokta</span>'
    : p.stock === 'ASK' ? '<span class="stock ask">Sorunuz</span>'
    : '<span class="stock no">Tükendi</span>';
  const priceDisplay = p.p === null ? `<strong class="price-query">WhatsApp'tan Sor</strong>` : `<strong>${fmt(p.p)} <em>TL</em></strong>`;
  const pk = favKeyOf(p);
  const pIndex = products.indexOf(p);
  const imgMarkup = autoImageMarkup(p);
  const tagMarkup = p.tagLabel ? `<span class="tagbadge ${p.tagClass}">${escapeHtml(p.tagLabel)}</span>` : '';
  const isComparing = compareList.includes(pk);
  const fav = isFav(p);
  return `
    <article class="card ${isComparing ? "comparing" : ""}" ${extraAttrs || ''} data-i="${pIndex}" data-action="open-product">
      <div class="visual">
        ${tagMarkup}
        ${badge}
        <button type="button" class="fav ${fav ? "active" : ""}" data-action="fav" data-i="${pIndex}" aria-label="${fav ? "Favorilerden çıkar" : "Favoriye ekle"}"><svg class="icon" aria-hidden="true"><use href="#ic-heart"></use></svg></button>
        ${imgMarkup}
      </div>
      <div class="info">
        <div class="brand">${escapeHtml(p.b)}</div>
        <div class="name"><a class="card-open" href="/urun/${productSlug(p)}/" data-action="open-product" data-i="${pIndex}" aria-label="${escapeHtml(p.b)} ${escapeHtml(p.m)} ürününü görüntüle">${escapeHtml(p.m)}</a></div>
        <span class="spec">${escapeHtml(displaySpec('spec', p.s))}</span>
        <div class="bottom">
          <div class="price">
            <small>GÜNCEL FİYAT</small>
            ${priceDisplay}
            ${taksitCardLine(p.p, p.stock !== 'OUT')}
          </div>
          <button type="button" class="compare-toggle ${isComparing ? "active" : ""}" data-action="compare" data-i="${pIndex}"><svg class="icon" aria-hidden="true"><use href="#ic-compare"></use></svg> ${isComparing ? "Seçildi" : "Karşılaştır"}</button>
        </div>
      </div>
    </article>`;
}

// PARÇALI YÜKLEME (chunked / incremental DOM rendering): uzun sonuç
// listesinde yalnız ilk CATALOG_FIRST_CHUNK kart DOM'a yazılır; "Daha Fazla
// Göster" sonraki CATALOG_NEXT_CHUNK kartı MEVCUT kartların sonuna ekler
// (öncekiler yeniden çizilmez). Sonuç listesi değişince (arama/filtre/
// sıralama) baştan başlar; favori/karşılaştırma gibi AYNI listeyi yeniden
// çizen işlemlerde açılan miktar korunur. Kart tıklamaları grid üzerindeki
// mevcut tek (delegasyon) dinleyiciyle yakalanır; kartlara dinleyici eklenmez.
const CATALOG_FIRST_CHUNK = 12;
const CATALOG_NEXT_CHUNK = 24;

function createChunkedGrid(gridId, moreId, noun) {
  const gridEl = document.getElementById(gridId);
  const more = document.getElementById(moreId);
  const btn = more && more.querySelector('button');
  let items = [], toHtml = null, shown = 0, lastSig = null;

  function updateMore() {
    if (!more) return;
    const rest = items.length - shown;
    more.hidden = rest <= 0;
    if (btn && rest > 0) btn.textContent = `Daha Fazla Göster (${rest} ${noun})`;
  }
  function reset() { items = []; shown = 0; lastSig = null; updateMore(); }

  function renderList(list, markup, keyOf) {
    const sig = list.map(keyOf).join('|');
    if (sig !== lastSig) { shown = CATALOG_FIRST_CHUNK; lastSig = sig; }
    items = list;
    toHtml = markup;
    shown = Math.min(Math.max(shown, CATALOG_FIRST_CHUNK), list.length);
    gridEl.innerHTML = list.slice(0, shown).map(markup).join('');
    updateMore();
  }

  if (btn) btn.addEventListener('click', () => {
    const from = shown;
    shown = Math.min(shown + CATALOG_NEXT_CHUNK, items.length);
    gridEl.insertAdjacentHTML('beforeend', items.slice(from, shown).map(toHtml).join(''));
    updateMore();
    const first = gridEl.children[from];
    const target = first && (first.querySelector('.card-open') || first);
    if (target) target.focus({ preventScroll: true });          // klavyede kalınan yerden devam
  });

  // Grid'e başka kod yazarsa (yükleniyor/boş/hata durumu) liste sıfırlanır,
  // düğme gizlenir.
  if (gridEl && 'MutationObserver' in window) new MutationObserver(() => {
    if (gridEl.children.length !== shown) reset();
  }).observe(gridEl, { childList: true });

  return { renderList, reset };
}

let phoneChunks = null;

function render() {
  let filtered = products.filter(p => !isNonProductRow(p) &&
    (cat === "ALL" || p.cat === cat) &&
    (group === "ALL" || p.group === group) &&
    (ramFilter === "ALL" || extractRAM(p.s) === ramFilter) &&
    (!only5G || is5GConnectivity(p.connectivity)) &&
    (!minBattery || extractLeadingNumber(p.battery) >= minBattery) &&
    (priceMin === null || (p.p !== null && p.p >= priceMin)) &&
    (priceMax === null || (p.p !== null && p.p <= priceMax)) &&
    (!minCamera || extractLeadingNumber(p.camera) >= minCamera) &&
    (!minPerf || perfTierOf(p) >= minPerf)
  );
  
  if(q) {
    filtered.forEach(p => p._score = searchScore(p, q));
    filtered = filtered.filter(p => p._score > 0).sort((a,b) => b._score - a._score);
  }

  if(sort === "low") filtered.sort((x, y) => (x.p || Infinity) - (y.p || Infinity));
  if(sort === "high") filtered.sort((x, y) => (y.p || -Infinity) - (x.p || -Infinity));
  if(sort === "name") filtered.sort((x, y) => x.m.localeCompare(y.m, "tr"));
  // TÜKENENLER SONA (2026-11): seçili sıralama ne olursa olsun stokta olmayan
  // (OUT) ürünler listenin sonuna alınır; kendi aralarındaki ve diğerlerinin
  // sırası korunur (sort kararlıdır). Ziyaretçi ilk olarak alınabilir ürünü görür.
  filtered.sort((x, y) => (x.stock === 'OUT' ? 1 : 0) - (y.stock === 'OUT' ? 1 : 0));

  count.textContent = `${filtered.length} ürün listeleniyor`;
  syncFilterUrl();
  
  if (!filtered.length) {
    // DENETİM 2026-10-03: aranan model telefon/bakım kataloğunda yoksa laptop
    // kataloğunda aynı aramayı tek dokunuşla dene; WhatsApp her zaman açık.
    const waText = encodeURIComponent(q ? `Merhaba MİX GSM, "${q}" modelini arıyorum. Stok ve fiyat bilgisi alabilir miyim?` : 'Merhaba MİX GSM, katalog hakkında bilgi almak istiyorum.');
    grid.innerHTML = '<div class="empty">Aradığınız kriterde ürün bulunamadı.<div class="empty-actions">'
      + (q ? '<button type="button" class="cta-btn cta-btn--ghost" data-action="search-laptops">Laptoplarda Ara</button>' : '')
      + `<a class="cta-btn cta-btn--wa" href="https://wa.me/905424818255?text=${waText}" target="_blank" rel="noopener noreferrer"><svg class="icon" aria-hidden="true"><use href="#ic-chat"></use></svg> WhatsApp'tan Sor</a></div></div>`;
    return;
  }
  phoneChunks = phoneChunks || createChunkedGrid('grid', 'catalogMore', 'ürün');
  phoneChunks.renderList(filtered, p => phoneCardHtml(p), p => products.indexOf(p));
}

// Arama debounce: kullanici her harfe bastiginda degil, yazmayi ~300ms
// kestiginde render() calisir. Davranis degismiyor - sadece her tus vurusunda
// tum kataloğun yeniden cizilmesini onluyor (performans).
let searchDebounceTimer = null;
document.querySelector("#q").addEventListener("input", e => {
  q = e.target.value.trim();

  if (q.length > 0) {
    cat = "ALL";
    group = "ALL";

    document.querySelectorAll(".filter-group button").forEach(x => x.classList.remove("active"));

    const fAll = document.querySelector('#filters button[data-cat="ALL"]');
    const cAll = document.querySelector('#categoryFilters button[data-group="ALL"]');
    if (fAll) fAll.classList.add("active");
    if (cAll) cAll.classList.add("active");
  }

  clearTimeout(searchDebounceTimer);
  searchDebounceTimer = setTimeout(render, 300);
});

document.querySelector("#sort").addEventListener("change", e => { sort = e.target.value; render(); });

document.querySelectorAll("#filters button").forEach(b => {
  b.addEventListener("click", () => {
    cat = b.dataset.cat;
    document.querySelectorAll("#filters button").forEach(x => x.classList.remove("active"));
    b.classList.add("active");
    render();
  });
});

document.querySelectorAll("#categoryFilters button").forEach(b => {
  b.addEventListener("click", () => {
    group = b.dataset.group;
    document.querySelectorAll("#categoryFilters button").forEach(x => x.classList.remove("active"));
    b.classList.add("active");
    render();
  });
});

// --- Gelismis filtre kontrolleri (Faz 11) ---
document.getElementById("priceMinInput").addEventListener("input", e => {
  const v = e.target.value.trim();
  priceMin = v === '' ? null : Math.max(0, parseInt(v, 10) || 0);
  render();
});
document.getElementById("priceMaxInput").addEventListener("input", e => {
  const v = e.target.value.trim();
  priceMax = v === '' ? null : Math.max(0, parseInt(v, 10) || 0);
  render();
});
document.getElementById("only5GCheck").addEventListener("change", e => {
  only5G = e.target.checked;
  render();
});
document.getElementById("minBatterySelect").addEventListener("change", e => {
  minBattery = parseInt(e.target.value, 10) || 0;
  render();
});
document.getElementById("advClearBtn").addEventListener("click", () => {
  ramFilter = "ALL"; only5G = false; minBattery = 0; priceMin = null; priceMax = null;
  minCamera = 0; minPerf = 0;
  document.getElementById("priceMinInput").value = '';
  document.getElementById("priceMaxInput").value = '';
  document.getElementById("only5GCheck").checked = false;
  document.getElementById("minBatterySelect").value = '0';
  document.querySelectorAll('#ramFilterGroup button').forEach(x => x.classList.remove('active'));
  const ramAllBtn = document.querySelector('#ramFilterGroup button[data-ram="ALL"]');
  if (ramAllBtn) ramAllBtn.classList.add('active');
  document.querySelectorAll('#quickusePills button').forEach(x => x.classList.remove('active'));
  render();
});

// DENETİM 2026-10-03: paylaşılan bağlantıdaki (?ara=…&marka=…) telefon
// filtreleri ilk çizimden ÖNCE durum + kontrollere yazılır.
(function applyUrlPhoneState(st) {
  q = st.q; cat = st.cat; group = st.group; sort = st.sort; priceMin = st.priceMin; priceMax = st.priceMax;
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  set('q', q); set('heroQ', q); set('sort', sort);
  set('priceMinInput', priceMin === null ? '' : priceMin); set('priceMaxInput', priceMax === null ? '' : priceMax);
  document.querySelectorAll('#filters button').forEach(b => b.classList.toggle('active', b.dataset.cat === cat));
  document.querySelectorAll('#categoryFilters button').forEach(b => b.classList.toggle('active', b.dataset.group === group));
  if (priceMin !== null || priceMax !== null) { const adv = document.getElementById('advFilters'); if (adv) adv.open = true; }
})(urlFilterState);

// --- Akilli kullanim alani pilleri ---
// Sadece gercek sutun verisine dayanir: Batarya (mAh), Kamera (MP) ve
// Islemci metnindeki bilinen kademe (perfTierOf, Telefonumu Bul
// sihirbazinda zaten kullanilan ayni tahmini kademe). "Uygun Fiyat" katalog
// yuklendikten sonra GERCEK fiyatlardan hesaplanan medyan deger uzerinden
// calisir (bkz. computeBudgetThreshold). Sabit/uydurma bir esik degildir.
const QUICKUSE_CAMERA_MP = 50;
const QUICKUSE_BATTERY_MAH = 5000;
const QUICKUSE_PERF_TIER = 2;
let budgetThreshold = null;

function computeBudgetThreshold() {
  const prices = products.filter(p => !isNonProductRow(p) && p.group === 'PHONE' && p.p !== null).map(p => p.p).sort((a, b) => a - b);
  if (!prices.length) { budgetThreshold = null; return; }
  const mid = Math.floor(prices.length / 2);
  // medyan: tek sayida eleman -> ortadaki deger, cift sayida eleman ->
  // ortadaki iki degerin ortalamasi (matematiksel olarak dogru medyan tanimi)
  budgetThreshold = prices.length % 2 === 0 ? (prices[mid - 1] + prices[mid]) / 2 : prices[mid];
}

document.querySelectorAll('#quickusePills button').forEach(btn => {
  btn.addEventListener('click', () => {
    const key = btn.dataset.quick;
    const willActivate = !btn.classList.contains('active');
    btn.classList.toggle('active');

    if (key === 'battery') {
      minBattery = willActivate ? QUICKUSE_BATTERY_MAH : 0;
      document.getElementById('minBatterySelect').value = String(minBattery);
    } else if (key === 'price') {
      if (willActivate && budgetThreshold === null) computeBudgetThreshold();
      priceMax = willActivate ? budgetThreshold : null;
      document.getElementById('priceMaxInput').value = priceMax || '';
    } else if (key === 'camera') {
      minCamera = willActivate ? QUICKUSE_CAMERA_MP : 0;
    } else if (key === 'perf') {
      minPerf = willActivate ? QUICKUSE_PERF_TIER : 0;
    }
    render();
  });
});

// GUVENLIK/STABILITE: birden fazla modal/cekmece ust uste acilip
// kapanirsa (orn. baska bir modal acikken bu kapanirsa), arka plan
// kaydirmasi SADECE gercekten hicbir modal/cekmece kalmadiysa tekrar
// acilsin. Aksi halde hala acik bir modal varken arkaplan kayabilirdi.
function anyModalOpen() { return anyOverlayOpen(); }

// Filtre çekmecesi (mobil <=900px)
function openFilterDrawer() {
  document.getElementById('filterPanel').classList.add('open');
  document.getElementById('filterBackdrop').classList.add('open');
  lockBodyScroll();
  // ERISILEBILIRLIK: klavye/ekran okuyucu kullanan kullanicilar acilan
  // cekmeceye odaklansin (mevcut urun modalindaki ayni davranis).
  const closeBtn = document.querySelector('#filterPanel .close');
  if (closeBtn) focusAfterPaint(closeBtn);
}
function closeFilterDrawer() {
  const panel = document.getElementById('filterPanel');
  if (!panel.classList.contains('open')) return;
  panel.classList.remove('open');
  document.getElementById('filterBackdrop').classList.remove('open');
  unlockBodyScrollIfIdle();
}

// Tükenen bir ürün için katalogdaki STOKTA OLAN diger urunler arasindan
// benzerlerini bulur: once ayni marka grubu (cat), sonra fiyat yakinligi
// esas alinir. Sadece gercekten sheet'ten gelen, stokta olan urunler
// onerilir - hicbir veri uydurulmaz.
function getSimilarProducts(p) {
  const candidates = products.filter(other =>
    other.stock === 'IN' &&
    other.group === p.group &&
    !(other.b === p.b && other.m === p.m && other.s === p.s)
  );

  const scored = candidates.map(other => {
    let score = (other.cat === p.cat) ? 100 : 0;
    if (p.p !== null && other.p !== null) {
      score -= Math.abs(other.p - p.p) / 1000;
    }
    return { other, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 4).map(x => x.other);
}

function renderSimilarProducts(p) {
  const similarBox = document.getElementById("similarBox");
  const similarList = document.getElementById("similarList");

  if (p.stock !== "OUT") { similarBox.style.display = "none"; return; }

  const similar = getSimilarProducts(p);
  if (!similar.length) { similarBox.style.display = "none"; return; }

  similarBox.style.display = "block";
  similarList.innerHTML = similar.map(sp => {
    const spIndex = products.indexOf(sp);
    const spImg = displayImageCandidates(sp)[0] || PHONE_NO_PHOTO_SRC;
    const spPrice = sp.p === null ? `WhatsApp'tan Sor` : `${fmt(sp.p)} TL`;
    return `<div class="similar-item" data-action="open-product" data-i="${spIndex}" role="button" tabindex="0" aria-label="${escapeHtml(sp.b)} ${escapeHtml(sp.m)} ürününü görüntüle">
      <img src="${escapeHtml(spImg)}" alt="${escapeHtml(sp.m)}" loading="lazy" decoding="async">
      <div class="similar-name">${escapeHtml(sp.m)}</div>
      <div class="similar-price">${spPrice}</div>
    </div>`;
  }).join('');
}

// --- TELEFON GALERİSİ -------------------------------------------------
// Kaynak: imageCandidatesForProduct (Sheet görseli ilk, sonra aynı modelin
// depodaki fotoğrafları). Yüklenemeyen görsel listeden düşer; hiç kalmazsa
// "görsel yok" gösterilir. DOM yalnız createElement/setAttribute ile yazılır.
const PHONE_NO_PHOTO_URL = PHONE_NO_PHOTO_SRC;
const PHONE_SWIPE_MIN_PX = 40;
let phoneGallery = { images: [], index: 0, label: '', gen: 0 };

function setPhoneGalleryImage(idx) {
  const n = phoneGallery.images.length;
  if (!n) return;
  phoneGallery.index = ((idx % n) + n) % n;
  const img = document.getElementById('mi');
  if (img) {
    img.src = phoneGallery.images[phoneGallery.index];
    img.alt = n > 1 ? `${phoneGallery.label} - görsel ${phoneGallery.index + 1} / ${n}` : phoneGallery.label;
  }
  const wrap = document.getElementById('miThumbs');
  if (wrap) Array.prototype.forEach.call(wrap.children, (b, i) => {
    if (i === phoneGallery.index) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
  });
}

function renderPhoneGalleryControls() {
  const n = phoneGallery.images.length;
  const prev = document.getElementById('miPrev');
  const next = document.getElementById('miNext');
  const wrap = document.getElementById('miThumbs');
  if (prev) prev.hidden = n < 2;
  if (next) next.hidden = n < 2;
  if (!wrap) return;
  wrap.textContent = '';
  wrap.hidden = n < 2;
  if (n < 2) return;
  phoneGallery.images.forEach((url, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pgal-thumb';
    b.dataset.idx = String(i);
    b.dataset.gen = String(phoneGallery.gen);
    b.setAttribute('aria-label', `Görsel ${i + 1} / ${n}`);
    const im = document.createElement('img');
    im.loading = 'lazy';
    im.decoding = 'async';
    im.alt = '';
    im.src = url;
    b.appendChild(im);
    wrap.appendChild(b);
  });
}

function dropPhoneGalleryImage(i) {
  if (i < 0 || i >= phoneGallery.images.length) return;
  const wasCurrent = i === phoneGallery.index;
  phoneGallery = { ...phoneGallery, images: phoneGallery.images.filter((_, k) => k !== i), gen: phoneGallery.gen + 1 };
  if (!phoneGallery.images.length) {
    renderPhoneGalleryControls();
    const img = document.getElementById('mi');
    if (img) { img.src = PHONE_NO_PHOTO_URL; img.alt = phoneGallery.label; }
    return;
  }
  const keep = wasCurrent ? Math.min(i, phoneGallery.images.length - 1)
    : phoneGallery.index - (i < phoneGallery.index ? 1 : 0);
  renderPhoneGalleryControls();
  setPhoneGalleryImage(keep);
}

function renderPhoneGallery(p) {
  const images = displayImageCandidates(p).filter(u => u !== PHONE_NO_PHOTO_URL);
  phoneGallery = { images, index: 0, label: productLabel(p), gen: phoneGallery.gen + 1 };
  const img = document.getElementById('mi');
  // Yedek zinciri artık galeri yönetir; merkezi 'error' dinleyicisi karışmasın.
  if (img) { img.removeAttribute('data-image-sources'); img.onerror = null; }
  renderPhoneGalleryControls();
  if (images.length) setPhoneGalleryImage(0);
  else if (img) { img.src = PHONE_NO_PHOTO_URL; img.alt = phoneGallery.label; }
}

(function initPhoneGallery() {
  const img = document.getElementById('mi');
  const main = document.getElementById('miMain');
  const wrap = document.getElementById('miThumbs');
  const prev = document.getElementById('miPrev');
  const next = document.getElementById('miNext');
  if (!img || !main || !wrap) return;
  if (prev) prev.addEventListener('click', () => setPhoneGalleryImage(phoneGallery.index - 1));
  if (next) next.addEventListener('click', () => setPhoneGalleryImage(phoneGallery.index + 1));
  wrap.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.pgal-thumb');
    if (b) setPhoneGalleryImage(Number(b.dataset.idx));
  });
  img.addEventListener('error', () => {
    if (/gorsel-yok\.jpg(?:[?#]|$)/i.test(img.src)) return;
    dropPhoneGalleryImage(phoneGallery.index);
  });
  // Küçük resim yüklenemezse o görsel galeriden çıkar (eski ürünün gecikmiş
  // hatası yeni ürünün galerisini bozmasın diye "gen" kontrolü).
  wrap.addEventListener('error', e => {
    const b = e.target && e.target.closest ? e.target.closest('.pgal-thumb') : null;
    if (b && Number(b.dataset.gen) === phoneGallery.gen) dropPhoneGalleryImage(Number(b.dataset.idx));
  }, true);
  let startX = null;
  main.addEventListener('touchstart', e => { startX = e.touches[0].clientX; }, { passive: true });
  main.addEventListener('touchend', e => {
    if (startX === null || phoneGallery.images.length < 2) return;
    const dx = e.changedTouches[0].clientX - startX;
    startX = null;
    if (Math.abs(dx) >= PHONE_SWIPE_MIN_PX) setPhoneGalleryImage(phoneGallery.index + (dx < 0 ? 1 : -1));
  }, { passive: true });
})();

function renderProductModal(p) {
  const modal = document.getElementById("modal");
  renderPhoneGallery(p);

  document.getElementById("mb").textContent = p.b;
  document.getElementById("mn").textContent = p.m;
  // GUVENLIK: innerHTML yerine DOM/textContent kullanarak yaziliyor - fiyat
  // alani zaten sayisal olarak dogrulanmis olsa da (bkz. loadFromGoogleSheets),
  // bu ekstra bir koruma katmanidir (defense-in-depth).
  const mpEl = document.getElementById("mp");
  mpEl.textContent = "";
  if (p.p === null) {
    const span = document.createElement("span");
    span.className = "modal-price-ask";        // renk temaya göre (açık temada koyu yeşil, AA)
    span.textContent = "WhatsApp'tan Fiyat Sorunuz";
    mpEl.appendChild(span);
  } else {
    mpEl.textContent = `${fmt(p.p)} TL`;
  }
  renderCtaPrice('mcp', p.p, p.stock);
  renderTaksitBox('mTaksit', p.p, p.stock !== 'OUT');
  
  document.getElementById("outOfStockWarn").style.display = p.stock === "OUT" ? "block" : "none";
  renderSimilarProducts(p);

  const setRow = (id, val) => {
    const tr = document.getElementById(`tr-${id}`);
    if(val && val.trim()) { tr.style.display = ""; document.getElementById(`mf${id}`).textContent = val; }
    else { tr.style.display = "none"; }
  };

  setRow("spec", displaySpec('spec', p.s)); setRow("screen", displaySpec('screen', p.screen)); setRow("processor", p.processor);
  setRow("camera", displaySpec('camera', p.camera)); setRow("battery", displaySpec('battery', p.battery));
  setRow("connectivity", displaySpec('connectivity', p.connectivity));
  setRow("warranty", p.warranty);

  const waText = productWhatsappText(`${p.b} ${p.m}` + (String(p.s || '').trim() ? ` - ${p.s}` : ''));
  document.getElementById("mw").href = `https://wa.me/905424818255?text=${encodeURIComponent(waText)}`;

  // Sadece telefonlar icin GSMArena arama linki gosteriliyor (kisisel bakim
  // urunleri GSMArena'da yok). Kendi verimizi degil, dogrudan GSMArena'nin
  // kendi arama sonucunu actigimiz icin yanlis/uydurma bir teknik bilgi
  // riski yok.
  const gsmLink = document.getElementById("mGsmarena");
  if (p.group === "PHONE") {
    const gsmQuery = encodeURIComponent(`${p.b} ${p.m}`.trim());
    gsmLink.href = `https://www.gsmarena.com/results.php3?sQuickSearch=yes&sName=${gsmQuery}`;
    gsmLink.style.display = "block";
  } else {
    gsmLink.style.display = "none";
  }
  
  modal.classList.add("open");
  lockBodyScroll();
  focusAfterPaint(modal.querySelector('.close'));
}

// DENETİM 2026-10-03: pencerenin altındaki sabit fiyat + WhatsApp alanı.
// Fiyat yoksa uydurulmaz: "Fiyat için sorun". Ekran okuyucu fiyatı üstteki
// başlıktan zaten duyar (alan aria-hidden).
// Satılan model: fiyat yok, "Satıldı" + benzerini sorma çağrısı.
function renderCtaSold(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = '';
  const small = document.createElement('small');
  small.textContent = 'Satıldı';
  const main = document.createElement('span');
  main.className = 'is-ask';
  main.textContent = 'Benzer model sorun';
  el.appendChild(small);
  el.appendChild(main);
}

function renderCtaPrice(id, price, stock) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = '';
  const small = document.createElement('small');
  small.textContent = stock === 'OUT' ? 'Şu an stokta yok' : stock === 'ASK' ? 'Stok durumu sorulacak' : 'Güncel fiyat';
  const main = document.createElement('span');
  if (price === null) { main.className = 'is-ask'; main.textContent = 'Fiyat için sorun'; }
  else main.textContent = `${fmt(price)} TL`;
  el.appendChild(small);
  el.appendChild(main);
}

// ================================================================
// KARTTAN PENCEREYE YUMUŞAK GEÇİŞ (2026-11)
// Karta dokununca ürün görseli, kartın içinden pencerenin içindeki yerine
// doğru büyüyerek geçer (tarayıcının "View Transitions" özelliği). Tarayıcı
// desteklemiyorsa ya da cihazda "hareketi azalt" açıksa pencere eskisi gibi
// açılır; hiçbir işlev bu geçişe bağlı değildir.
// ================================================================
let cardClickImg = null, cardClickAt = 0, productOpenSeq = 0;
document.addEventListener('click', e => {
  const card = e.target && e.target.closest ? e.target.closest('.card, .laptop-card, .recent-tile') : null;
  cardClickImg = card ? card.querySelector('img') : null;
  cardClickAt = card ? Date.now() : 0;
}, true);

function imageSettled(img, maxMs) {
  return new Promise(resolve => {
    if (!img || (img.complete && img.naturalWidth > 0)) { resolve(); return; }
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(); } };
    img.addEventListener('load', finish, { once: true });
    img.addEventListener('error', finish, { once: true });
    setTimeout(finish, maxMs);
  });
}

function productOpenTransition(modalImgId, apply) {
  const src = cardClickImg;
  const fresh = !!src && src.isConnected && Date.now() - cardClickAt < 500;
  cardClickImg = null;
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!fresh || reduce || typeof document.startViewTransition !== 'function') { apply(); return; }
  const root = document.documentElement;
  const seq = ++productOpenSeq;
  let target = null, applied = false;
  const cleanup = () => {
    root.classList.remove('vt-urun');
    src.style.viewTransitionName = '';
    if (target) target.style.viewTransitionName = '';
  };
  try {
    src.style.viewTransitionName = 'urun-gorsel';
    root.classList.add('vt-urun');
    const vt = document.startViewTransition(async () => {
      src.style.viewTransitionName = '';
      if (seq !== productOpenSeq) return;          // bu arada kapatıldı
      applied = true;
      apply();
      target = document.getElementById(modalImgId);
      if (target) {
        target.style.viewTransitionName = 'urun-gorsel';
        await imageSettled(target, 180);
      }
    });
    vt.finished.then(cleanup, cleanup);
  } catch (e) {
    cleanup();
    if (!applied && seq === productOpenSeq) apply();
  }
}

function openProduct(i) {
  const p = products[i];
  const alreadyOpen = document.getElementById("modal").classList.contains("open") && location.hash.startsWith('#urun/');
  if (alreadyOpen) renderProductModal(p);
  else productOpenTransition('mi', () => renderProductModal(p));
  recordRecentView('p', p);

  // Urun linki: adres cubugunu bu urune ozel, paylasilabilir bir linke
  // gunceller (sayfayi yeniden yuklemeden).
  try {
    const newUrl = location.pathname + location.search + '#urun/' + productSlug(p);
    enterProductHistory({ productSlug: productSlug(p) }, newUrl, alreadyOpen);
  } catch (e) {}
}

// GERİ TUŞU: ürün açılınca tek geçmiş kaydı eklenir ("pushed"); pencere
// açıkken başka ürüne geçişte (benzer ürünler) kayıt eklenmez, değiştirilir.
// Kapatınca yeni kayıt EKLENMEZ: kaydı biz eklediysek bir adım geri gidilir
// (popstate pencereyi kapalı bırakır), böylece "Geri" kapatılan ürünü yeniden
// açmaz. Doğrudan ürün linkiyle gelindiyse yalnız adres temizlenir.
function enterProductHistory(state, url, replace) {
  if (replace) history.replaceState({ ...state, pushed: !!(history.state && history.state.pushed) }, '', url);
  else history.pushState({ ...state, pushed: true }, '', url);
}
function leaveProductHistory(hashPrefix) {
  try {
    if (history.state && history.state.pushed) history.back();
    else if (location.hash.startsWith(hashPrefix)) history.replaceState({}, '', location.pathname + location.search);
  } catch (e) {}
}

function closeProduct() {
  productOpenSeq++;   // bekleyen açılış geçişi varsa iptal
  const modal = document.getElementById("modal");
  const wasOpen = modal.classList.contains("open");
  modal.classList.remove("open");
  unlockBodyScrollIfIdle();
  if (wasOpen) leaveProductHistory('#urun/');
}

// Dokunmatik cihazda sistemin paylaşım penceresi (varsa); değilse panoya kopyala.
function copyProductLink() {
  const url = location.href;
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  if (coarse && navigator.share) {
    const name = (document.getElementById('mn') || {}).textContent || 'Ürün';
    navigator.share({ title: `${name} | MİX GSM`, url }).catch(() => { /* kullanıcı vazgeçti */ });
    return;
  }
  if (!navigator.clipboard || !navigator.clipboard.writeText) {
    showToast('Link kopyalanamadı, adres çubuğundan kopyalayabilirsiniz.');
    return;
  }
  navigator.clipboard.writeText(url).then(() => {
    showToast('Ürün linki kopyalandı!');
  }).catch(() => {
    showToast('Link kopyalanamadı, adres çubuğundan kopyalayabilirsiniz.');
  });
}

function toggleFav(e, index) {
  e.stopPropagation();
  const p = products[index];
  const pk = favKeyOf(p);
  const target = normalizedFavKey(pk);
  if (favs.some(k => normalizedFavKey(k) === target)) {
    favs = favs.filter(k => normalizedFavKey(k) !== target);
  } else {
    favs.push(pk);
  }
  saveFavsToStorage();
  updateFavs(); render();
}

// --- Karsilastirma (Faz 8) ---
function toggleCompare(e, index) {
  e.stopPropagation();
  const p = products[index];
  const pk = `${p.b}|${p.m}|${p.s}`;
  if (compareList.includes(pk)) {
    compareList = compareList.filter(x => x !== pk);
  } else {
    if (compareList.length >= 4) {
      showToast('En fazla 4 ürünü karşılaştırabilirsiniz.');
      return;
    }
    compareList.push(pk);
  }
  updateCompareBar();
  render();
}

function updateCompareBar() {
  document.getElementById('comparecount').textContent = `${compareList.length} ürün seçildi`;
  document.getElementById('comparetraybar').classList.toggle('show', compareList.length > 0);
  document.getElementById('compareViewBtn').style.display = compareList.length >= 2 ? 'inline-block' : 'none';
  const bnBadge = document.getElementById('bnCompareBadge');
  if (bnBadge) {
    bnBadge.textContent = String(compareList.length);
    bnBadge.classList.toggle('show', compareList.length > 0);
  }
  updateFloatingBarsLayout();
}

// Mobil alt gezinmedeki "Karsilastir" butonu: secili urun varsa dogrudan
// karsilastirma tablosunu acar, yoksa katalogda urun secmeye yonlendirir.
function bottomNavCompare() {
  if (compareList.length) { openCompareModal(); }
  else { showToast('Önce karşılaştırmak için ürün seçin'); document.getElementById('catalog').scrollIntoView({ behavior: smoothOrAuto() }); }
}

// Favoriler cubugu VE karsilastirma cubugu ayni anda gorunur olabilir.
// Dar (mobil) ekranlarda ikisi de alt kenara yakin oldugu icin ust uste
// binebiliyordu - burada karsilastirma cubugunu, favoriler cubugunun
// gercek yuksekligine gore dinamik olarak onun ustune tasiyoruz.
function updateFloatingBarsLayout() {
  const favBar = document.getElementById('comparebar');
  const compareBar = document.getElementById('comparetraybar');
  if (!favBar || !compareBar) return;
  const bothShown = favBar.classList.contains('show') && compareBar.classList.contains('show');
  if (bothShown && window.innerWidth <= 720) {
    // Favoriler barinin CSS'ten gelen taban konumunu (bottom-nav + safe-area
    // dahil) esas al, boylece bottom-nav yuksekligi ileride degisirse bu
    // hesap da otomatik dogru kalir.
    const favBaseBottom = parseFloat(getComputedStyle(favBar).bottom) || 0;
    const favHeight = favBar.offsetHeight || 44;
    compareBar.style.bottom = (favBaseBottom + favHeight + 14) + 'px';
  } else {
    compareBar.style.bottom = '';
  }
}
window.addEventListener('resize', updateFloatingBarsLayout);

function clearCompare() {
  compareList = [];
  updateCompareBar();
  render();
}

function getCompareProducts() {
  return compareList
    .map(pk => products.find(p => `${p.b}|${p.m}|${p.s}` === pk))
    .filter(Boolean);
}

function removeFromCompare(pk) {
  compareList = compareList.filter(x => x !== pk);
  updateCompareBar();
  render();
  if (compareList.length < 2) { closeCompareModal(); return; }
  renderCompareTable();
}

function openCompareModal() {
  if (compareList.length < 2) { showToast('Karşılaştırmak için en az 2 ürün seçin.'); return; }
  renderCompareTable();
  document.getElementById('comparemodal').classList.add('open');
  lockBodyScroll();
  const closeBtn = document.querySelector('#comparemodal .close');
  if (closeBtn) focusAfterPaint(closeBtn);
}

function closeCompareModal() {
  document.getElementById('comparemodal').classList.remove('open');
  unlockBodyScrollIfIdle();
}

function renderCompareTable() {
  const items = getCompareProducts();
  const wrap = document.getElementById('compareTableWrap');

  // Sadece gercekten sheet'ten gelen alanlar gosteriliyor; hicbir deger uydurulmuyor.
  const rows = [
    ['Fiyat', p => p.p === null ? "WhatsApp'tan Sor" : `${fmt(p.p)} TL`],
    ['RAM / Hafıza', p => displaySpec('spec', p.s) || '-'],
    ['Stok', p => p.stock === 'IN' ? 'Stokta' : p.stock === 'ASK' ? 'Sorunuz' : 'Tükendi'],
    ['Batarya', p => displaySpec('battery', p.battery) || '-'],
    ['Ekran', p => displaySpec('screen', p.screen) || '-'],
    ['İşlemci', p => p.processor || '-'],
    ['Kamera', p => displaySpec('camera', p.camera) || '-'],
    ['Bağlantı', p => displaySpec('connectivity', p.connectivity) || '-'],
    ['Garanti / İade', p => p.warranty || '-'],
  ];

  let html = '<table class="comparetable"><thead><tr><th><span class="sr-only">Özellik</span></th>';
  items.forEach(p => {
    const img = displayImageCandidates(p)[0] || PHONE_NO_PHOTO_SRC;
    const pk = `${p.b}|${p.m}|${p.s}`;
    html += `<th>
      <img class="compare-thumb" src="${escapeHtml(img)}" alt="${escapeHtml(p.m)}" loading="lazy" decoding="async">
      <div>${escapeHtml(p.b)}</div>
      <div>${escapeHtml(p.m)}</div>
      <button type="button" class="compare-remove" data-action="remove-compare" data-key="${escapeHtml(pk)}">Kaldır <span aria-hidden="true">✕</span></button>
    </th>`;
  });
  html += '</tr></thead><tbody>';

  // "Sadece Farkları Göster" acikken, karsilastirilan TUM urunlerde birebir
  // ayni deger olan satirlar (orn. hepsinde ayni ekran boyutu) gizlenir.
  // Yeni bir karsilastirma sistemi degil, mevcut tabloya eklenen basit bir
  // goruntuleme filtresidir - veri/mantik degismez.
  const diffOnly = compareDiffOnly && items.length > 1;
  let visibleRowCount = 0;
  const diffLabels = [], sameLabels = [];
  rows.forEach(([label, getter]) => {
    const values = items.map(p => String(getter(p)));
    const allSame = values.every(v => normalizeTR(v) === normalizeTR(values[0]));
    (allSame ? sameLabels : diffLabels).push(label);
    if (diffOnly && allSame) return;
    visibleRowCount++;
    html += `<tr class="${allSame ? 'is-same' : 'is-diff'}"><td>${escapeHtml(label)}</td>`;
    values.forEach(v => { html += `<td>${escapeHtml(v)}</td>`; });
    html += '</tr>';
  });
  html += '</tbody></table>';

  // DENETİM 2026-10-03: tablonun üstünde doğrulanabilir özet (hangi
  // özellikler farklı / aynı, fiyat farkı). "En iyi cihaz" hükmü YOK.
  const priced = items.filter(p => p.p !== null);
  let summary = `<p class="compare-summary"><strong>${diffLabels.length}</strong> özellik farklı`
    + (diffLabels.length ? ` (${escapeHtml(diffLabels.join(', '))})` : '')
    + `, <strong>${sameLabels.length}</strong> özellik aynı.`;
  if (priced.length >= 2) {
    const lo = priced.reduce((a, b) => (b.p < a.p ? b : a));
    const hi = priced.reduce((a, b) => (b.p > a.p ? b : a));
    if (hi.p > lo.p) summary += ` Fiyat farkı: ${fmt(hi.p - lo.p)} TL (en düşük fiyatlı: ${escapeHtml(productLabel(lo))}).`;
  }
  summary += '</p>';
  html = summary + html;

  if (diffOnly && visibleRowCount === 0) {
    html += '<div class="fav-empty">Seçili ürünler arasında fark bulunamadı, tüm özellikler aynı.</div>';
  }

  wrap.innerHTML = html;
}

function updateFavs() {
  document.getElementById("favcount").textContent = `${favs.length} favori`;
  document.getElementById("comparebar").classList.toggle("show", favs.length > 0);
  updateFloatingBarsLayout();
}

function clearFavs() { favs = []; saveFavsToStorage(); updateFavs(); render(); closeFavModal(); showToast("Favoriler temizlendi"); }

// --- Favoriler paneli (Faz 9) ---
function getFavProducts() {
  return favs
    .map(k => {
      const target = normalizedFavKey(k);
      return products.find(p => normalizedFavKey(favKeyOf(p)) === target);
    })
    .filter(Boolean);
}

function removeFav(pk) {
  const target = normalizedFavKey(pk);
  favs = favs.filter(k => normalizedFavKey(k) !== target);
  saveFavsToStorage();
  updateFavs(); render();
  if (!favs.length) { closeFavModal(); return; }
  renderFavList();
}

function openLegalModal() {
  document.getElementById('legalmodal').classList.add('open');
  lockBodyScroll();
  const closeBtn = document.querySelector('#legalmodal .close');
  if (closeBtn) focusAfterPaint(closeBtn);
}

function closeLegalModal() {
  document.getElementById('legalmodal').classList.remove('open');
  unlockBodyScrollIfIdle();
}

function openFavModal() {
  if (!favs.length) { showToast('Henüz favori ürününüz yok.'); return; }
  renderFavList();
  document.getElementById('favmodal').classList.add('open');
  lockBodyScroll();
  const closeBtn = document.querySelector('#favmodal .close');
  if (closeBtn) focusAfterPaint(closeBtn);
}

function closeFavModal() {
  document.getElementById('favmodal').classList.remove('open');
  unlockBodyScrollIfIdle();
}

function renderFavList() {
  const items = getFavProducts();
  const wrap = document.getElementById('favListWrap');
  const shareLink = document.getElementById('favWaShare');

  if (!items.length) {
    wrap.innerHTML = '<div class="fav-empty">Henüz favori ürününüz yok.</div>';
    shareLink.style.display = 'none';
    return;
  }

  wrap.innerHTML = '<div class="fav-list">' + items.map(p => {
    const img = displayImageCandidates(p)[0] || PHONE_NO_PHOTO_SRC;
    const priceText = p.p === null ? "WhatsApp'tan Sor" : `${fmt(p.p)} TL`;
    const pk = favKeyOf(p);
    const pIndex = products.indexOf(p);
    return `<div class="fav-item">
      <div data-action="fav-open" data-i="${pIndex}" role="button" tabindex="0" aria-label="${escapeHtml(p.b)} ${escapeHtml(p.m)} ürününü görüntüle">
        <img src="${escapeHtml(img)}" alt="${escapeHtml(p.m)}" loading="lazy" decoding="async">
        <div class="fav-item-name">${escapeHtml(p.b)} ${escapeHtml(p.m)}</div>
        <div class="fav-item-price">${priceText}</div>
      </div>
      <button type="button" class="compare-remove" data-action="remove-fav" data-key="${escapeHtml(pk)}">Kaldır <span aria-hidden="true">✕</span></button>
    </div>`;
  }).join('') + '</div>';

  shareLink.style.display = 'block';
  // Musteriye gonderilecek mesajda SADECE sheet'ten gelen gercek fiyat/model
  // bilgisi kullaniliyor, hicbir sey uydurulmuyor.
  let waText = 'Merhaba MİX GSM, favorilerime eklediğim şu ürünlerle ilgileniyorum:\n\n';
  items.forEach(p => {
    const priceText = p.p === null ? 'fiyat sorulacak' : `${fmt(p.p)} TL`;
    waText += `• ${p.b} ${p.m}${p.s ? ' (' + p.s + ')' : ''} - ${priceText}\n`;
  });
  shareLink.href = `https://wa.me/905424818255?text=${encodeURIComponent(waText)}`;
}

// --- Telefonumu Bul sihirbazi (Faz 10) ---
const finderState = { budget: null, priority: null, brand: null };

const FINDER_BUDGETS = [
  { label: '15.000 TL altı', min: 0, max: 15000 },
  { label: '15.000 - 30.000 TL', min: 15000, max: 30000 },
  { label: '30.000 - 50.000 TL', min: 30000, max: 50000 },
  { label: '50.000 TL üzeri', min: 50000, max: Infinity },
];

const FINDER_PRIORITIES = [
  { label: '<svg class="icon"><use href="#ic-camera"></use></svg> Kamera', key: 'camera' },
  { label: '<svg class="icon"><use href="#ic-battery"></use></svg> Batarya', key: 'battery' },
  { label: '<svg class="icon"><use href="#ic-bolt"></use></svg> Performans / Oyun', key: 'performance' },
  { label: '<svg class="icon"><use href="#ic-tag"></use></svg> Fiyat / Performans', key: 'value' },
];

const FINDER_BRANDS = [
  { label: 'Apple', cat: 'APPLE' },
  { label: 'Samsung', cat: 'SAMSUNG' },
  { label: 'Xiaomi / Redmi / POCO', cat: 'XIAOMI' },
  { label: 'Farketmez', cat: 'ALL' },
];

function openFinderModal() {
  finderState.budget = null; finderState.priority = null; finderState.brand = null;
  renderFinderStep(1);
  document.getElementById('findermodal').classList.add('open');
  lockBodyScroll();
  const closeBtn = document.querySelector('#findermodal .close');
  if (closeBtn) focusAfterPaint(closeBtn);
}

function closeFinderModal() {
  document.getElementById('findermodal').classList.remove('open');
  unlockBodyScrollIfIdle();
}

function restartFinder() { renderFinderStep(1); }

function renderFinderStep(step) {
  ['finderStep1', 'finderStep2', 'finderStep3', 'finderResults'].forEach((id, i) => {
    document.getElementById(id).style.display = (i + 1 === step) ? 'block' : 'none';
  });
  if (step === 1) {
    document.getElementById('finderBudgetOpts').innerHTML = FINDER_BUDGETS.map((b, i) =>
      `<button type="button" class="finder-opt" data-action="finder-budget" data-i="${i}">${escapeHtml(b.label)}</button>`
    ).join('');
  } else if (step === 2) {
    document.getElementById('finderPriorityOpts').innerHTML = FINDER_PRIORITIES.map((p, i) =>
      `<button type="button" class="finder-opt" data-action="finder-priority" data-i="${i}">${p.label}</button>`
    ).join('');
  } else if (step === 3) {
    document.getElementById('finderBrandOpts').innerHTML = FINDER_BRANDS.map((b, i) =>
      `<button type="button" class="finder-opt" data-action="finder-brand" data-i="${i}">${escapeHtml(b.label)}</button>`
    ).join('');
  }
}

function selectFinderBudget(i) { finderState.budget = FINDER_BUDGETS[i]; renderFinderStep(2); }
function selectFinderPriority(i) { finderState.priority = FINDER_PRIORITIES[i]; renderFinderStep(3); }
function selectFinderBrand(i) { finderState.brand = FINDER_BRANDS[i]; showFinderResults(); }

function extractLeadingNumber(str) {
  const m = String(str || '').replace(',', '.').match(/[\d.]+/);
  return m ? parseFloat(m[0]) : 0;
}

// Islemci metnindeki bilinen anahtar kelimelere gore kaba bir performans
// kademesi tahmini. Kesin bir benchmark degildir, sadece siralama icin
// yardimci bir ipucudur - musteriye "en guclu" gibi kesin bir iddia
// olarak sunulmaz.
const FINDER_PERF_TIER3 = /snapdragon 8|dimensity 9|dimensity 8|a19|a18|a17|tensor/i;
const FINDER_PERF_TIER2 = /snapdragon 7|snapdragon 6s|dimensity 7|helio g99/i;
function perfTierOf(p) {
  const text = p.processor || '';
  if (FINDER_PERF_TIER3.test(text)) return 3;
  if (FINDER_PERF_TIER2.test(text)) return 2;
  return 1;
}

// DENETİM 2026-10-03 — ÖNERİNİN GEREKÇESİ: yalnız katalogdaki değerler ve
// kullanıcının seçimleriyle doğrulanabilen kısa cümleler ("en iyi" gibi
// dayanaksız hüküm yok; kamera/batarya değeri Sheet'teki metnin aynısı).
function finderReasons(p, st) {
  const out = [];
  if (st.budget && p.p !== null) out.push(`Bütçene uyuyor: ${fmt(p.p)} TL (${st.budget.label})`);
  if (p.stock === 'IN') out.push('Stokta');
  else if (p.stock === 'ASK') out.push('Stok durumu WhatsApp\'tan teyit edilir');
  const key = st.priority && st.priority.key;
  if (key === 'camera' && String(p.camera || '').trim()) out.push(`Kamera: ${String(p.camera).trim()}`);
  if (key === 'battery' && String(p.battery || '').trim()) out.push(`Batarya: ${String(p.battery).trim()}`);
  if (key === 'performance' && String(p.processor || '').trim()) out.push(`İşlemci: ${String(p.processor).trim()}`);
  if (key === 'value') out.push('Bu bütçe aralığındaki en uygun fiyatlı seçeneklerden');
  if (st.brand && st.brand.cat !== 'ALL') out.push(`Seçtiğin marka: ${st.brand.label}`);
  return out;
}

function showFinderResults() {
  const { budget, priority, brand } = finderState;
  let candidates = products.filter(p =>
    p.group === 'PHONE' &&
    p.p !== null &&
    p.p >= budget.min && p.p < budget.max &&
    (brand.cat === 'ALL' || p.cat === brand.cat)
  );

  // Once stokta olanlari goster; hic stokta olan yoksa "sorunuz" durumundakileri
  // de dahil et (ama tukenmis olanlari asla onerme).
  const inStock = candidates.filter(p => p.stock === 'IN');
  candidates = inStock.length ? inStock : candidates.filter(p => p.stock !== 'OUT');

  const scoreOf = (p) => {
    if (priority.key === 'camera') return extractLeadingNumber(p.camera);
    if (priority.key === 'battery') return extractLeadingNumber(p.battery);
    if (priority.key === 'performance') return perfTierOf(p) * 1000000 - p.p;
    return -p.p; // 'value': butce icinde en uygun fiyatli olan basta
  };

  candidates.sort((a, b) => scoreOf(b) - scoreOf(a));
  const results = candidates.slice(0, 3);

  const wrap = document.getElementById('finderResultsWrap');
  if (!results.length) {
    const waMsg = encodeURIComponent('Merhaba MİX GSM, bütçeme uygun telefon önerisi almak istiyorum.');
    wrap.innerHTML = `<div class="fav-empty">Bu kriterlere tam uyan bir ürün bulamadık. Farklı bir bütçe deneyebilir ya da doğrudan WhatsApp'tan sorabilirsin.</div>
      <a href="https://wa.me/905424818255?text=${waMsg}" target="_blank" rel="noopener noreferrer" class="modalwa" style="margin-top:12px;"><svg class="icon"><use href="#ic-chat"></use></svg> WhatsApp'tan Sor</a>`;
  } else {
    wrap.innerHTML = '<div class="finder-q">Senin için önerilerimiz:</div><div class="fav-list">' +
      results.map(p => {
        const img = displayImageCandidates(p)[0] || PHONE_NO_PHOTO_SRC;
        const priceText = p.p === null ? "WhatsApp'tan Sor" : `${fmt(p.p)} TL`;
        const pIndex = products.indexOf(p);
        const why = finderReasons(p, finderState).map(r => `<li>${escapeHtml(r)}</li>`).join('');
        return `<div class="fav-item" data-action="finder-open" data-i="${pIndex}" role="button" tabindex="0">
          <img src="${escapeHtml(img)}" alt="" loading="lazy" decoding="async">
          <div class="fav-item-name">${escapeHtml(p.b)} ${escapeHtml(p.m)}</div>
          <div class="fav-item-price">${priceText}</div>
          <ul class="finder-why" aria-label="Neden önerildi">${why}</ul>
        </div>`;
      }).join('') + '</div>';
    // Öneriler çıkınca da WhatsApp yolu: mesaj yalnız kullanıcının seçtikleri ve
    // listelenen ürünlerin katalogdaki adlarıyla kurulur (veri uydurulmaz).
    const FINDER_PRIORITY_TEXT = { camera: 'Kamera', battery: 'Batarya', performance: 'Performans / Oyun', value: 'Fiyat / Performans' };
    const brandText = brand.cat === 'ALL' ? 'fark etmez' : brand.label;
    const names = results.map(p => (p.b + ' ' + p.m).trim()).join(', ');
    const waMsgR = encodeURIComponent(
      'Merhaba MİX GSM, Telefonumu Bul aracında bütçem ' + budget.label + ', öncelik ' +
      (FINDER_PRIORITY_TEXT[priority.key] || '') + ', marka ' + brandText +
      ' seçtim. Önerilen modeller: ' + names + '. Bu konuda bilgi almak istiyorum.');
    wrap.insertAdjacentHTML('beforeend',
      `<a href="https://wa.me/905424818255?text=${waMsgR}" target="_blank" rel="noopener noreferrer" class="modalwa" style="margin-top:12px;"><svg class="icon"><use href="#ic-chat"></use></svg> WhatsApp'tan Sor</a>`);
  }

  renderFinderStep(4);
}

// Arka arkaya gelen bildirimlerde onceki zamanlayici yenisini erken kapatmasin.
const TOAST_DURATION_MS = 2500;
let toastTimer = null;
function showToast(t) {
  const x = document.getElementById("toast");
  x.textContent = t; x.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => x.classList.remove("show"), TOAST_DURATION_MS);
}

function openLightbox(src, alt) {
  const img = document.getElementById("lightbox-img");
  img.src = src;
  if (alt) img.alt = alt + ' (büyük görünüm)';
  document.getElementById("lightbox").classList.add("active");
  lockBodyScroll();
}
function closeLightbox() {
  const box = document.getElementById("lightbox");
  if (!box.classList.contains("active")) return;
  box.classList.remove("active");
  unlockBodyScrollIfIdle();
}

document.addEventListener("keydown", e => {
  // Escape: en üstteki pencereyi initDialogA11y kapatır (eskiden telefon
  // tarafındaki tüm pencereler birlikte, laptop tarafı ayrıca kapanıyordu).
  // Klavye erisilebilirligi: onclick ile tiklanabilir olup dogal olarak
  // odaklanamayan kart/satir gibi elemanlar (role="button" + tabindex="0")
  // Enter veya Bosluk tusuyla da tetiklenebilsin.
  if ((e.key === "Enter" || e.key === " ") && e.target && e.target.matches && e.target.matches('[role="button"][tabindex]')) {
    e.preventDefault();
    e.target.click();
  }
});

// SEO: kart adı gerçek ürün sayfasına (/urun/..., /laptop/...) bağlantıdır;
// arama motorları ürün sayfalarını ana sayfadan bulur. Normal tıklamada sayfa
// değişmez, mevcut ürün penceresi açılır (preventDefault; diğer dinleyiciler
// aynen çalışır). Ctrl/Cmd/Shift/Alt ile tıklanırsa tarayıcı sayfayı açar ve
// pencere açılmaz (yakalama aşamasında yayılım durdurulur).
document.addEventListener('click', e => {
  const a = e.target && e.target.closest ? e.target.closest('a.card-open') : null;
  if (!a) return;
  if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) { e.stopPropagation(); return; }
  e.preventDefault();
}, true);

// REDESIGN SAĞLAMLAŞTIRMA — MERKEZİ TIKLAMA YÖNETİMİ (event delegation)
// JS ile üretilen kart/düğmelerde satır içi onclick/onerror YOK. Her öğe
// data-action (+ data-i / data-key) taşır; tek bir belge dinleyicisi mevcut
// fonksiyonları AYNEN çağırır. Sonradan eklenen kartlar da otomatik çalışır.
// En içteki data-action kazanır (kart içindeki favori düğmesi kartı açmaz).
(function initActionDelegation() {
  const idx = el => { const n = parseInt(el.dataset.i, 10); return Number.isInteger(n) && n >= 0 ? n : -1; };
  const actions = {
    'open-product': (el) => { const i = idx(el); if (i > -1 && products[i]) openProduct(i); },
    'fav': (el, e) => { const i = idx(el); if (i > -1 && products[i]) toggleFav(e, i); },
    'compare': (el, e) => { const i = idx(el); if (i > -1 && products[i]) toggleCompare(e, i); },
    'remove-compare': (el) => removeFromCompare(el.dataset.key || ''),
    'remove-fav': (el) => removeFav(el.dataset.key || ''),
    'fav-open': (el) => { const i = idx(el); closeFavModal(); if (i > -1 && products[i]) openProduct(i); },
    'finder-open': (el) => { const i = idx(el); closeFinderModal(); if (i > -1 && products[i]) openProduct(i); },
    'finder-budget': (el) => { const i = idx(el); if (i > -1) selectFinderBudget(i); },
    'finder-priority': (el) => { const i = idx(el); if (i > -1) selectFinderPriority(i); },
    'finder-brand': (el) => { const i = idx(el); if (i > -1) selectFinderBrand(i); },
    'laptop-empty-wa': () => navigateToLaptopWhatsapp('Merhaba MİX GSM, laptop kataloğu hakkında bilgi almak istiyorum.'),
    'laptop-reset': () => resetLaptopFilters(),
    'search-laptops': () => {
      const term = q;
      if (activateStorefrontFn) activateStorefrontFn('laptop');
      const lq = document.getElementById('laptopQ');
      if (lq) { lq.value = term; lq.dispatchEvent(new Event('input', { bubbles: true })); }
      const t = document.getElementById('laptopCatalogTitle');
      if (t) t.scrollIntoView({ behavior: smoothOrAuto(), block: 'start' });
    }
  };
  document.addEventListener('click', e => {
    const el = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
    if (!el) return;
    const fn = actions[el.dataset.action];
    if (fn) fn(el, e);
  });

  // Ürün görseli yedek zinciri: eski onerror="tryNextProductImage(this)" yerine
  // tek bir yakalama (capture) dinleyicisi. "görsel yok" dosyası da
  // yüklenemezse döngüye girmez.
  document.addEventListener('error', e => {
    const t = e.target;
    if (!t || t.tagName !== 'IMG' || !t.hasAttribute('data-image-sources')) return;
    if (/gorsel-yok\.jpg(?:[?#]|$)/i.test(t.src)) return;
    tryNextProductImage(t);
  }, true);
})();

// Geri/ileri tusuna basildiginda (orn. urun acikken "geri" tusu) modal
// tutarli kalsin: link hala #urun/... ise o urunu ac, degilse kapat.
window.addEventListener('popstate', () => {
  const hashMatch = location.hash.match(/^#urun\/(.+)$/);
  if (hashMatch && products.length) {
    const idx = findProductBySlug(safeDecodeSlug(hashMatch[1]));
    if (idx > -1) { renderProductModal(products[idx]); return; }
  }
  const phoneModal = document.getElementById("modal");
  if (phoneModal.classList.contains("open")) {
    phoneModal.classList.remove("open");
    unlockBodyScrollIfIdle();
  }
});

window.addEventListener('DOMContentLoaded', () => { loadCatalog(); updateFavs(); });

// Sade yorum slider'i: mevcut 4 gercek musteri yorumu icerigi degismedi,
// sadece tek seferde bir tanesi gosteriliyor (noktalarla gezinme).

// --- TEMA SİSTEMİ (Dark/Light) ------------------------------------------
// Mevcut ürün/veri/filtre sistemlerinin ÜZERİNE eklenen, onlardan tamamen
// bağımsız bir UI katmanı. "mixgsm-theme" anahtarı mevcut localStorage
// anahtarlarıyla (favoriler, karşılaştırma vb.) çakışmaz. Sayfa daha ilk
// boyanmadan önce doğru tema zaten <head>'deki küçük script ile
// uygulanmış oluyor (flash/sıçrama olmasın diye); buradaki kod sadece
// buton arayüzünü senkronlar ve kullanıcı tema değiştirdiğinde/telefonun
// sistem teması değiştiğinde canlı olarak günceller.
const THEME_KEY = 'mixgsm-theme';

function getSystemTheme() {
  return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
}
// Depolama kapalıysa (gizli sekme, engellenmiş çerez/depolama) tercih bu
// oturumda bellekte tutulur; aksi halde düğme hep "sistem"e geri dönüyordu.
let themePrefMemory = null;
function getStoredThemePref() {
  if (themePrefMemory) return themePrefMemory;
  try {
    const v = localStorage.getItem(THEME_KEY);
    return (v === 'light' || v === 'dark' || v === 'system') ? v : 'system';
  } catch (e) { return 'system'; }
}
function applyResolvedTheme(resolved) {
  document.documentElement.setAttribute('data-theme', resolved);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', resolved === 'light' ? '#FAFAFA' : '#080808');
}
function updateThemeToggleUI(pref) {
  const btn = document.getElementById('themeToggleBtn');
  if (!btn) return;
  const labels = { system: 'Sistem (cihaz temanı takip eder)', light: 'Açık', dark: 'Koyu' };
  btn.setAttribute('data-theme-pref', pref);
  btn.setAttribute('aria-label', 'Görünüm teması: ' + labels[pref] + '. Değiştirmek için tıklayın.');
}
function resolveAndApplyTheme() {
  const pref = getStoredThemePref();
  applyResolvedTheme(pref === 'system' ? getSystemTheme() : pref);
  updateThemeToggleUI(pref);
}
function setThemePref(pref) {
  themePrefMemory = null;
  try { localStorage.setItem(THEME_KEY, pref); } catch (e) {}
  if (getStoredThemePref() !== pref) themePrefMemory = pref;
  resolveAndApplyTheme();
}
function cycleThemePref() {
  const order = ['system', 'light', 'dark'];
  const next = order[(order.indexOf(getStoredThemePref()) + 1) % order.length];
  setThemePref(next);
}
if (window.matchMedia) {
  const themeMq = window.matchMedia('(prefers-color-scheme: dark)');
  const onSystemTheme = function () {
    if (getStoredThemePref() === 'system') resolveAndApplyTheme();
  };
  // Eski Safari (iOS 13 ve öncesi) addEventListener desteklemez; orada
  // hata fırlatıp tüm uygulamayı durdurmasın diye addListener yedeği.
  if (themeMq.addEventListener) themeMq.addEventListener('change', onSystemTheme);
  else if (themeMq.addListener) themeMq.addListener(onSystemTheme);
}

// --- CSP HAZIRLIGI: statik (dinamik olarak yeniden render EDILMEYEN) HTML
// üzerindeki inline onclick="..." handler'ları addEventListener'a taşıyoruz.
// Davranış birebir aynı kalıyor; sadece güvenlik/bakım/CSP-uyumluluğu için
// event bağlama yöntemi değişiyor. Ürün kartları, karşılaştırma tablosu,
// favoriler/finder sonuçları gibi HER render() çağrısında YENİDEN
// OLUŞTURULAN dinamik elementlerdeki onclick'lere BİLEREK DOKUNULMADI -
// bunlar için event delegation gerekirdi ki bu, "mevcut sistemi bozma"
// kuralına aykırı, gereksiz bir mimari değişiklik olurdu.
(function bindStaticEventListeners() {
  const on = (selector, handler, root) => {
    const el = (root || document).querySelector(selector);
    if (el) el.addEventListener('click', handler);
  };
  const onAll = (selector, handler, root) => {
    (root || document).querySelectorAll(selector).forEach(el => el.addEventListener('click', handler));
  };
  const onBackdropClick = (id, closeFn) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('click', e => { if (e.target === el) closeFn(); });
  };

  on('#filterBackdrop', closeFilterDrawer);
  on('.close', closeFilterDrawer, document.getElementById('filterPanel'));
  on('.btn-finder', openFinderModal, document.getElementById('filterPanel'));
  on('#filterToggleBtn', openFilterDrawer);
  onAll('.store-gallery .store-photo', function() { const im = this.querySelector('img'); openLightbox(im.src, im.alt); });
  on('.footer-line a[href="#"]', e => { e.preventDefault(); openLegalModal(); });

  onBackdropClick('modal', closeProduct);
  on('.close', closeProduct, document.getElementById('modal'));
  on('.share-btn', copyProductLink, document.getElementById('modal'));

  on('.btn-view-fav', openFavModal, document.getElementById('comparebar'));
  on('button:not(.btn-view-fav)', clearFavs, document.getElementById('comparebar'));

  onBackdropClick('favmodal', closeFavModal);
  on('.close', closeFavModal, document.getElementById('favmodal'));

  onBackdropClick('findermodal', closeFinderModal);
  on('.close', closeFinderModal, document.getElementById('findermodal'));
  on('.btn-finder', restartFinder, document.getElementById('findermodal'));

  on('#compareViewBtn', openCompareModal, document.getElementById('comparetraybar'));
  on('.btn-clear', clearCompare, document.getElementById('comparetraybar'));

  onBackdropClick('comparemodal', closeCompareModal);
  on('.close', closeCompareModal, document.getElementById('comparemodal'));

  onBackdropClick('legalmodal', closeLegalModal);
  on('.close', closeLegalModal, document.getElementById('legalmodal'));

  on('.bottom-nav a[href="#"]', e => { e.preventDefault(); window.scrollTo({ top: 0, behavior: smoothOrAuto() }); });
  on('.bottom-nav button', bottomNavCompare);

  on('#lightbox', closeLightbox);
  on('#lightbox-img', e => e.stopPropagation());

  const diffOnlyCheck = document.getElementById('compareDiffOnly');
  if (diffOnlyCheck) {
    diffOnlyCheck.addEventListener('change', () => {
      compareDiffOnly = diffOnlyCheck.checked;
      renderCompareTable();
    });
  }

  on('#themeToggleBtn', cycleThemePref);
  resolveAndApplyTheme();
})();

// ================================================================
// FAZ 3 — LAPTOP VERİ KATMANI (LaptopStore)
// Bu blok TAMAMEN İZOLE: products/cat/group/q/sort/ramFilter/favs/
// compareList/catalogCacheKey gibi hiçbir mevcut TELEFON değişkenine veya
// fonksiyonuna dokunmaz, hiçbirini okumaz/yazmaz. loadCatalog(),
// loadFromGoogleSheets(), saveCatalogCache(), loadCatalogCache() — hepsi
// telefon tarafında AYNEN duruyor. Burada sadece ortak, salt-yardımcı
// withTimeout() fonksiyonu tekrar kullanılıyor (state değil, davranış
// değiştirmiyor). Bu fazda henüz katalog UI'ı (kart/grid) YOK — sadece
// veri çekilip LaptopStore.products'a yazılıyor; ekrana basma Faz 4'te.
//
// GÜVENLİK: Main Management Sheet URL'si burada YOK. LAPTOP_SHEET_CONFIG
// bir PLACEHOLDER'dır - gerçek Public Laptop Sheet URL'si hazır olduğunda
// SADECE bu satır güncellenecek.
// ================================================================
const LAPTOP_SHEET_CONFIG = {
  url: 'https://docs.google.com/spreadsheets/d/1VImHmUN9eAA7x4y6tTrh5F0UA1sLsdcgCb3HjiVyXNg/export?format=tsv&gid=0'
};

function isLaptopSheetConfigured() {
  return /^https:\/\/docs\.google\.com\/spreadsheets\//.test(LAPTOP_SHEET_CONFIG.url);
}

// GÜVENLİK: telefonun normalizeGithubImageUrl()'i ile AYNI kural, ama
// SADECE /laptop-photos/ klasörüne izin verir - /photos/ ile karışmaz.
function normalizeLaptopGithubImageUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';

  // Tam URL - düz dosya adı (eski/test formatı): laptop-photos/DOSYA.jpg
  const directMatch = raw.match(
    /^https:\/\/raw\.githubusercontent\.com\/mixgsm\/mixgsm\/main\/laptop-photos\/[A-Za-z0-9._%-]+$/i
  );
  if (directMatch) return raw;

  // Tam URL - images/ alt klasörü (gerçek Sheet fotoğrafları burada barınıyor)
  const directMatchImages = raw.match(
    /^https:\/\/raw\.githubusercontent\.com\/mixgsm\/mixgsm\/main\/laptop-photos\/images\/[A-Za-z0-9._%-]+$/i
  );
  if (directMatchImages) return raw;

  const blob = raw.match(
    /^https:\/\/github\.com\/mixgsm\/mixgsm\/blob\/main\/laptop-photos\/([A-Za-z0-9._%-]+(?:\/[A-Za-z0-9._%-]+)?)$/i
  );
  if (blob) {
    return `https://raw.githubusercontent.com/mixgsm/mixgsm/main/laptop-photos/${blob[1]}`;
  }

  // GERÇEK SHEET FORMATI: Sheet hücrelerinde tam URL değil, GÖRECELİ yol
  // saklanıyor - örn. "images/PC-001-01.jpg". Yalnızca sabit "images/" alt
  // klasörü + güvenli dosya adı karakterleri (harf/rakam/nokta/tire/alt
  // çizgi/% kodlama, "/" YOK) kabul edilir - path traversal (../) veya
  // başka bir klasöre çıkış KESİNLİKLE mümkün değildir.
  const relativeMatch = raw.match(/^images\/([A-Za-z0-9._%-]+)$/);
  if (relativeMatch) {
    return `https://raw.githubusercontent.com/mixgsm/mixgsm/main/laptop-photos/${raw}`;
  }

  return '';
}

// FAZ 3 DÜZELTME: laptop görseli yoksa/kırıksa gösterilecek TEK, izole
// fallback. Telefonun "photos/gorsel-yok.jpg" dosyasına KESİNLİKLE
// dokunulmaz/karıştırılmaz - bu ayrı bir laptop-photos/ dosyasıdır.
// Gerçek kart görseli render'ı Faz 4'te bu iki yardımcıyı kullanacak;
// Faz 3'te henüz katalog kartı UI'ı yok (bkz. yukarıdaki not), bu yüzden
// burada sadece altyapı hazırlanıyor ve doğrudan çağrılarak test edilebilir.
// REDESIGN FİNAL: laptop-photos/laptop-gorsel-yok.jpg depoda hiç yoktu (kırık
// görsel). Depoda VAR olan ortak "görsel yok" dosyası kullanılıyor.
const LAPTOP_FALLBACK_IMAGE = 'https://raw.githubusercontent.com/mixgsm/mixgsm/main/photos/gorsel-yok.jpg';

function laptopProductImageOrFallback(p) {
  const img = p && p.img ? String(p.img).trim() : '';
  return img || LAPTOP_FALLBACK_IMAGE;
}

// FAZ 5 DÜZELTME: inline onerror="" veya img.onerror = fn ATANMIYOR - kart,
// modal ana görsel ve galeri thumbnail'lerindeki tüm görsel hataları TEK bir
// delegated 'error' listener (bkz. bindLaptopStaticEventListeners, capture
// fazında) üzerinden bu fonksiyona yönlendiriliyor. Bu yüzden bu fonksiyon
// çağrılmadan önce src zaten fallback'ten FARKLI olduğu kontrol edilir
// (delegation listener'da) - sonsuz döngü riski böyle önlenir.
// DENETİM 2 (2026-10-03): önce sahne türevi yüklenemezse ORİJİNAL fotoğraf,
// o da yüklenemezse "görsel yok" denenir. data-orig bir kez kullanılır ve
// silinir; listener src zaten "görsel yok" ise hiç çağırmaz -> döngü olmaz.
function laptopImageOnError(imgEl) {
  if (!imgEl) return;
  const orig = imgEl.getAttribute('data-orig');
  imgEl.removeAttribute('data-orig');
  imgEl.setAttribute('data-stage', 'white');
  imgEl.src = orig || LAPTOP_FALLBACK_IMAGE;
}

// ================================================================
// DENETİM 2 — LAPTOP FOTOĞRAF SAHNESİ
// Fotoğrafların çoğu saf beyaz zeminli; koyu sitede büyük beyaz kutu gibi
// görünüyordu. scripts/laptop-stage.py (çevrim dışı) kenara bağlı beyaz
// zemini saydam yapıp küçültülmüş WebP türevleri ve bir manifest üretir
// (laptop-photos/stage/). Site türev varsa onu, yoksa orijinali gösterir;
// görsel CSS'teki açık gri ürün sahnesinin üstünde durur. Tarayıcıda piksel
// işleme YOK. Görsel seçimi yalnız bu bölümdedir (tek yer).
// ================================================================
const LAPTOP_STAGE_BASE = 'laptop-photos/stage/';
// AFİŞ VİTRİNİ: katalog üreticisi (generate-catalog-laptop.js) ürünün ID'siyle
// adlandırılmış afişi "laptop-photos/afis/PC-063.webp" gibi GÖRECELİ, aynı
// siteden bir yol olarak verir. Başka hiçbir yol/klasör kabul edilmez.
const LAPTOP_POSTER_PATH = /^laptop-photos\/afis\/[A-Za-z0-9._-]+\.(?:webp|jpe?g|png)$/i;
function normalizeLaptopPosterPath(value) {
  const v = String(value || '').trim();
  return LAPTOP_POSTER_PATH.test(v) && v.indexOf('..') === -1 ? v : '';
}
const LAPTOP_IMAGES_PREFIX = 'https://raw.githubusercontent.com/mixgsm/mixgsm/main/laptop-photos/images/';
const LAPTOP_STAGE_FILE = /^[A-Za-z0-9._-]+\.(sm|lg)\.webp$/;
const LAPTOP_STAGE_WAIT_MS = 1500;
let laptopStage = new Map();
let laptopStagePromise = null;

// Manifest güvenilmeyen girdi: yalnız güvenli dosya adları ve bilinen türler.
function sanitizeLaptopStage(data) {
  const out = new Map();
  const files = data && typeof data === 'object' && data.files && typeof data.files === 'object' ? data.files : {};
  Object.keys(files).slice(0, 2000).forEach(name => {
    const e = files[name];
    if (!e || typeof e !== 'object' || !/^[A-Za-z0-9._-]+$/.test(name)) return;
    if (!LAPTOP_STAGE_FILE.test(e.sm) || !LAPTOP_STAGE_FILE.test(e.lg)) return;
    if (!['cut', 'alpha', 'opaque'].includes(e.type)) return;
    out.set(name, { sm: e.sm, lg: e.lg, kind: e.type === 'opaque' ? (e.bg === 'scene' ? 'scene' : 'white') : 'cut' });
  });
  return out;
}
function loadLaptopStage() {
  if (!laptopStagePromise) {
    laptopStagePromise = withTimeout(async (signal) => {
      const res = await fetch(LAPTOP_STAGE_BASE + 'manifest.json', { cache: 'no-cache', signal });
      return res.ok ? res.json() : null;
    }, 5000).then(d => { laptopStage = sanitizeLaptopStage(d); }).catch(() => { laptopStage = new Map(); });
  }
  return laptopStagePromise;
}
// Katalog çizilmeden önce manifest için kısa bekleme (geç gelirse orijinaller).
function laptopStageReady() {
  return Promise.race([loadLaptopStage(), new Promise(r => setTimeout(r, LAPTOP_STAGE_WAIT_MS))]);
}
// Ürün görseli URL'si -> { src, orig, kind }. kind: cut (saydam türev),
// white (beyaz zeminli: CSS multiply ile sahneye karışır), scene (ortam
// fotoğrafı: olduğu gibi), size: 'sm' (kart/küçük resim) | 'lg' (galeri).
function laptopStageImage(url, size) {
  const u = String(url || '').trim();
  if (!u) return { src: LAPTOP_FALLBACK_IMAGE, orig: '', kind: 'white' };
  if (LAPTOP_POSTER_PATH.test(u)) return { src: u, orig: '', kind: 'poster' };   // afiş: olduğu gibi
  if (u.startsWith(LAPTOP_IMAGES_PREFIX)) {
    let name = u.slice(LAPTOP_IMAGES_PREFIX.length);
    try { name = decodeURIComponent(name); } catch (e) { name = ''; }
    const e = laptopStage.get(name);
    if (e) return { src: LAPTOP_STAGE_BASE + e[size === 'lg' ? 'lg' : 'sm'], orig: u, kind: e.kind };
  }
  return { src: u, orig: '', kind: 'white' };
}
function laptopStageImgAttrs(url, size) {
  const st = laptopStageImage(url, size);
  return 'src="' + escapeHtml(st.src) + '" data-stage="' + st.kind + '"' + (st.orig ? ' data-orig="' + escapeHtml(st.orig) + '"' : '');
}
function setLaptopStageImg(imgEl, url, size) {
  const st = laptopStageImage(url, size);
  imgEl.setAttribute('data-stage', st.kind);
  if (st.orig) imgEl.setAttribute('data-orig', st.orig); else imgEl.removeAttribute('data-orig');
  imgEl.src = st.src;
}

// ================================================================
// DENETİM 2 — STOK GRUBU (tek yer). Katalog şemasında stok yalnız IN / ASK /
// OUT olabilir (sanitizeLaptopProduct). OUT = Sheet'te "SATILDI" ya da açık
// "stok yok" (parseLaptopStock). Bu ürünler ana listede değil "Satılan
// Modeller" bölümünde gösterilir; ASK ("Sorunuz") satılmış SAYILMAZ.
// ================================================================
function isLaptopSold(p) {
  return !!p && p.stock === 'OUT';
}
function laptopStockSummary(list) {
  const sold = list.filter(isLaptopSold).length;
  const active = list.length - sold;
  return active + ' laptop stokta' + (sold ? ' · ' + sold + ' satılan model' : '') + '.';
}

const laptopCatalogCacheKey = 'mixgsm-laptop-cache-v1';
const LAPTOP_CACHE_TTL_MS = 60 * 60 * 1000; // 1 saat - isa ile netleşen karar

function saveLaptopCatalogCache(list) {
  try {
    localStorage.setItem(laptopCatalogCacheKey, JSON.stringify({ ts: Date.now(), products: list }));
  } catch (e) { /* kota/gizli mod - sessizce yoksay */ }
}

// { products, ageMs, isStale } döner; hiç cache yoksa null.
function loadLaptopCatalogCache() {
  try {
    const raw = JSON.parse(localStorage.getItem(laptopCatalogCacheKey) || 'null');
    const list = raw ? sanitizeLaptopList(raw.products) : [];
    if (list.length && typeof raw.ts === 'number') {
      const ageMs = Date.now() - raw.ts;
      return { products: list, ageMs, isStale: ageMs > LAPTOP_CACHE_TTL_MS };
    }
  } catch (e) { /* bozuk cache - yoksay */ }
  return null;
}

// GÜVENLİK/VERİ DOĞRULAMA: telefondaki sanitizePhoneProduct ile aynı ilke
// (catalog-laptop.json / Sheet / önbellek güvenilmeyen girdi). Alan adları aynı.
const LAPTOP_TEXT_FIELDS = ['id', 'brand', 'model', 'cpu', 'cpuGen', 'ramGB', 'ramType', 'ssdGB', 'gpu',
  'gpuVramGB', 'gpuTgpW', 'screen', 'hz', 'kbLight', 'cosmetic', 'batteryHealth', 'warranty', 'box',
  'invoice', 'adapter', 'ramUpgrade', 'm2Slot', 'usage', 'saleDate', 'description'];
const LAPTOP_IMAGE_FIELDS = ['img', 'img2', 'img3', 'img4', 'img5', 'img6'];

function sanitizeLaptopProduct(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const p = {};
  LAPTOP_TEXT_FIELDS.forEach(k => { p[k] = toText(raw[k]); });
  LAPTOP_IMAGE_FIELDS.forEach(k => { p[k] = normalizeLaptopGithubImageUrl(raw[k]); });
  p.condition = raw.condition === 'NEW' || raw.condition === 'USED' ? raw.condition : null;
  p.price = toPrice(raw.price, LAPTOP_PRICE_MIN, LAPTOP_PRICE_MAX);
  p.taksitPrice = toPrice(raw.taksitPrice, LAPTOP_PRICE_MIN, LAPTOP_PRICE_MAX);  // AL sütunu (yoksa null)
  p.stock = toStock(raw.stock);
  p.deal = raw.deal === true;
  p.newArrival = raw.newArrival === true;
  p.showcase = raw.showcase === true;  // Sheet "Vitrin" seçimi (JSON/önbellek/yedek)
  p.poster = normalizeLaptopPosterPath(raw.poster);   // afiş vitrini (yoksa '')
  return p;
}

// DENETİM 2026-10-03: markası da modeli de olmayan satır ürün sayılmaz.
function sanitizeLaptopList(list) {
  return Array.isArray(list) ? list.map(sanitizeLaptopProduct).filter(p => p && (p.brand || p.model)) : [];
}

const LaptopStore = {
  products: [],
  loaded: false,
  loading: false,
  usingCache: false,
  error: null
};

function setLaptopHeroNote(text) {
  const el = document.querySelector('#laptop-section .laptop-hero-note');
  if (el) el.textContent = text;
}

// ---- FAZ 3 DÜZELTME: #laptopGrid durum render yardımcıları ----
// Bu yardımcılar SADECE #laptopGrid içeriğini yönetir; telefonun #grid'ine
// veya render()'ına KESİNLİKLE dokunmaz. Gerçek ürün kartı tasarımı Faz
// 4 kapsamıdır - burada sadece skeleton / boş / hata / "veri geldi ama
// kart tasarımı henüz yok" durumları için minimal, tema tutarlı HTML var.
function getLaptopGridEl() {
  return document.getElementById('laptopGrid');
}

function setLaptopGridAriaBusy(isBusy) {
  const el = getLaptopGridEl();
  if (el) el.setAttribute('aria-busy', isBusy ? 'true' : 'false');
}

function renderLaptopSkeleton() {
  const el = getLaptopGridEl();
  if (!el) return;
  setLaptopGridAriaBusy(true);
  // aria-hidden + odaklanabilir hiçbir eleman yok -> gereksiz tab/focus yok.
  const cardHtml = '<div class="laptop-skeleton-card" aria-hidden="true">'
    + '<div class="laptop-skeleton-image"></div>'
    + '<div class="laptop-skeleton-body">'
    + '<div class="laptop-skeleton-line w-90"></div>'
    + '<div class="laptop-skeleton-line w-60"></div>'
    + '<div class="laptop-skeleton-line w-40"></div>'
    + '<div class="laptop-skeleton-price"></div>'
    + '</div></div>';
  // Her zaman 6 kart yazılıyor; CSS (:nth-child(n+5)) mobil/tablette 4'e
  // düşürüyor - DOM sabit kalıyor, layout shift (CLS) olmuyor.
  el.innerHTML = cardHtml.repeat(6);
}

function renderLaptopEmptyState(message) {
  const el = getLaptopGridEl();
  if (!el) return;
  setLaptopGridAriaBusy(false);
  el.innerHTML = '<div class="laptop-empty">' + escapeHtml(message) + '</div>';
}

function renderLaptopErrorState(message) {
  const el = getLaptopGridEl();
  if (!el) return;
  setLaptopGridAriaBusy(false);
  el.innerHTML = '<div class="laptop-error">' + escapeHtml(message)
    + '<br><br><button type="button" class="laptop-modalwa laptop-empty-wa" style="display:inline-flex;width:auto;padding:12px 20px;" data-action="laptop-empty-wa"><svg class="icon"><use href="#ic-chat"></use></svg> WhatsApp\'tan Laptop Sor</button></div>';
}

// FAZ 4: Veri (same-origin/Sheet/cache) başarıyla geldiğinde çağrılır.
// Filtre panelini (mevcut GERÇEK veriden, hiçbir uydurma değer olmadan)
// kurar, filtrelenmiş/aranmış/sıralanmış gerçek ürün kartlarını render
// eder ve sayfa bir #laptop/slug derin linkiyle açıldıysa ilgili laptop
// modalını burada açar (veri hazır olmadan modal açılamayacağı için).
function onLaptopDataReady() {
  if (LaptopFilters.brand !== 'ALL' && !LaptopStore.products.some(p => p.brand === LaptopFilters.brand)) LaptopFilters.brand = 'ALL';
  renderLaptopFilterPanel();
  renderLaptopCatalog();
  maybeOpenLaptopFromHash();
}

// ================================================================
// FAZ 4 — LAPTOP KATALOG UI: kart/grid, arama, sıralama, filtreler
// (masaüstü panel + mobil drawer), ürün modalı, #laptop/slug derin
// link, "Bana Laptop Bul" formu (sessionStorage taslak + 3sn cooldown +
// dinamik WhatsApp mesajı).
//
// KIRMIZI ÇİZGİ: Bu blok, q/sort/cat/group/ramFilter/only5G/minBattery/
// priceMin/priceMax/minCamera/minPerf/favs/compareList gibi HİÇBİR
// telefon state değişkenine dokunmaz/okumaz/yazmaz. #modal/#filterPanel/
// #grid/#q/#sort gibi telefon DOM elemanlarına da dokunmaz - kendi ayrı
// id/class kümesini (laptop* / laptop-*) kullanır. Telefonun render()/
// openProduct()/closeProduct()/loadCatalog() fonksiyonları AYNEN duruyor.
// ================================================================

// --- Laptop arama/sıralama/filtre state (telefonunkinden TAMAMEN AYRI) ---
let laptopQ = '';
let laptopSort = 'default';
const LaptopFilters = {
  condition: 'ALL', brand: 'ALL', priceMin: null, priceMax: null,
  cpuBrand: 'ALL', cpuType: 'ALL', cpuGen: 'ALL',
  ram: 'ALL', ssd: 'ALL',
  gpu: 'ALL', gpuVram: 'ALL', gpuTgp: 'ALL',
  hz: 'ALL', usage: 'ALL'
};
// Paylaşılan bağlantıdaki laptop filtreleri (doğrulanmış; marka veri gelince denetlenir).
laptopQ = urlFilterState.lq; laptopSort = urlFilterState.lsort;
LaptopFilters.brand = urlFilterState.lbrand; LaptopFilters.condition = urlFilterState.lcond;
LaptopFilters.priceMin = urlFilterState.lmin; LaptopFilters.priceMax = urlFilterState.lmax;

// --- Laptop slug / deep-link (#laptop/slug) - telefonun #urun/slug
// sisteminden TAMAMEN AYRI fonksiyonlar. Public Sheet'teki gerçek ID
// sütunu (p.id) benzersiz ek olarak kullanılıyor - uydurma bir varyant
// numarası üretilmiyor. ---
function laptopBaseSlug(p) {
  return normalizeTR(`${p.brand} ${p.model}`).trim().replace(/\s+/g, '-');
}
function laptopSlugOf(p) {
  const base = laptopBaseSlug(p);
  const idPart = p.id ? normalizeTR(String(p.id)).replace(/\s+/g, '-') : '';
  return idPart ? `${base}-${idPart}` : base;
}
function findLaptopBySlug(slug) {
  if (!slug) return -1;
  const exact = LaptopStore.products.findIndex(p => laptopSlugOf(p) === slug);
  if (exact > -1) return exact;
  return LaptopStore.products.findIndex(p => laptopBaseSlug(p) === slug);
}

// --- CPU marka/tip sınıflandırması: SADECE gerçek "cpu" metninden
// TÜRETİLİR (yeni veri uydurulmaz) - marka Intel/AMD/Apple içeriyor mu
// diye bakar, tip için bilinen i3/i5/.../Ryzen 3/.../M1-M4/Celeron/
// Pentium kalıplarını arar. Eşleşme yoksa boş string döner (o ürün o
// filtrede görünmez, yanlış sınıflandırılmaz). ---
function laptopCpuBrandOf(p) {
  const t = normalizeTR(p.cpu);
  if (!t) return '';
  if (t.includes('intel')) return 'Intel';
  if (t.includes('amd') || t.includes('ryzen')) return 'AMD';
  if (t.includes('apple') || /\bm[1-4]\b/.test(t)) return 'Apple';
  return 'Diğer';
}
const LAPTOP_CPU_TYPE_PATTERNS = [
  ['i3', /\bi3\b/], ['i5', /\bi5\b/], ['i7', /\bi7\b/], ['i9', /\bi9\b/],
  ['Ryzen 3', /ryzen ?3\b/], ['Ryzen 5', /ryzen ?5\b/], ['Ryzen 7', /ryzen ?7\b/], ['Ryzen 9', /ryzen ?9\b/],
  ['M1', /\bm1\b/], ['M2', /\bm2\b/], ['M3', /\bm3\b/], ['M4', /\bm4\b/],
  ['Celeron', /celeron/], ['Pentium', /pentium/]
];
function laptopCpuTypeOf(p) {
  const t = normalizeTR(p.cpu);
  if (!t) return '';
  for (let i = 0; i < LAPTOP_CPU_TYPE_PATTERNS.length; i++) {
    if (LAPTOP_CPU_TYPE_PATTERNS[i][1].test(t)) return LAPTOP_CPU_TYPE_PATTERNS[i][0];
  }
  return '';
}

// Belirtilen alanda katalogda GERÇEKTEN var olan, tekrarsız değerleri
// (sayısalsa küçükten büyüğe, değilse alfabetik) döner - sabit/uydurma
// bir liste değil, her zaman o anki gerçek LaptopStore.products'tan.
function laptopDistinctValues(getter) {
  const set = new Set();
  LaptopStore.products.forEach(p => {
    const v = String(getter(p) || '').trim();
    if (v) set.add(v);
  });
  return Array.from(set).sort((a, b) => {
    const na = parseFloat(a), nb = parseFloat(b);
    if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
    return a.localeCompare(b, 'tr');
  });
}

function laptopSearchScore(p, query) {
  return computeSearchScore(query, [p.brand, p.model, p.cpu, p.gpu, p.usage].filter(Boolean).join(' '));
}

function applyLaptopFilters(list) {
  return list.filter(p => {
    if (LaptopFilters.condition !== 'ALL' && p.condition !== LaptopFilters.condition) return false;
    if (LaptopFilters.brand !== 'ALL' && p.brand !== LaptopFilters.brand) return false;
    if (LaptopFilters.priceMin !== null && !(p.price !== null && p.price >= LaptopFilters.priceMin)) return false;
    if (LaptopFilters.priceMax !== null && !(p.price !== null && p.price <= LaptopFilters.priceMax)) return false;
    if (LaptopFilters.cpuBrand !== 'ALL' && laptopCpuBrandOf(p) !== LaptopFilters.cpuBrand) return false;
    if (LaptopFilters.cpuType !== 'ALL' && laptopCpuTypeOf(p) !== LaptopFilters.cpuType) return false;
    if (LaptopFilters.cpuGen !== 'ALL' && String(p.cpuGen || '').trim() !== LaptopFilters.cpuGen) return false;
    if (LaptopFilters.ram !== 'ALL' && String(p.ramGB || '').trim() !== LaptopFilters.ram) return false;
    if (LaptopFilters.ssd !== 'ALL' && String(p.ssdGB || '').trim() !== LaptopFilters.ssd) return false;
    if (LaptopFilters.gpu !== 'ALL' && String(p.gpu || '').trim() !== LaptopFilters.gpu) return false;
    if (LaptopFilters.gpuVram !== 'ALL' && String(p.gpuVramGB || '').trim() !== LaptopFilters.gpuVram) return false;
    if (LaptopFilters.gpuTgp !== 'ALL' && String(p.gpuTgpW || '').trim() !== LaptopFilters.gpuTgp) return false;
    if (LaptopFilters.hz !== 'ALL' && String(p.hz || '').trim() !== LaptopFilters.hz) return false;
    if (LaptopFilters.usage !== 'ALL' && String(p.usage || '').trim() !== LaptopFilters.usage) return false;
    return true;
  });
}

// --- Filtre paneli: her grup, o anki GERÇEK katalogdan türetilen
// değerlerle bir kere kurulur (telefondaki renderRamFilterOptions() ile
// AYNI desen). ---
function renderLaptopFilterButtonGroup(containerId, values, getCurrent, setValue) {
  const wrap = document.getElementById(containerId);
  if (!wrap) return;
  if (!values.length) { wrap.innerHTML = '<span class="laptop-filter-empty-note">Katalogda veri bulunamadı.</span>'; return; }
  const current = getCurrent();
  wrap.innerHTML = '<button type="button" data-val="ALL" class="' + (current === 'ALL' ? 'active' : '') + '">Tümü</button>'
    + values.map(v => '<button type="button" data-val="' + escapeHtml(v) + '" class="' + (current === v ? 'active' : '') + '">' + escapeHtml(v) + '</button>').join('');
  wrap.querySelectorAll('button').forEach(b => {
    b.addEventListener('click', () => {
      setValue(b.dataset.val);
      wrap.querySelectorAll('button').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      renderLaptopCatalog();
    });
  });
}

let laptopBrandSelectBuilt = false;
function renderLaptopFilterPanel() {
  renderLaptopFilterButtonGroup('laptopBrandGroup', laptopDistinctValues(p => p.brand), () => LaptopFilters.brand, v => { LaptopFilters.brand = v; });
  renderLaptopFilterButtonGroup('laptopCpuBrandGroup', laptopDistinctValues(p => laptopCpuBrandOf(p)), () => LaptopFilters.cpuBrand, v => { LaptopFilters.cpuBrand = v; });
  renderLaptopFilterButtonGroup('laptopRamGroup', laptopDistinctValues(p => p.ramGB), () => LaptopFilters.ram, v => { LaptopFilters.ram = v; });
  renderLaptopFilterButtonGroup('laptopSsdGroup', laptopDistinctValues(p => p.ssdGB), () => LaptopFilters.ssd, v => { LaptopFilters.ssd = v; });
  renderLaptopFilterButtonGroup('laptopGpuGroup', laptopDistinctValues(p => p.gpu), () => LaptopFilters.gpu, v => { LaptopFilters.gpu = v; });
  renderLaptopFilterButtonGroup('laptopUsageGroup', laptopDistinctValues(p => p.usage), () => LaptopFilters.usage, v => { LaptopFilters.usage = v; });
  renderLaptopFilterButtonGroup('laptopCpuTypeGroup', laptopDistinctValues(p => laptopCpuTypeOf(p)), () => LaptopFilters.cpuType, v => { LaptopFilters.cpuType = v; });
  renderLaptopFilterButtonGroup('laptopCpuGenGroup', laptopDistinctValues(p => p.cpuGen), () => LaptopFilters.cpuGen, v => { LaptopFilters.cpuGen = v; });
  renderLaptopFilterButtonGroup('laptopGpuVramGroup', laptopDistinctValues(p => p.gpuVramGB), () => LaptopFilters.gpuVram, v => { LaptopFilters.gpuVram = v; });
  renderLaptopFilterButtonGroup('laptopGpuTgpGroup', laptopDistinctValues(p => p.gpuTgpW), () => LaptopFilters.gpuTgp, v => { LaptopFilters.gpuTgp = v; });
  renderLaptopFilterButtonGroup('laptopHzGroup', laptopDistinctValues(p => p.hz), () => LaptopFilters.hz, v => { LaptopFilters.hz = v; });

  // "Bana Laptop Bul" formundaki Marka Tercihi de GERÇEK katalog
  // markalarından dolduruluyor (uydurma marka listesi değil). Sadece bir
  // kez kuruluyor ki kullanıcı formu doldururken seçimi sıfırlanmasın.
  if (!laptopBrandSelectBuilt) {
    const brandSelect = document.getElementById('lfBrand');
    if (brandSelect) {
      const brands = laptopDistinctValues(p => p.brand);
      brandSelect.innerHTML = '<option value="">Farketmez</option>'
        + brands.map(b => '<option value="' + escapeHtml(b) + '">' + escapeHtml(b) + '</option>').join('');
      laptopBrandSelectBuilt = true;
    }
  }
}

function resetLaptopFilters() {
  LaptopFilters.condition = 'ALL'; LaptopFilters.brand = 'ALL';
  LaptopFilters.priceMin = null; LaptopFilters.priceMax = null;
  LaptopFilters.cpuBrand = 'ALL'; LaptopFilters.cpuType = 'ALL'; LaptopFilters.cpuGen = 'ALL';
  LaptopFilters.ram = 'ALL'; LaptopFilters.ssd = 'ALL';
  LaptopFilters.gpu = 'ALL'; LaptopFilters.gpuVram = 'ALL'; LaptopFilters.gpuTgp = 'ALL';
  LaptopFilters.hz = 'ALL'; LaptopFilters.usage = 'ALL';

  const priceMinEl = document.getElementById('laptopPriceMinInput');
  const priceMaxEl = document.getElementById('laptopPriceMaxInput');
  if (priceMinEl) priceMinEl.value = '';
  if (priceMaxEl) priceMaxEl.value = '';

  document.querySelectorAll('#laptopConditionGroup button').forEach(x => x.classList.remove('active'));
  const condAll = document.querySelector('#laptopConditionGroup button[data-condition="ALL"]');
  if (condAll) condAll.classList.add('active');

  ['laptopBrandGroup', 'laptopCpuBrandGroup', 'laptopCpuTypeGroup', 'laptopCpuGenGroup', 'laptopRamGroup',
    'laptopSsdGroup', 'laptopGpuGroup', 'laptopGpuVramGroup', 'laptopGpuTgpGroup', 'laptopHzGroup', 'laptopUsageGroup'
  ].forEach(id => {
    const wrap = document.getElementById(id);
    if (!wrap) return;
    wrap.querySelectorAll('button').forEach(x => x.classList.remove('active'));
    const allBtn = wrap.querySelector('button[data-val="ALL"]');
    if (allBtn) allBtn.classList.add('active');
  });

  renderLaptopCatalog();
}

// Filtre sonucu boş olduğunda ("hazırlanıyor" DEĞİL, gerçek bir katalog
// varken filtre/arama hiçbir şeyle eşleşmediğinde) skeleton GÖSTERİLMEZ -
// doğrudan bu empty-state'e geçilir, kullanıcı filtreleri tek tıkla
// temizleyebilir.
function renderLaptopFilteredEmptyState(soldMatches) {
  const el = getLaptopGridEl();
  if (!el) return;
  setLaptopGridAriaBusy(false);
  el.innerHTML = '<div class="laptop-empty">Aradığınız kriterlere uygun stokta laptop bulunamadı.'
    + (soldMatches ? ' Eşleşen ' + soldMatches + ' satılan model aşağıda, "Satılan Modeller" bölümünde.' : '')
    + '<br><br><button type="button" class="laptop-adv-clear" data-action="laptop-reset" style="width:auto;display:inline-block;padding:10px 18px;">Filtreleri Temizle</button></div>';
}

// Sheet değerleri bazen birimiyle gelir ("512 GB NVMe", "144 Hz", "140W"),
// bazen yalın ("16"). Birim yalnızca eksikse eklenir; "-" boş sayılır.
// Böylece "512 GB NVMe GB" / "60 Hz Hz" gibi tekrarlar oluşmaz.
function laptopUnit(value, unit) {
  const v = String(value == null ? '' : value).trim();
  if (!v || v === '-') return '';
  const hasUnit = unit === 'GB' ? /\d\s*(GB|TB)\b/i : new RegExp('\\d\\s*' + unit + '\\b', 'i');
  return hasUnit.test(v) ? v : v + ' ' + unit;
}

function laptopCardMarkup(p) {
  const idx = LaptopStore.products.indexOf(p);
  const title = [p.brand, p.model].filter(Boolean).join(' ') || 'Laptop';
  const img = laptopProductImageOrFallback(p);
  const sold = isLaptopSold(p);
  // OKUNABILIRLIK DUZELTMESI: emoji daireler (🟢/🔴) solid renkli zemin
  // üzerinde gereksiz/karisik duruyordu - "●" isareti + BUYUK HARF metin
  // (istenen mockup ile birebir) kullanildi.
  const badge = p.stock === 'IN' ? '<span class="laptop-card-badge in">● STOKTA</span>'
    : p.stock === 'ASK' ? '<span class="laptop-card-badge ask">Sorunuz</span>'
    : '<span class="laptop-card-badge out">● SATILDI</span>';
  const tagSpans = [];
  // REDESIGN FİNAL: tek ana rozet (öncelik Fırsat > Yeni Gelen), emojisiz.
  // Satılan modelde "Fırsat"/"Yeni Gelen" gösterilmez (alınabilir izlenimi vermesin).
  if (!sold && p.deal) tagSpans.push('<span class="laptop-card-tag">Fırsat</span>');
  else if (!sold && p.newArrival) tagSpans.push('<span class="laptop-card-tag">Yeni Gelen</span>');
  const tag = tagSpans.length ? '<div class="laptop-card-tags">' + tagSpans.join('') + '</div>' : '';
  // Satılan modelde fiyat gösterilmez: güncel fiyat değil, geçmiş satış
  // fiyatı olduğu da veride belirtilmiyor (uydurma yorum yok).
  const priceMarkup = sold
    ? '<span class="laptop-card-sold-note">Satıldı · benzerini sorun</span>'
    : p.price === null
    ? '<span class="laptop-card-price ask">WhatsApp\'tan Sor</span>'
    : '<span class="laptop-card-price">' + fmt(p.price) + ' <em>TL</em></span>';
  const condText = p.condition === 'NEW' ? 'Sıfır' : p.condition === 'USED' ? '2. El' : '';
  // GORSEL DUZELTME: "2. El"/"Sıfır" artık kart görselinin SOL ÜSTÜNDE,
  // stok etiketinin AYNI dikey sarmalayıcı (.laptop-card-left-badges)
  // içindeki İLK öğesi olarak gösteriliyor - stok etiketi bu yüzden HER
  // ZAMAN hemen altında, üst üste binme yapısal olarak mümkün değil.
  const condBadge = condText ? '<span class="laptop-card-tag">' + escapeHtml(condText) + '</span>' : '';
  const leftBadges = '<div class="laptop-card-left-badges">' + condBadge + badge + '</div>';
  const ram = laptopUnit(p.ramGB, 'GB');
  const ssd = laptopUnit(p.ssdGB, 'GB');
  const ssdText = ssd && (/ssd|nvme|hdd|emmc/i.test(ssd) ? ssd : ssd + ' SSD');
  const memText = [ram && (ram + ' RAM'), ssdText].filter(Boolean).join(' · ');
  const screenText = [p.screen, laptopUnit(p.hz, 'Hz')].filter(Boolean).join(' · ');
  const specsText = [condText, p.cpu, memText, p.gpu, screenText].filter(Boolean).slice(0, 4).join(' • ');

  // ERİŞİLEBİLİRLİK: kartın tamamı fareyle tıklanır (grid click dinleyicisi);
  // klavye/ekran okuyucu için gerçek düğme model adıdır (role="button" kart YOK).
  return '<article class="laptop-card' + (sold ? ' laptop-card--sold' : '') + '" data-laptop-index="' + idx + '">'
    + '<div class="laptop-card-visual">' + tag + leftBadges
    + '<img ' + laptopStageImgAttrs(img, 'sm') + ' alt="' + escapeHtml(title) + (sold ? ' (satıldı)' : '') + '" loading="lazy" decoding="async">'
    + '</div>'
    + '<div class="laptop-card-body">'
    + '<div class="laptop-card-brand">' + escapeHtml(p.brand || '') + '</div>'
    + '<div class="laptop-card-model">' + (p.brand && p.model
      // Ürün sayfası yalnız marka + modeli olan laptop için üretilir (generate-product-pages.js).
      ? '<a class="card-open" href="/laptop/' + laptopSlugOf(p) + '/" aria-label="' + escapeHtml(title) + ' ürününü görüntüle">' + escapeHtml(p.model) + '</a>'
      : '<button type="button" class="card-open" aria-label="' + escapeHtml(title) + ' ürününü görüntüle">' + escapeHtml(p.model || title) + '</button>') + '</div>'
    + (specsText ? '<div class="laptop-card-specs">' + escapeHtml(specsText) + '</div>' : '')
    + '<div class="laptop-card-bottom">' + priceMarkup + taksitCardLine(p.price, !sold, p.taksitPrice) + '</div>'
    + '</div></article>';
}

let laptopChunks = null;   // parçalı yükleme (createChunkedGrid), ilk çizimde kurulur

function renderLaptopCatalog() {
  const el = getLaptopGridEl();
  if (!el) return;

  if (!LaptopStore.products.length) {
    setLaptopGridAriaBusy(false);
    renderLaptopEmptyState('Laptop kataloğu hazırlanıyor, çok yakında burada olacak.');
    const emptyCountEl = document.getElementById('laptopCount');
    if (emptyCountEl) emptyCountEl.textContent = '0 laptop listeleniyor';
    return;
  }

  let filtered = applyLaptopFilters(LaptopStore.products);

  if (laptopQ) {
    filtered.forEach(p => { p._score = laptopSearchScore(p, laptopQ); });
    filtered = filtered.filter(p => p._score > 0).sort((a, b) => b._score - a._score);
  }

  // YENİ ÜRÜN ÖNCE: Sheet'e her yeni laptop en alta eklenir; bu yüzden
  // tablodaki sıra (LaptopStore.products indeksi) büyüdükçe ürün yenidir.
  // "Önerilen" sıralamada (arama yokken) en son eklenen en üstte görünür;
  // diğer sıralamalarda eşit kalanlar da yeniden eskiye dizilir.
  const laptopRecency = p => LaptopStore.products.indexOf(p);
  const newerFirst = (x, y) => laptopRecency(y) - laptopRecency(x);
  if (laptopSort === 'low') filtered.sort((x, y) => ((x.price === null ? Infinity : x.price) - (y.price === null ? Infinity : y.price)) || newerFirst(x, y));
  else if (laptopSort === 'high') filtered.sort((x, y) => ((y.price === null ? -Infinity : y.price) - (x.price === null ? -Infinity : x.price)) || newerFirst(x, y));
  else if (laptopSort === 'new') filtered.sort((x, y) => (Number(y.newArrival) - Number(x.newArrival)) || newerFirst(x, y));
  else if (laptopSort === 'deal') filtered.sort((x, y) => (Number(y.deal) - Number(x.deal)) || newerFirst(x, y));
  else if (!laptopQ) filtered.sort(newerFirst);

  // DENETİM 2: aynı filtre/arama/sıralama sonucu stok durumuna göre ikiye
  // ayrılır (veri kopyalanmaz): stoktakiler ana liste, satılanlar ayrı bölüm.
  const active = filtered.filter(p => !isLaptopSold(p));
  const sold = filtered.filter(isLaptopSold);

  const countEl = document.getElementById('laptopCount');
  if (countEl) countEl.textContent = active.length + ' laptop listeleniyor';
  syncFilterUrl();

  setLaptopGridAriaBusy(false);
  renderLaptopSold(sold);

  if (!active.length) {
    renderLaptopFilteredEmptyState(sold.length);
    return;
  }

  laptopChunks = laptopChunks || createChunkedGrid('laptopGrid', 'laptopCatalogMore', 'laptop');
  laptopChunks.renderList(active, laptopCardMarkup, p => LaptopStore.products.indexOf(p));
}

// "Satılan Modeller": ana listeyle aynı kart, aynı parçalı yükleme.
let laptopSoldChunks = null;
function renderLaptopSold(list) {
  const section = document.getElementById('laptopSold');
  const countEl = document.getElementById('laptopSoldCount');
  if (!section) return;
  if (countEl) countEl.textContent = list.length ? '(' + list.length + ')' : '';
  if (!list.length) {
    section.hidden = true;
    if (laptopSoldChunks) { document.getElementById('laptopSoldGrid').textContent = ''; }
    return;
  }
  section.hidden = false;
  laptopSoldChunks = laptopSoldChunks || createChunkedGrid('laptopSoldGrid', 'laptopSoldMore', 'model');
  laptopSoldChunks.renderList(list, laptopCardMarkup, p => LaptopStore.products.indexOf(p));
}

// --- Laptop modalı: telefonun #modal / renderProductModal() /
// openProduct() / closeProduct() sisteminden TAMAMEN AYRI. ---
let currentLaptopModalProduct = null;
let laptopLastFocusedTrigger = null;

function setLaptopModalRow(key, val) {
  const tr = document.getElementById('tr-lm-' + key);
  const cell = document.getElementById('lmf' + key);
  if (!tr || !cell) return;
  if (val && String(val).trim()) { tr.style.display = ''; cell.textContent = val; }
  else { tr.style.display = 'none'; }
}

function restoreLaptopFocus() {
  if (laptopLastFocusedTrigger && typeof laptopLastFocusedTrigger.focus === 'function') {
    try { laptopLastFocusedTrigger.focus(); } catch (e) {}
  }
  laptopLastFocusedTrigger = null;
}

function anyLaptopOverlayOpen() { return anyOverlayOpen(); }

// Çoklu görsel mimarisi. Gerçek Public Sheet ALTI ayrı "Fotoğraf 1"..
// "Fotoğraf 6" sütunu içeriyor (img..img6) - ürüne göre 0-6 arası dolu
// olabilir, boş olanlar atlanır. Görsel yoksa fallback'li tek elemanlı
// bir dizi döner.
function laptopImagesOf(p) {
  const seen = Object.create(null);
  const list = [];
  function pushIfValid(u) {
    const v = u && String(u).trim();
    if (v && !seen[v]) { seen[v] = true; list.push(v); }
  }
  if (p) {
    pushIfValid(p.poster);                 // afiş varsa galerinin ilk görseli
    if (Array.isArray(p.images)) p.images.forEach(pushIfValid);
    pushIfValid(p.img);
    pushIfValid(p.img2);
    pushIfValid(p.img3);
    pushIfValid(p.img4);
    pushIfValid(p.img5);
    pushIfValid(p.img6);
  }
  if (!list.length) list.push(LAPTOP_FALLBACK_IMAGE);
  return list;
}

let laptopGalleryImages = [];
let laptopGalleryIndex = 0;

// Ana görseli ve aktif küçük-resim vurgusunu günceller. Yeni DOM
// oluşturmaz (thumbnail'ler zaten renderLaptopGallery() tarafından
// yazılmıştır) - bu yüzden tıklama/swipe sonrası güvenle çağrılabilir.
function setLaptopGalleryImage(idx) {
  if (!laptopGalleryImages.length) return;
  const n = laptopGalleryImages.length;
  laptopGalleryIndex = ((idx % n) + n) % n;
  // FAZ 5 DÜZELTME: img.onerror = fn ATANMIYOR - görsel hataları TEK,
  // delegated 'error' listener (bindLaptopStaticEventListeners) üzerinden
  // yönetiliyor.
  const mainImg = document.getElementById('lmi');
  if (mainImg) setLaptopStageImg(mainImg, laptopGalleryImages[laptopGalleryIndex], 'lg');
  const thumbsWrap = document.getElementById('laptopGalleryThumbs');
  if (thumbsWrap) {
    Array.prototype.forEach.call(thumbsWrap.children, function (thumbEl, i) {
      thumbEl.classList.toggle('active', i === laptopGalleryIndex);
    });
  }
}

// Modal açılırken galeriyi kurar: ana görsel + (varsa 2+) küçük resim
// şeridi. Güvenli DOM API'leri (createElement/textContent/setAttribute)
// kullanılır, kullanıcı/Sheet verisinden gelen içerik innerHTML ile
// yazılmaz.
function renderLaptopGallery(p) {
  laptopGalleryImages = laptopImagesOf(p);
  laptopGalleryIndex = 0;

  const mainImg = document.getElementById('lmi');
  if (mainImg) {
    setLaptopStageImg(mainImg, laptopGalleryImages[0], 'lg');
    mainImg.alt = [p.brand, p.model].filter(Boolean).join(' ') || 'Laptop';
  }

  // GORSEL DUZELTME: sol/sag oklar - tıpkı thumbnail seridi gibi, 2'den az
  // görselde tamamen gizlenir (hidden attribute), aksi halde görünür.
  const prevBtn = document.getElementById('laptopGalleryPrevBtn');
  const nextBtn = document.getElementById('laptopGalleryNextBtn');
  const showArrows = laptopGalleryImages.length >= 2;
  if (prevBtn) prevBtn.hidden = !showArrows;
  if (nextBtn) nextBtn.hidden = !showArrows;

  const thumbsWrap = document.getElementById('laptopGalleryThumbs');
  if (!thumbsWrap) return;
  thumbsWrap.textContent = '';
  if (laptopGalleryImages.length < 2) {
    thumbsWrap.style.display = 'none';
    return;
  }
  thumbsWrap.style.display = '';
  laptopGalleryImages.forEach(function (url, i) {
    const thumb = document.createElement('button');
    thumb.type = 'button';
    thumb.className = 'laptop-gallery-thumb' + (i === 0 ? ' active' : '');
    thumb.setAttribute('data-laptop-gallery-idx', String(i));
    thumb.setAttribute('aria-label', 'Görsel ' + (i + 1));
    const thumbImg = document.createElement('img');
    thumbImg.loading = 'lazy';
    thumbImg.decoding = 'async';
    thumbImg.alt = '';
    setLaptopStageImg(thumbImg, url, 'sm');
    thumb.appendChild(thumbImg);
    thumbsWrap.appendChild(thumb);
  });
}

// Modal rozeti - kartla (laptopCardMarkup) aynı alanlar (deal/newArrival)
// ve aynı öncelik; ekstra renk/animasyon yok, sadece var(--laptop-gold).
function renderLaptopModalBadges(p) {
  const wrap = document.getElementById('laptopModalBadges');
  if (!wrap) return;
  wrap.textContent = '';
  if (!p || isLaptopSold(p)) return;      // satılan modelde Fırsat/Yeni Gelen yok
  // REDESIGN FİNAL: kartla aynı — tek rozet (Fırsat > Yeni Gelen), emojisiz.
  const label = p.deal ? 'Fırsat' : (p.newArrival ? 'Yeni Gelen' : '');
  if (label) {
    const badge = document.createElement('span');
    badge.className = 'laptop-modal-badge';
    badge.textContent = label;
    wrap.appendChild(badge);
  }
}

// DENETİM 2026-10-03 — İKİNCİ EL ÖZETİ: Sheet'te DOLU olan kozmetik, pil,
// garanti, kutu, fatura ve adaptör değerleri aynen (yorum/tahmin eklenmeden)
// tek bakışta. Sıfır üründe ya da hiçbir alan dolu değilse gösterilmez.
function renderLaptopUsedSummary(p) {
  const box = document.getElementById('laptopUsedSummary');
  const list = document.getElementById('laptopUsedSummaryList');
  if (!box || !list) return;
  list.textContent = '';
  const items = p.condition !== 'USED' ? [] : [
    ['Kozmetik', p.cosmetic], ['Pil', p.batteryHealth], ['Garanti', p.warranty],
    ['Kutu', p.box], ['Fatura', p.invoice], ['Adaptör', p.adapter]
  ].filter(([, v]) => v && String(v).trim() && String(v).trim() !== '-');
  items.forEach(([label, value]) => {
    const li = document.createElement('li');
    const k = document.createElement('span');
    k.textContent = label + ': ';
    li.appendChild(k);
    li.appendChild(document.createTextNode(String(value).trim()));
    list.appendChild(li);
  });
  // MİX GSM takas yapmaz: ikinci el laptopta alıcı bunu ürün penceresinde net görsün.
  if (p.condition === 'USED') {
    const li = document.createElement('li');
    li.textContent = 'Takas seçeneğimiz yoktur.';
    list.appendChild(li);
  }
  box.hidden = !list.children.length;
}

function renderLaptopModal(p) {
  currentLaptopModalProduct = p;
  renderLaptopGallery(p);
  renderLaptopModalBadges(p);

  const brandEl = document.getElementById('lmb');
  const nameEl = document.getElementById('lmn');
  if (brandEl) brandEl.textContent = p.brand || '';
  if (nameEl) nameEl.textContent = p.model || '';

  const sold = isLaptopSold(p);
  const priceEl = document.getElementById('lmp');
  if (priceEl) {
    // Satılan modelde fiyat yerine durum: güncel ya da geçmiş fiyat gibi okunmasın.
    priceEl.textContent = sold ? 'Bu model satıldı' : p.price === null ? "WhatsApp'tan Fiyat Sorunuz" : fmt(p.price) + ' TL';
    priceEl.classList.toggle('is-sold', sold);
  }

  const stockWarn = document.getElementById('laptopOutOfStockWarn');
  if (stockWarn) stockWarn.style.display = sold ? 'block' : 'none';
  if (sold) renderCtaSold('lmcp'); else renderCtaPrice('lmcp', p.price, p.stock);
  renderTaksitBox('lmTaksit', p.price, !sold, p.taksitPrice);
  const waBtn = document.getElementById('laptopModalWaBtn');
  if (waBtn && waBtn.lastChild) waBtn.lastChild.nodeValue = sold ? ' Benzerini Sor' : " WhatsApp'tan Sor";
  renderLaptopUsedSummary(p);

  setLaptopModalRow('condition', p.condition === 'NEW' ? 'Sıfır' : p.condition === 'USED' ? '2. El' : '');
  setLaptopModalRow('cpu', p.cpu);
  setLaptopModalRow('cpugen', p.cpuGen);
  setLaptopModalRow('ram', laptopUnit(p.ramGB, 'GB'));
  setLaptopModalRow('ramtype', p.ramType);
  setLaptopModalRow('ssd', laptopUnit(p.ssdGB, 'GB'));
  setLaptopModalRow('gpu', p.gpu);
  setLaptopModalRow('vram', laptopUnit(p.gpuVramGB, 'GB'));
  setLaptopModalRow('tgp', laptopUnit(p.gpuTgpW, 'W'));
  setLaptopModalRow('screen', [p.screen, laptopUnit(p.hz, 'Hz')].filter(Boolean).join(' · '));
  setLaptopModalRow('kb', p.kbLight);
  setLaptopModalRow('cosmetic', p.cosmetic);
  setLaptopModalRow('battery', p.batteryHealth);
  setLaptopModalRow('warranty', p.warranty);
  setLaptopModalRow('box', p.box);
  setLaptopModalRow('invoice', p.invoice);
  setLaptopModalRow('adapter', p.adapter);
  setLaptopModalRow('ramup', p.ramUpgrade);
  setLaptopModalRow('m2', p.m2Slot);
  setLaptopModalRow('usage', p.usage);

  const descEl = document.getElementById('lmDescription');
  if (descEl) descEl.textContent = p.description || '';

  const modal = document.getElementById('laptopModal');
  if (!modal) return;
  if (!modal.contains(document.activeElement)) laptopLastFocusedTrigger = document.activeElement;
  modal.classList.add('open');
  lockBodyScroll();
  const closeBtn = document.getElementById('laptopModalCloseBtn');
  if (closeBtn) focusAfterPaint(closeBtn);
}

function openLaptopProduct(i) {
  const p = LaptopStore.products[i];
  if (!p) return;
  const modal = document.getElementById('laptopModal');
  const alreadyOpen = !!(modal && modal.classList.contains('open')) && location.hash.startsWith('#laptop/');
  if (alreadyOpen) renderLaptopModal(p);
  else productOpenTransition('lmi', () => renderLaptopModal(p));
  recordRecentView('l', p);
  try {
    const newUrl = location.pathname + location.search + '#laptop/' + laptopSlugOf(p);
    enterProductHistory({ laptopSlug: laptopSlugOf(p) }, newUrl, alreadyOpen);
  } catch (e) {}
}

// GÜVENLİK/TEKNİK DÜZELTME: kart HTML'inde artık inline onclick YOK -
// data-laptop-index sadece GÜVENLİ bir sayısal index taşır (kullanıcı
// verisi değil, LaptopStore.products.indexOf() sonucu). Gerçek açma
// işlemi her zaman openLaptopProduct(i) üzerinden, index doğrulanarak
// yapılır.
function openLaptopProductFromCard(cardEl) {
  if (!cardEl) return;
  const idx = parseInt(cardEl.dataset.laptopIndex, 10);
  if (Number.isFinite(idx)) openLaptopProduct(idx);
}

function closeLaptopProduct() {
  productOpenSeq++;   // bekleyen açılış geçişi varsa iptal
  const modal = document.getElementById('laptopModal');
  const wasOpen = !!(modal && modal.classList.contains('open'));
  if (modal) modal.classList.remove('open');
  unlockBodyScrollIfIdle();
  if (wasOpen) leaveProductHistory('#laptop/');
  restoreLaptopFocus();
}

function maybeOpenLaptopFromHash() {
  const hashMatch = location.hash.match(/^#laptop\/(.+)$/);
  if (!hashMatch) return;
  const idx = findLaptopBySlug(safeDecodeSlug(hashMatch[1]));
  if (idx > -1) renderLaptopModal(LaptopStore.products[idx]);
}

window.addEventListener('popstate', () => {
  const hashMatch = location.hash.match(/^#laptop\/(.+)$/);
  if (hashMatch) {
    // Laptop penceresi #laptop-section İÇİNDE: bölüm gizliyse (telefona
    // geçilmişse) önce görünür yapılır, yoksa pencere görünmez açılırdı.
    if (activateStorefrontFn) activateStorefrontFn('laptop');
    if (LaptopStore.products.length) {
      const idx = findLaptopBySlug(safeDecodeSlug(hashMatch[1]));
      if (idx > -1) { renderLaptopModal(LaptopStore.products[idx]); return; }
    }
  }
  const modal = document.getElementById('laptopModal');
  if (modal && modal.classList.contains('open')) {
    modal.classList.remove('open');
    unlockBodyScrollIfIdle();
    restoreLaptopFocus();
  }
});

// --- Mobil filtre drawer ---
function openLaptopFilterDrawer() {
  laptopLastFocusedTrigger = document.activeElement;
  const panel = document.getElementById('laptopFilterPanel');
  const backdrop = document.getElementById('laptopFilterBackdrop');
  if (panel) panel.classList.add('open');
  if (backdrop) backdrop.classList.add('open');
  lockBodyScroll();
  const closeBtn = document.getElementById('laptopFilterCloseBtn');
  if (closeBtn) focusAfterPaint(closeBtn);
}
function closeLaptopFilterDrawer() {
  const panel = document.getElementById('laptopFilterPanel');
  const backdrop = document.getElementById('laptopFilterBackdrop');
  if (!panel || !panel.classList.contains('open')) return;
  panel.classList.remove('open');
  if (backdrop) backdrop.classList.remove('open');
  unlockBodyScrollIfIdle();
  restoreLaptopFocus();
}

// DENETİM 2026-10-03: çekmece mobilde (<=900px) açıkken ekran genişlerse
// (döndürme / pencere büyütme) panel masaüstü yan sütununa döner; "open"
// sınıfı ve gövde kaydırma kilidi geride kalmasın.
(function closeDrawersOnDesktop() {
  if (!window.matchMedia) return;
  const mq = window.matchMedia('(max-width: 900px)');
  const onChange = () => { if (!mq.matches) { closeFilterDrawer(); closeLaptopFilterDrawer(); } };
  if (mq.addEventListener) mq.addEventListener('change', onChange);
  else if (mq.addListener) mq.addListener(onChange);
})();

// --- WhatsApp: dinamik mesaj, mobil wa.me / masaüstü web.whatsapp.com,
// window.open KULLANILMAZ (Faz 4/6 kuralı). ---
function buildLaptopWaMessage(p) {
  // Yalnız katalogda DOLU olan alanlar eklenir; salt sayıysa birim yazılır.
  const unit = (v, suffix) => { const t = String(v || '').trim(); return !t ? '' : /^\d+$/.test(t) ? t + ' GB' + suffix : t; };
  const name = [p.brand, p.model].filter(Boolean).join(' ');
  const variant = [unit(p.ramGB, ' RAM'), unit(p.ssdGB, ' SSD')].filter(Boolean).join(' / ');
  const code = String(p.id || '').trim();
  return productWhatsappText(name + (variant ? ' - ' + variant : '') + (code ? ' (Ürün kodu: ' + code + ')' : ''));
}
// Satılan model için yanlış vaat içermeyen mesaj: stoktaki benzerini sorar.
// Numara/hedef aynı (navigateToLaptopWhatsapp).
function buildLaptopSoldWaMessage(p) {
  const name = [p.brand, p.model].filter(Boolean).join(' ');
  const code = String(p.id || '').trim();
  return `Merhaba İsa Bey, sitede satıldı olarak görünen ${(name + (code ? ' (Ürün kodu: ' + code + ')' : '')).replace(/\s+/g, ' ').trim()} modeline benzer, stokta olan bir laptop var mı?`;
}
function isMobileDevice() {
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
}
function navigateToLaptopWhatsapp(message) {
  const text = encodeURIComponent(message);
  const url = isMobileDevice()
    ? 'https://wa.me/905424818255?text=' + text
    : 'https://web.whatsapp.com/send?phone=905424818255&text=' + text;
  window.location.href = url;
}

// --- Odak hapsi + Escape: laptop pencereleri de telefon pencereleriyle AYNI
// ortak yöneticide (initDialogA11y). İki ayrı keydown dinleyicisi, iki pencere
// üst üste açıkken odağı iki kez taşıyor ve Escape ile ikisini birden
// kapatıyordu. ---

// --- "Bana Laptop Bul" formu: sessionStorage taslağı (versioned key),
// validasyon, 3sn buton cooldown (WhatsApp yönlendirmesini GECİKTİRMEZ),
// dinamik WhatsApp mesajı. ---
const LAPTOP_FORM_DRAFT_KEY = 'mixgsm-laptop-form-draft-v1';
// DENETİM 2026-10-03: WhatsApp numarası alanı kaldırıldı (mesaj zaten
// müşterinin kendi WhatsApp'ından gider); eski taslaktaki numara geri yüklenmez.
const LAPTOP_FORM_FIELD_IDS = ['lfBudget', 'lfUsage', 'lfCondition', 'lfName', 'lfScreen', 'lfPriority', 'lfBrand', 'lfNote'];

function saveLaptopFormDraft() {
  try {
    const draft = {};
    LAPTOP_FORM_FIELD_IDS.forEach(id => {
      const el = document.getElementById(id);
      if (el) draft[id] = el.value;
    });
    sessionStorage.setItem(LAPTOP_FORM_DRAFT_KEY, JSON.stringify(draft));
  } catch (e) { /* sessionStorage yok/dolu/gizli mod - sessizce yoksay */ }
}
function restoreLaptopFormDraft() {
  try {
    const raw = sessionStorage.getItem(LAPTOP_FORM_DRAFT_KEY);
    if (!raw) return;
    const draft = JSON.parse(raw);
    LAPTOP_FORM_FIELD_IDS.forEach(id => {
      const el = document.getElementById(id);
      if (el && typeof draft[id] === 'string') el.value = draft[id];
    });
  } catch (e) { /* bozuk taslak - yoksay */ }
}
function clearLaptopFormDraft() {
  try { sessionStorage.removeItem(LAPTOP_FORM_DRAFT_KEY); } catch (e) {}
}

function openLaptopFinder() {
  laptopLastFocusedTrigger = document.activeElement;
  restoreLaptopFormDraft();
  updateLaptopFormPreview();
  const modal = document.getElementById('laptopFinderModal');
  if (!modal) return;
  modal.classList.add('open');
  lockBodyScroll();
  const firstField = document.getElementById('lfBudget');
  if (firstField) focusAfterPaint(firstField);
}
function closeLaptopFinder() {
  const modal = document.getElementById('laptopFinderModal');
  if (modal) modal.classList.remove('open');
  unlockBodyScrollIfIdle();
  restoreLaptopFocus();
}

const LAPTOP_FORM_MAX_BUDGET = 2000000;

function parseLaptopBudget(value) {
  const n = Number(String(value || '').trim());
  return Number.isFinite(n) && n >= 1 && n <= LAPTOP_FORM_MAX_BUDGET ? Math.round(n) : null;
}

function validateLaptopFinderForm() {
  let valid = true;
  const checks = [
    ['lfBudget', v => parseLaptopBudget(v) !== null, 'lfBudgetError', 'Lütfen geçerli bir bütçe girin.'],
    ['lfUsage', v => v.trim() !== '', 'lfUsageError', 'Lütfen kullanım amacını seçin.']
  ];
  checks.forEach(check => {
    const id = check[0], test = check[1], errId = check[2], msg = check[3];
    const el = document.getElementById(id);
    const errEl = document.getElementById(errId);
    const row = el ? el.closest('.laptop-form-row') : null;
    const ok = el ? test(el.value) : false;
    if (!ok) {
      valid = false;
      if (row) row.classList.add('invalid');
      if (errEl) errEl.textContent = msg;
      if (el) { el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', errId); }
    } else {
      if (row) row.classList.remove('invalid');
      if (errEl) errEl.textContent = '';
      if (el) { el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby'); }
    }
  });
  if (!valid) {
    const firstBad = document.querySelector('#laptopFinderForm [aria-invalid="true"]');
    if (firstBad) firstBad.focus();
  }
  return valid;
}

function buildLaptopFinderWaMessage(data) {
  const lines = [
    'Merhaba MİX GSM, "Bana Laptop Bul" formunu doldurdum:',
    'Bütçe: ' + (data.budget ? fmt(data.budget) + ' TL' : '—'),
    'Kullanım Amacı: ' + (data.usage || '—')
  ];
  if (data.condition) lines.push('Durum Tercihi: ' + data.condition);
  if (data.name) lines.push('Adım: ' + data.name);
  if (data.screen) lines.push('Ekran Boyutu: ' + data.screen);
  if (data.priority) lines.push('Öncelik: ' + data.priority);
  if (data.brand) lines.push('Marka Tercihi: ' + data.brand);
  if (data.note) lines.push('Not: ' + data.note);
  return lines.join('\n');
}

function collectLaptopFormData() {
  const val = id => { const el = document.getElementById(id); return el ? el.value : ''; };
  return {
    budget: parseLaptopBudget(val('lfBudget')),
    usage: val('lfUsage'),
    condition: val('lfCondition'),
    name: val('lfName').trim().replace(/\s+/g, ' ').slice(0, 60),
    screen: val('lfScreen'),
    priority: val('lfPriority'),
    brand: val('lfBrand'),
    note: val('lfNote').trim().slice(0, 400)
  };
}

// Gönderim öncesi önizleme: WhatsApp'a aktarılacak metnin AYNISI.
function updateLaptopFormPreview() {
  const pre = document.getElementById('lfPreview');
  const data = collectLaptopFormData();
  if (pre) pre.textContent = buildLaptopFinderWaMessage(data);
  renderLaptopFormMatches(data);
}

// DENETİM 2026-10-03 — ÖNERİ GEREKÇESİ: katalogdaki stoktaki laptoplardan
// bütçeye (ve seçildiyse durum / kullanım amacına) UYANLAR, doğrulanabilir
// kısa gerekçeleriyle. Performans/pil süresi gibi veride olmayan iddia YOK.
const LAPTOP_FORM_USAGE_MAP = { 'Oyun': ['Gaming'], 'Ofis / Günlük Kullanım': ['İş / Ofis', 'Günlük'], 'Öğrenci': ['Öğrenci'] };
function laptopFormMatches(data, list) {
  if (!data.budget) return [];
  const wantCond = data.condition === 'Sıfır' ? 'NEW' : data.condition === '2. El' ? 'USED' : '';
  const usageVals = LAPTOP_FORM_USAGE_MAP[data.usage] || null;
  return (list || []).filter(p => p.stock === 'IN' && p.price !== null && p.price <= data.budget
      && (!wantCond || p.condition === wantCond)
      && (!usageVals || usageVals.includes(String(p.usage || '').trim()))
      && (!data.brand || p.brand === data.brand))
    .sort((a, b) => b.price - a.price)              // bütçeye en yakın olan önce
    .slice(0, 3)
    .map(p => {
      const why = [`Bütçene uyuyor (${fmt(p.price)} TL)`];
      if (usageVals) why.push(`Kullanım amacı: ${p.usage}`);
      if (wantCond) why.push(`Durum: ${p.condition === 'NEW' ? 'Sıfır' : '2. El'}`);
      if (data.brand) why.push(`Marka tercihin: ${p.brand}`);
      const ram = laptopUnit(p.ramGB, 'GB');
      if (ram) why.push(`RAM: ${ram}`);
      return { p, why };
    });
}
function renderLaptopFormMatches(data) {
  const box = document.getElementById('lfMatches');
  if (!box) return;
  const matches = laptopFormMatches(data, LaptopStore.products);
  box.textContent = '';
  if (!matches.length) { box.hidden = true; return; }
  const h = document.createElement('h3');
  h.textContent = 'Katalogda şu an uygun olanlar';
  box.appendChild(h);
  matches.forEach(({ p, why }) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'laptop-match';
    b.dataset.laptopIndex = String(LaptopStore.products.indexOf(p));
    const t = document.createElement('strong');
    t.textContent = [p.brand, p.model].filter(Boolean).join(' ');
    const w = document.createElement('span');
    w.textContent = why.join(' · ');
    b.appendChild(t); b.appendChild(w);
    box.appendChild(b);
  });
  box.hidden = false;
}

const LAPTOP_FORM_COOLDOWN_MS = 3000;

function handleLaptopFinderSubmit(e) {
  e.preventDefault();
  if (!validateLaptopFinderForm()) return;

  const data = collectLaptopFormData();

  // KURAL: cooldown SADECE gönder butonunu geçici olarak devre dışı
  // bırakır (çift gönderimi önlemek için) - WhatsApp yönlendirmesini
  // ASLA geciktirmez; navigasyon hemen aşağıda, senkron olarak yapılıyor.
  const submitBtn = document.getElementById('laptopFinderSubmitBtn');
  if (submitBtn) {
    submitBtn.disabled = true;
    const originalText = submitBtn.textContent;
    submitBtn.textContent = 'Gönderiliyor...';
    setTimeout(() => {
      submitBtn.disabled = false;
      submitBtn.textContent = originalText;
    }, LAPTOP_FORM_COOLDOWN_MS);
  }

  clearLaptopFormDraft();
  navigateToLaptopWhatsapp(buildLaptopFinderWaMessage(data));
}

// --- Statik laptop UI elemanlarına event bağlama (telefonun
// bindStaticEventListeners() IIFE'sine PARALEL ama TAMAMEN AYRI bir
// blok - o fonksiyona hiçbir satır eklenmedi/değiştirilmedi). ---
(function bindLaptopStaticEventListeners() {
  // TEKNİK DÜZELTME: laptop kartları artık inline onclick/onkeydown
  // İÇERMİYOR. #laptopGrid HİÇBİR ZAMAN yeniden oluşturulmuyor (sadece
  // .innerHTML'i renderLaptopCatalog() her çağrıldığında değişiyor) -
  // bu yüzden delegation listener'ları burada, script bir kez
  // çalıştığında, TEK SEFER bağlanıyor. renderLaptopCatalog() ne kadar
  // çok çağrılırsa çağrılsın yeni bir listener EKLENMİYOR/register
  // edilmiyor - kartların üstündeki tek, sabit #laptopGrid dinliyor.
  // DENETİM 2: aynı tek dinleyici deseni "Satılan Modeller" ızgarasında da.
  ['laptopGrid', 'laptopSoldGrid'].forEach(gridId => {
  const laptopGridEl = document.getElementById(gridId);
  if (laptopGridEl) {
    laptopGridEl.addEventListener('click', e => {
      const card = e.target.closest('.laptop-card');
      if (card && laptopGridEl.contains(card)) openLaptopProductFromCard(card);
    });
    laptopGridEl.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
      const card = e.target.closest('.laptop-card');
      if (!card || !laptopGridEl.contains(card)) return;
      e.preventDefault();
      openLaptopProductFromCard(card);
    });
  }
  });

  // FAZ 5 DÜZELTME: Laptop görsellerinde (kart, modal ana görsel, galeri
  // thumbnail'leri) HİÇBİR inline onerror="" veya img.onerror = fn ataması
  // YOK. 'error' event'i bubble ETMEZ, bu yüzden document üzerinde CAPTURE
  // fazında (üçüncü parametre true), TEK SEFER bağlanan tek bir delegated
  // listener kullanılıyor - render sayısından bağımsız, yeni görsel DOM'a
  // her eklendiğinde otomatik çalışır, ekstra listener gerekmez. src zaten
  // fallback görseline eşitse tekrar işlenmez (sonsuz döngü koruması).
  document.addEventListener('error', function (e) {
    const t = e.target;
    if (!t || t.tagName !== 'IMG') return;
    if (t.src === LAPTOP_FALLBACK_IMAGE) return;
    const inLaptopCard = t.closest && t.closest('#laptopGrid .laptop-card, #laptopSoldGrid .laptop-card');
    const isModalMainImg = t.id === 'lmi';
    const inGalleryThumbs = t.closest && t.closest('#laptopGalleryThumbs');
    if (inLaptopCard || isModalMainImg || inGalleryThumbs) laptopImageOnError(t);
  }, true);

  // URL'den gelen laptop durumu kontrollere (veri gelmeden önce) yazılır.
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  setVal('laptopQ', laptopQ); setVal('laptopSort', laptopSort);
  setVal('laptopPriceMinInput', LaptopFilters.priceMin === null ? '' : LaptopFilters.priceMin);
  setVal('laptopPriceMaxInput', LaptopFilters.priceMax === null ? '' : LaptopFilters.priceMax);
  document.querySelectorAll('#laptopConditionGroup button').forEach(b => b.classList.toggle('active', b.dataset.condition === LaptopFilters.condition));

  const laptopQInput = document.getElementById('laptopQ');
  if (laptopQInput) {
    let laptopSearchDebounce = null;
    laptopQInput.addEventListener('input', e => {
      laptopQ = e.target.value.trim();
      clearTimeout(laptopSearchDebounce);
      laptopSearchDebounce = setTimeout(renderLaptopCatalog, 300);
    });
  }

  const laptopSortSelect = document.getElementById('laptopSort');
  if (laptopSortSelect) laptopSortSelect.addEventListener('change', e => { laptopSort = e.target.value; renderLaptopCatalog(); });

  document.querySelectorAll('#laptopConditionGroup button').forEach(b => {
    b.addEventListener('click', () => {
      LaptopFilters.condition = b.dataset.condition;
      document.querySelectorAll('#laptopConditionGroup button').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      renderLaptopCatalog();
    });
  });

  const priceMinInput = document.getElementById('laptopPriceMinInput');
  if (priceMinInput) priceMinInput.addEventListener('input', e => {
    const v = e.target.value.trim();
    LaptopFilters.priceMin = v === '' ? null : Math.max(0, parseInt(v, 10) || 0);
    renderLaptopCatalog();
  });
  const priceMaxInput = document.getElementById('laptopPriceMaxInput');
  if (priceMaxInput) priceMaxInput.addEventListener('input', e => {
    const v = e.target.value.trim();
    LaptopFilters.priceMax = v === '' ? null : Math.max(0, parseInt(v, 10) || 0);
    renderLaptopCatalog();
  });

  const clearBtn = document.getElementById('laptopFilterClearBtn');
  if (clearBtn) clearBtn.addEventListener('click', resetLaptopFilters);

  const filterToggleBtn = document.getElementById('laptopFilterToggleBtn');
  if (filterToggleBtn) filterToggleBtn.addEventListener('click', openLaptopFilterDrawer);
  const filterCloseBtn = document.getElementById('laptopFilterCloseBtn');
  if (filterCloseBtn) filterCloseBtn.addEventListener('click', closeLaptopFilterDrawer);
  const filterBackdrop = document.getElementById('laptopFilterBackdrop');
  if (filterBackdrop) filterBackdrop.addEventListener('click', closeLaptopFilterDrawer);

  const modalCloseBtn = document.getElementById('laptopModalCloseBtn');
  if (modalCloseBtn) modalCloseBtn.addEventListener('click', closeLaptopProduct);
  const laptopModalEl = document.getElementById('laptopModal');
  if (laptopModalEl) laptopModalEl.addEventListener('click', e => { if (e.target.id === 'laptopModal') closeLaptopProduct(); });
  const modalWaBtn = document.getElementById('laptopModalWaBtn');
  if (modalWaBtn) modalWaBtn.addEventListener('click', () => {
    const cur = currentLaptopModalProduct;
    if (cur) navigateToLaptopWhatsapp(isLaptopSold(cur) ? buildLaptopSoldWaMessage(cur) : buildLaptopWaMessage(cur));
  });

  const findBtn = document.getElementById('laptopFindBtn');
  if (findBtn) findBtn.addEventListener('click', openLaptopFinder);
  const stockBtn = document.getElementById('laptopStockBtn');
  if (stockBtn) stockBtn.addEventListener('click', () => {
    const target = document.getElementById('laptopCatalogTitle');
    if (target) target.scrollIntoView({ behavior: smoothOrAuto() });
  });
  const finderCloseBtn = document.getElementById('laptopFinderCloseBtn');
  if (finderCloseBtn) finderCloseBtn.addEventListener('click', closeLaptopFinder);
  const finderModalEl = document.getElementById('laptopFinderModal');
  if (finderModalEl) finderModalEl.addEventListener('click', e => { if (e.target.id === 'laptopFinderModal') closeLaptopFinder(); });

  const finderForm = document.getElementById('laptopFinderForm');
  if (finderForm) {
    finderForm.addEventListener('submit', handleLaptopFinderSubmit);
    LAPTOP_FORM_FIELD_IDS.forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.addEventListener('input', saveLaptopFormDraft); el.addEventListener('input', updateLaptopFormPreview); }
    });
    document.querySelectorAll('#laptopFinderForm select').forEach(el => {
      el.addEventListener('change', saveLaptopFormDraft);
      el.addEventListener('change', updateLaptopFormPreview);
    });
    const matchesBox = document.getElementById('lfMatches');
    if (matchesBox) matchesBox.addEventListener('click', e => {
      const b = e.target.closest('.laptop-match');
      if (!b) return;
      const idx = parseInt(b.dataset.laptopIndex, 10);
      if (!Number.isInteger(idx) || !LaptopStore.products[idx]) return;
      closeLaptopFinder();
      openLaptopProduct(idx);
    });
    const privacyBtn = document.getElementById('lfPrivacyBtn');
    if (privacyBtn) privacyBtn.addEventListener('click', openLegalModal);
  }

  // FAZ 5: Galeri küçük resimleri - #laptopGalleryThumbs SABİT bir
  // konteyner; renderLaptopGallery() her modal açılışında yalnızca
  // İÇERİĞİNİ (thumbnail düğmelerini) yeniden yazıyor, konteynerin
  // kendisi asla yeniden oluşturulmuyor. Bu yüzden tıklama delegation'ı
  // burada, script bir kez çalıştığında, TEK SEFER bağlanıyor - yeni
  // thumbnail'ler eklendiğinde ekstra listener gerekmez.
  const galleryThumbsEl = document.getElementById('laptopGalleryThumbs');
  if (galleryThumbsEl) {
    galleryThumbsEl.addEventListener('click', e => {
      const thumb = e.target.closest('.laptop-gallery-thumb');
      if (!thumb || !galleryThumbsEl.contains(thumb)) return;
      const idx = parseInt(thumb.getAttribute('data-laptop-gallery-idx'), 10);
      if (!isNaN(idx)) setLaptopGalleryImage(idx);
    });
  }

  // GORSEL DUZELTME: sol/sag oklar - thumbnail/swipe ile AYNI, tek state
  // kaynagi olan setLaptopGalleryImage() fonksiyonunu cagirir; yeni bir
  // galeri mantigi/state EKLENMEDI.
  const galleryPrevBtn = document.getElementById('laptopGalleryPrevBtn');
  if (galleryPrevBtn) {
    galleryPrevBtn.addEventListener('click', () => setLaptopGalleryImage(laptopGalleryIndex - 1));
  }
  const galleryNextBtn = document.getElementById('laptopGalleryNextBtn');
  if (galleryNextBtn) {
    galleryNextBtn.addEventListener('click', () => setLaptopGalleryImage(laptopGalleryIndex + 1));
  }

  // FAZ 5: Mobil kaydırma (swipe) - .laptop-gallery-main de SABİT bir
  // element (modal HTML'i statik), touch listener'ları TEK SEFER
  // bağlanıyor. Basit yatay swipe: sola kaydır -> sonraki, sağa kaydır
  // -> önceki, döngüsel (wraparound). Tek görselli ürünlerde (bugünkü
  // Sheet durumu) laptopGalleryImages.length < 2 olduğu için hiçbir şey
  // yapmaz.
  const galleryMainEl = document.getElementById('laptopGalleryMain');
  if (galleryMainEl) {
    let laptopTouchStartX = null;
    let laptopTouchStartY = null;
    galleryMainEl.addEventListener('touchstart', e => {
      if (!e.touches || e.touches.length !== 1) return;
      laptopTouchStartX = e.touches[0].clientX;
      laptopTouchStartY = e.touches[0].clientY;
    }, { passive: true });
    galleryMainEl.addEventListener('touchend', e => {
      if (laptopTouchStartX === null || !e.changedTouches || e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - laptopTouchStartX;
      const dy = e.changedTouches[0].clientY - laptopTouchStartY;
      laptopTouchStartX = null;
      laptopTouchStartY = null;
      if (laptopGalleryImages.length < 2) return;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
      setLaptopGalleryImage(laptopGalleryIndex + (dx < 0 ? 1 : -1));
    }, { passive: true });
  }
})();

// (1) same-origin catalog-laptop.json dener.
async function loadLaptopCatalogFromSameOrigin() {
  return withTimeout(async (signal) => {
    const res = await fetch('catalog-laptop.json?t=' + Date.now(), { cache: 'no-store', signal });
    if (!res.ok) throw new Error('catalog-laptop.json yok/erişilemedi (HTTP ' + res.status + ')');
    return res.json();
  }, 5000);
}
let laptopCatalogTime = null;   // catalog-laptop.json generatedAt (CI)

// (2) same-origin başarısızsa ve gerçek bir Public Sheet bağlıysa, dogrudan
// Sheet TSV'sini dener (telefonun 9sn+6sn iki-deneme desenini tekrarlar).
async function fetchLaptopTsvOnce(timeoutMs) {
  return withTimeout(async (signal) => {
    const res = await fetch(LAPTOP_SHEET_CONFIG.url + '&t=' + Date.now(), { cache: 'no-store', signal });
    if (!res.ok) throw new Error('Laptop Sheet\'e ulaşılamadı.');
    return res.text();
  }, timeoutMs);
}

function parseLaptopTsvToProducts(tsv) {
  // scripts/generate-catalog-laptop.js içindeki parseTsvToLaptopProducts()
  // ile BİREBİR AYNI sütun sırası/kurallar (bkz. o dosyadaki yorum).
  const rows = parseTsvRows(tsv);
  const products = [];
  const startIndex = rows[0] && normalizeTR(rows[0].join('\t')).includes('id') ? 1 : 0;

  const parseCondition = (raw) => {
    const n = normalizeTR(raw);
    if (!n) return null;
    if (n.includes('sifir')) return 'NEW';
    if (n.includes('2 el') || n.includes('ikinci el') || n.includes('ikincisi')) return 'USED';
    return null;
  };
  const parseLaptopStock = (raw) => {
    // Stok cozumu = telefon tarafiyla (generate-catalog.js) AYNI kural:
    // OUT yalnizca "kesin olarak stok yok" demektir; bilinmeyen/eslesmeyen
    // bir deger yanlislikla OUT gosterilmez, guvenli varsayilan olan ASK'e duser.
    const words = normalizeTR(raw).split(/\s+/);
    if (words.some(w => ['sor', 'sorunuz', 'soru'].includes(w))) return 'ASK';
    if (words.some(w => ['var', 'stokta', 'mevcut', 'evet', 'aktif'].includes(w)) &&
        !words.some(w => ['yok', 'tukendi', '0', 'hayir', 'false', 'degil', 'satildi'].includes(w))) return 'IN';
    if (words.some(w => ['yok', 'tukendi', '0', 'hayir', 'false', 'degil', 'satildi'].includes(w))) return 'OUT';
    return 'ASK';
  };
  const parseBoolFlag = (raw) => {
    const n = normalizeTR(raw);
    return n.includes('evet') || n.includes('var') || n === 'true';
  };
  const parseLaptopPrice = (raw) => {
    const rawPrice = String(raw || '');
    const isNegative = /^\s*-/.test(rawPrice);
    const cleaned = rawPrice.replace(/[,.]\d{1,2}(?!\d)/g, '').replace(/[^0-9]/g, '');
    const parsed = cleaned ? parseInt(cleaned, 10) : NaN;
    return (!isNegative && Number.isFinite(parsed) && parsed >= 1000 && parsed <= 500000) ? parsed : null;
  };

  for (let i = startIndex; i < rows.length; i++) {
    const cols = rows[i].map((c, k) => cleanCell(c, k === 29));   // 29: açıklama çok satırlı kalabilir
    if (!cols.some(Boolean)) continue;
    const brand = (cols[2] || '').toUpperCase();
    const model = (cols[3] || '').toUpperCase();
    if (!brand && !model) continue;

    products.push({
      id: cols[0] || '', condition: parseCondition(cols[1]),
      brand, model,
      cpu: cols[4] || '', cpuGen: cols[5] || '',
      ramGB: cols[6] || '', ramType: cols[7] || '',
      ssdGB: cols[8] || '',
      gpu: cols[9] || '', gpuVramGB: cols[10] || '', gpuTgpW: cols[11] || '',
      screen: cols[12] || '', hz: cols[13] || '',
      kbLight: cols[14] || '', cosmetic: cols[15] || '', batteryHealth: cols[16] || '',
      warranty: cols[17] || '', box: cols[18] || '', invoice: cols[19] || '', adapter: cols[20] || '',
      ramUpgrade: cols[21] || '', m2Slot: cols[22] || '',
      usage: cols[23] || '',
      price: parseLaptopPrice(cols[24]),
      deal: parseBoolFlag(cols[25]), newArrival: parseBoolFlag(cols[26]),
      stock: parseLaptopStock(cols[27]),
      saleDate: cols[28] || '', description: cols[29] || '',
      // Sheet'te ALTI ayrı "Fotoğraf 1".."Fotoğraf 6" sütunu var (30-35),
      // TEK sütun değil. Her biri bağımsız normalize edilir; boş/eksik
      // olanlar normalizeLaptopGithubImageUrl() tarafından '' döner ve
      // laptopImagesOf() bunları otomatik atlar.
      img: normalizeLaptopGithubImageUrl(cols[30] || ''),
      img2: normalizeLaptopGithubImageUrl(cols[31] || ''),
      img3: normalizeLaptopGithubImageUrl(cols[32] || ''),
      img4: normalizeLaptopGithubImageUrl(cols[33] || ''),
      img5: normalizeLaptopGithubImageUrl(cols[34] || ''),
      img6: normalizeLaptopGithubImageUrl(cols[35] || ''),
      showcase: isYes(cols[36])          // AK sütunu "Vitrin" (isteğe bağlı)
    });
  }
  return products;
}

// Ana giriş noktası: same-origin -> (same-origin boş VE Sheet bağlıysa
// KESİNLİKLE) Sheet TSV -> cache (TTL'ye göre mesaj farklılaşır) ->
// "hazırlanıyor"/hata bilgi notu.
//
// FAZ 3 DÜZELTME (KRİTİK BUG FIX): Bu fonksiyonun önceki sürümünde,
// same-origin catalog-laptop.json BAŞARIYLA okunup 0 ürün döndürdüğünde,
// Public Laptop Sheet gerçek bir URL ile yapılandırılmış olsa BİLE
// fonksiyon hemen "hazırlanıyor" notuyla return ediyordu - yani Sheet
// fallback'i hiç denenmiyordu. Artık davranış şu: same-origin boş
// geldiğinde ÖNCE isLaptopSheetConfigured() kontrol edilir. Sheet
// yapılandırılmışsa KESİNLİKLE return edilmez, doğrudan aşağıdaki Sheet
// TSV fallback'ine geçilir. "Hazırlanıyor" notu SADECE Sheet gerçekten
// henüz yapılandırılmamışsa (placeholder URL) gösterilir.
async function loadLaptopCatalog() {
  if (LaptopStore.loading) return;
  LaptopStore.loading = true;
  LaptopStore.error = null;
  setLaptopHeroNote('Laptop kataloğu yükleniyor…');
  renderLaptopSkeleton();
  loadLaptopStage();                     // fotoğraf sahnesi manifesti katalogla paralel

  function finishLaptopLoad() {
    LaptopStore.loading = false;
    setLaptopGridAriaBusy(false);
  }

  // (1) same-origin catalog-laptop.json dener.
  try {
    const sameOrigin = await loadLaptopCatalogFromSameOrigin();
    const sameOriginList = sanitizeLaptopList(sameOrigin && sameOrigin.products);
    if (sameOriginList.length) {
      laptopCatalogTime = toCatalogTime(sameOrigin.generatedAt);
      showCatalogTime('laptopCatalogUpdated', laptopCatalogTime, 'Liste güncellemesi');
      LaptopStore.products = sameOriginList;
      LaptopStore.loaded = true; LaptopStore.usingCache = false; LaptopStore.error = null;
      saveLaptopCatalogCache(LaptopStore.products);
      setLaptopHeroNote(laptopStockSummary(LaptopStore.products));
      await laptopStageReady();
      onLaptopDataReady();
      finishLaptopLoad();
      return;
    }
    // Same-origin BAŞARILI ama BOŞ geldi.
    if (!isLaptopSheetConfigured()) {
      // Sheet gerçekten henüz bağlanmadı -> bu gerçek bir "hazırlanıyor"
      // durumu, hata değil. Burada sakin şekilde bitirilir.
      LaptopStore.loaded = true; LaptopStore.usingCache = false; LaptopStore.error = null;
      setLaptopHeroNote('Laptop kataloğu hazırlanıyor, çok yakında burada olacak.');
      renderLaptopEmptyState('Laptop kataloğu hazırlanıyor, çok yakında burada olacak.');
      finishLaptopLoad();
      return;
    }
    // Sheet yapılandırılmış -> KESİNLİKLE return etme, aşağıdaki Sheet TSV
    // fallback'ine düş (kod akışı doğal olarak devam eder).
  } catch (sameOriginErr) {
    // same-origin dosyaya hiç ulaşılamadı (yok/bozuk) - asıl fallback zincirine geç.
  }

  // (2) same-origin boş (Sheet yapılandırılmışken) VEYA same-origin'e hiç
  // ulaşılamadı -> Public Laptop Sheet TSV fallback'i (9sn + 6sn iki deneme,
  // telefon tarafındaki desenin aynısı).
  if (isLaptopSheetConfigured()) {
    try {
      let tsv;
      try {
        tsv = await fetchLaptopTsvOnce(9000);
      } catch (firstErr) {
        tsv = await fetchLaptopTsvOnce(6000);
      }
      LaptopStore.products = sanitizeLaptopList(parseLaptopTsvToProducts(tsv));
      LaptopStore.loaded = true; LaptopStore.usingCache = false; LaptopStore.error = null;
      saveLaptopCatalogCache(LaptopStore.products);
      if (LaptopStore.products.length) {
        setLaptopHeroNote(laptopStockSummary(LaptopStore.products));
      } else {
        setLaptopHeroNote('Laptop kataloğu hazırlanıyor, çok yakında burada olacak.');
      }
      await laptopStageReady();
      onLaptopDataReady();
      finishLaptopLoad();
      return;
    } catch (sheetErr) {
      LaptopStore.error = sheetErr;
      // aşağıdaki cache fallback'ine düş
    }
  }

  // (3) localStorage cache (TTL'ye göre mesaj farklılaşır).
  const cached = loadLaptopCatalogCache();
  if (cached) {
    LaptopStore.products = cached.products;
    LaptopStore.loaded = true; LaptopStore.usingCache = true;
    const cacheMsg = cached.isStale
      ? 'Bağlantı sorunu - önbellekteki laptop verisi (1 saatten eski) gösteriliyor. Fiyat ve stok güncel olmayabilir, WhatsApp\'tan teyit alabilirsiniz.'
      : 'Bağlantı sorunu - son başarılı laptop verisi gösteriliyor. Fiyat ve stok güncel olmayabilir, WhatsApp\'tan teyit alabilirsiniz.';
    setLaptopHeroNote(cacheMsg);
    await laptopStageReady();
    onLaptopDataReady();
    finishLaptopLoad();
    return;
  }

  // (4) hiçbir kaynak yok (same-origin de, Sheet de, cache de başarısız) ->
  // final hata durumu. Skeleton burada da kaldırılır, sonsuza dek kalmaz.
  LaptopStore.loaded = false;
  setLaptopHeroNote('Laptop kataloğu şu anda güncellenemiyor. Güncel bilgi için WhatsApp\'tan bize ulaşabilirsiniz.');
  renderLaptopErrorState('Laptop kataloğu şu anda yüklenemedi. Güncel bilgi için WhatsApp\'tan bize ulaşabilirsiniz.');
  { const lc = document.getElementById('laptopCount'); if (lc) lc.textContent = 'Katalog yüklenemedi'; }   // "Yükleniyor..." takılı kalmasın
  finishLaptopLoad();
}
// ================================================================
// FAZ 2 — STOREFRONT TOGGLE (Telefon & Kişisel Bakım <-> Laptop & PC)
// Bu blok TAMAMEN İZOLE: products/cat/group/q/sort/ramFilter/favs/
// compareList gibi hiçbir mevcut telefon state değişkenine dokunmaz,
// hiçbirini okumaz/yazmaz. Sadece iki DOM bölümünün görünürlüğünü ve
// erişilebilirlik (hidden/aria-hidden/inert) durumunu yönetir. Laptop
// tarafının kendi state'i (arama/filtre/sıralama/katalog) Faz 4-6'da
// bu bloktan bağımsız olarak eklenecek.
// ================================================================
(function initStorefrontToggle() {
  const phoneSection = document.getElementById('phone-section');
  const laptopSection = document.getElementById('laptop-section');
  const btnPhone = document.getElementById('toggleBtnPhone');
  const btnLaptop = document.getElementById('toggleBtnLaptop');
  if (!phoneSection || !laptopSection || !btnPhone || !btnLaptop) return;

  let laptopLoadStarted = false;

  function setSectionVisibility(el, visible) {
    if (visible) {
      el.hidden = false;
      el.removeAttribute('aria-hidden');
      el.removeAttribute('inert');
    } else {
      el.hidden = true;
      el.setAttribute('aria-hidden', 'true');
      el.setAttribute('inert', '');
    }
  }

  // DENETİM 2026-10-03: gizlenen bölümün içindeki pencere/çekmece açık
  // kalmasın (gizli + inert bölümde görünmez pencere ve kaydırma kilidi
  // kalıyordu). Geçmiş kaydına dokunulmaz: popstate'ten de çağrılır.
  function closeOverlaysIn(section) {
    let closed = false;
    section.querySelectorAll('.laptop-modal.open, .laptop-filter-panel.open, .filter-panel.open').forEach(el => { el.classList.remove('open'); closed = true; });
    section.querySelectorAll('.filter-drawer-backdrop.open, .laptop-filter-drawer-backdrop.open').forEach(el => el.classList.remove('open'));
    if (closed) unlockBodyScrollIfIdle();
  }

  function activateStorefront(name) {
    const showLaptop = name === 'laptop';
    const wasLaptop = btnLaptop.classList.contains('active');
    if (wasLaptop !== showLaptop) closeOverlaysIn(showLaptop ? phoneSection : laptopSection);
    setSectionVisibility(phoneSection, !showLaptop);
    setSectionVisibility(laptopSection, showLaptop);
    btnPhone.classList.toggle('active', !showLaptop);
    btnLaptop.classList.toggle('active', showLaptop);
    btnPhone.setAttribute('aria-selected', String(!showLaptop));
    btnLaptop.setAttribute('aria-selected', String(showLaptop));
    // ARIA sekme deseni: yalnız seçili sekme Tab sırasında (diğerine oklarla).
    btnPhone.tabIndex = showLaptop ? -1 : 0;
    btnLaptop.tabIndex = showLaptop ? 0 : -1;

    // FAZ 3: laptop verisini İLK kez laptop'a geçildiğinde, tembel (lazy)
    // olarak yükle - telefon ziyaretçileri için gereksiz ağ isteği yok.
    if (showLaptop && !laptopLoadStarted) {
      laptopLoadStarted = true;
      loadLaptopCatalog();
    }
    if (wasLaptop !== showLaptop) syncFilterUrl();
  }
  activateStorefrontFn = activateStorefront;

  btnPhone.addEventListener('click', () => activateStorefront('phone'));
  btnLaptop.addEventListener('click', () => activateStorefront('laptop'));

  // Klavye: Sol/Sağ ok iki sekme arasında, Home ilk, End son sekmeye geçer
  // (seçim + odak birlikte; tıklama davranışının aynısı).
  const tabs = [btnPhone, btnLaptop];
  tabs.forEach((tab, i) => tab.addEventListener('keydown', e => {
    const moves = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: tabs.length - 1 };
    if (!(e.key in moves)) return;
    e.preventDefault();
    const next = tabs[(moves[e.key] + tabs.length) % tabs.length];
    next.click();
    next.focus();
  }));

  // FAZ 4: sayfa doğrudan bir #laptop/slug derin linkiyle açıldıysa,
  // kullanıcı toggle'a tıklamadan laptop storefront'unu otomatik aktif et
  // (aksi halde laptop-section hidden+inert kalır ve link hiçbir şey
  // açmaz). Telefon tarafının #urun/slug davranışına dokunmuyor.
  if (location.hash.indexOf('#laptop/') === 0 || urlFilterState.store === 'laptop') {
    activateStorefront('laptop');
  }
})();

// ================================================================
// REDESIGN ADIM 2 — HEADER
// Yalnızca görünüm/gezinme katmanı. Telefon/laptop veri akışına, state
// değişkenlerine, #urun/ ve #laptop/ linklerine DOKUNMAZ.
// - Kaydırma durumu: scroll dinleyicisi yerine IntersectionObserver
//   (sayfa kaydırılırken hiçbir kod çalışmaz; sadece eşik geçilince).
// - "Telefonlar / Laptoplar": mevcut storefront düğmelerine tıklatır
//   (geçiş mantığı initStorefrontToggle'da AYNEN kalır), sonra ilgili
//   katalog başlığına kaydırır. Adres çubuğuna hash yazmaz.
// - Aktif mağaza vurgusu: #toggleBtnLaptop'un "active" sınıfı izlenir
//   (#laptop/ derin linkiyle açılışta da doğru çalışır).
// ================================================================
(function initRedesignHeader() {
  const nav = document.getElementById('siteNavbar');
  if (!nav) return;
  const sentinel = document.getElementById('navSentinel');
  if (sentinel && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      nav.classList.toggle('is-scrolled', !entries[0].isIntersecting);
    }).observe(sentinel);
  } else {
    nav.classList.add('is-scrolled');
  }

  const btnPhone = document.getElementById('toggleBtnPhone');
  const btnLaptop = document.getElementById('toggleBtnLaptop');
  // Header (masaüstü) + alt menü (mobil) bağlantıları birlikte yönetilir.
  const storeLinks = document.querySelectorAll('[data-nav-store]');
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // DENETİM 2026-10-03 — SEÇİLİ MENÜ = GÖRÜNEN BÖLÜM: eskiden açılışta (hero
  // ekrandayken) bile "Telefonlar" seçili görünüyordu. Ekranın ortasından
  // geçen bölüm izlenir (IntersectionObserver; kaydırma dinleyicisi yok):
  // açılış -> "Ana Sayfa", katalog -> etkin mağaza (Telefonlar / Laptoplar),
  // Mağazamız / Yorumlar / SSS -> header'daki ilgili bağlantı.
  const homeLink = document.querySelector('.bottom-nav a[href="#"]');
  const sectionLinks = { store: document.querySelector('.nav-links a[href="#store"]'), reviews: document.querySelector('.nav-links a[href="#referanslar"]'), faq: document.querySelector('.nav-links a[href="#sss"]') };
  let zone = 'home';
  function syncCurrentStore() {
    const laptopActive = !!(btnLaptop && btnLaptop.classList.contains('active'));
    storeLinks.forEach(function (a) {
      if (zone === 'catalog' && (a.dataset.navStore === 'laptop') === laptopActive) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
    if (homeLink) { if (zone === 'home') homeLink.setAttribute('aria-current', 'true'); else homeLink.removeAttribute('aria-current'); }
    Object.keys(sectionLinks).forEach(function (k) {
      const a = sectionLinks[k];
      if (!a) return;
      if (zone === k) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
  }
  // Öncelik sırası: iç içe bölgelerde ilk eşleşen kazanır (marka paneli
  // #home-vitrin içinde ama "Telefonlar" bağlantısının gittiği yer).
  const zones = [['catalog', 'brandStrip'], ['home', 'home-vitrin'], ['catalog', 'catalogEntry'], ['catalog', 'phone-section'], ['catalog', 'laptop-section'],
    ['other', 'danisma'], ['store', 'store'], ['reviews', 'referanslar'], ['other', 'socialTitle'], ['faq', 'sss']];
  if ('IntersectionObserver' in window) {
    const watched = zones.map(function (z) { return { zone: z[0], el: document.getElementById(z[1]), on: false }; }).filter(function (w) { return w.el; });
    const io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { watched.forEach(function (w) { if (w.el === en.target) w.on = en.isIntersecting; }); });
      const hit = watched.find(function (w) { return w.on; });
      const next = hit ? hit.zone : 'other';
      if (next !== zone) { zone = next; syncCurrentStore(); }
    }, { rootMargin: '-45% 0px -54% 0px' });
    watched.forEach(function (w) { io.observe(w.el); });
  } else {
    zone = 'catalog';
  }

  storeLinks.forEach(function (a) {
    a.addEventListener('click', function (e) {
      const wantLaptop = a.dataset.navStore === 'laptop';
      const btn = wantLaptop ? btnLaptop : btnPhone;
      if (!btn) return; // düğme yoksa normal bağlantı gibi davran
      e.preventDefault();
      if (!btn.classList.contains('active')) btn.click();
      // "Telefonlar": müşteri markayı hemen görsün diye telefon marka paneli açılır.
      if (!wantLaptop && typeof window.mixgsmOpenBrandPanel === 'function' && window.mixgsmOpenBrandPanel('phone')) return;
      const target = document.getElementById(wantLaptop ? 'laptopCatalogTitle' : 'catalog');
      if (target) {
        requestAnimationFrame(function () {
          target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
        });
      }
    });
  });

  if (btnLaptop && 'MutationObserver' in window) {
    new MutationObserver(syncCurrentStore).observe(btnLaptop, { attributes: true, attributeFilter: ['class'] });
  }
  syncCurrentStore();

  // DENETİM 2026-10-03 — AÇILIŞTA ARAMA: ayrı bir filtre sistemi DEĞİL;
  // telefon kataloğunun mevcut #q aramasını doldurur (aynı durum, aynı sonuç).
  const heroForm = document.getElementById('heroSearch');
  const heroQ = document.getElementById('heroQ');
  const catalogQ = document.getElementById('q');
  if (heroForm && heroQ && catalogQ) {
    heroForm.addEventListener('submit', function (e) {
      e.preventDefault();
      const term = cleanUrlText(heroQ.value);
      if (btnPhone && !btnPhone.classList.contains('active')) btnPhone.click();
      catalogQ.value = term;
      catalogQ.dispatchEvent(new Event('input', { bubbles: true }));
      const target = document.getElementById('catalog');
      const heading = document.getElementById('catalogHeading');
      if (target) target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      if (heading) { heading.setAttribute('tabindex', '-1'); heading.focus({ preventScroll: true }); }
    });
    // Katalogdaki arama değişince açılış kutusu da aynı metni gösterir.
    catalogQ.addEventListener('input', function () { if (document.activeElement !== heroQ) heroQ.value = catalogQ.value; });
  }
})();

// ================================================================
// REDESIGN ADIM 5 — MARKA ŞERİDİ
// Yeni ve bağımsız: mevcut fonksiyonlar/veri DEĞİŞMEZ. Sadece mevcut
// kontrolleri tetikler (storefront düğmeleri, #advClearBtn + #q arama
// kutusu, #laptopFilterClearBtn + laptop marka düğmeleri). products ve
// LaptopStore yalnızca OKUNUR. Adres çubuğuna hash yazılmaz.
// ================================================================
(function initBrandStrip() {
  const links = document.querySelectorAll('.brand-link');
  if (!links.length) return;
  const $ = id => document.getElementById(id);
  const smooth = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const scrollTo = id => { const t = $(id); if (t) t.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' }); };
  const select = el => links.forEach(a => a.setAttribute('aria-pressed', String(a === el)));
  const setInput = (el, v) => { if (el) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); } };

  // --- Açılır paneller (aynı anda tek panel açık) ---
  const toggles = document.querySelectorAll('.brand-panel-toggle');
  function setPanel(toggle, open) {
    const body = $(toggle.getAttribute('aria-controls'));
    toggle.setAttribute('aria-expanded', String(open));
    if (body) body.classList.toggle('is-open', open);
  }
  function openBrandPanel(key) {
    toggles.forEach(t => setPanel(t, t.id === 'brandToggle-' + key));
  }
  toggles.forEach(t => t.addEventListener('click', () => {
    const open = t.getAttribute('aria-expanded') !== 'true';
    toggles.forEach(o => setPanel(o, o === t ? open : false));
  }));
  // Panel içindeyken Escape: paneli kapat, odağı başlık düğmesine geri ver.
  document.querySelectorAll('.brand-panel-body').forEach(body => body.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const t = document.querySelector('.brand-panel-toggle[aria-controls="' + body.id + '"]');
    if (t) { setPanel(t, false); t.focus(); }
  }));
  // Alt menü / header "Telefonlar": telefon markaları panelini açar (initRedesignHeader).
  window.mixgsmOpenBrandPanel = key => {
    const strip = $('brandStrip');
    if (!strip) return false;
    openBrandPanel(key);
    strip.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
    return true;
  };

  // Telefon/bakım: önce arama yazılır (arama kategoriyi "Tümü"ye sıfırlar),
  // SONRA kategori seçilir; sıra tersine olursa kategori filtresi kaybolur.
  function showPhoneGroup(group, term) {
    if (!$('toggleBtnPhone').classList.contains('active')) $('toggleBtnPhone').click();
    $('advClearBtn').click();
    setInput($('q'), term);
    const cat = document.querySelector('#categoryFilters button[data-group="' + group + '"]');
    if (cat) cat.click();
    scrollTo('catalog');
  }

  function showLaptops(brandVal) {
    if (!$('toggleBtnLaptop').classList.contains('active')) $('toggleBtnLaptop').click();   // laptop (lazy-load burada başlar)
    const started = Date.now();
    (function apply() {
      // Yükleme (JSON -> Sheet -> önbellek zinciri) bitene kadar bekle; hata olursa
      // laptop kataloğunun kendi hata mesajı görünür, filtre uygulanmaz.
      const busy = typeof LaptopStore === 'undefined' || LaptopStore.loading;
      if (busy && Date.now() - started < 15000) return setTimeout(apply, 120);
      if (!busy && LaptopStore.loaded) {
        setInput($('laptopQ'), '');
        $('laptopFilterClearBtn').click();
        const b = brandVal && document.querySelector('#laptopBrandGroup button[data-val="' + brandVal + '"]');
        if (b) b.click();                                        // yoksa: tüm laptoplar (güvenli yedek)
      }
      scrollTo('laptopCatalogTitle');
    })();
  }

  links.forEach(a => a.addEventListener('click', () => {
    select(a);
    const all = a.dataset.brandAll;
    if (all === 'LAPTOP') return showLaptops('');
    if (all) return showPhoneGroup(all, '');
    if (a.dataset.brandTerm) return showPhoneGroup(a.dataset.brandGroup || 'ALL', a.dataset.brandTerm);
    showLaptops(a.dataset.brandVal);
  }));

  // Kullanıcı aramayı/filtreleri kendisi değiştirirse seçim kalkar.
  const clear = e => { if (e.isTrusted) select(null); };
  ['q', 'laptopQ'].forEach(id => $(id) && $(id).addEventListener('input', clear));
  ['filterPanel', 'laptopFilterPanel', 'storefrontToggle'].forEach(id => $(id) && $(id).addEventListener('click', clear));

  // Telefon kataloğu yüklenince katalogda artık bulunmayan telefon markalarını gizle.
  const grid = $('grid');
  if (grid && 'MutationObserver' in window) new MutationObserver(() => {
    if (typeof products === 'undefined' || !products.length) return;
    const real = products.filter(p => !isNonProductRow(p));
    document.querySelectorAll('.brand-link[data-brand-term]').forEach(a => { a.hidden = !real.some(p => searchScore(p, a.dataset.brandTerm) > 0); });
  }).observe(grid, { childList: true });
})();

// ================================================================
// REDESIGN ADIM 6 — İHTİYACA GÖRE (BENTO)
// Bağımsız; mevcut fonksiyonlar/veri DEĞİŞMEZ. Sadece mevcut kontrolleri
// tetikler. Laptop verisi yalnızca Laptop bağlantısında (mevcut lazy-load).
// Tasarım formu: kullanıcı taslağı korunur; Kullanım Amacı boşsa doldurulur.
// ================================================================
(function initBento() {
  const root = document.getElementById('bento');
  if (!root) return;
  const $ = id => document.getElementById(id);
  const smooth = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const go = id => { const t = $(id); if (t) t.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' }); };
  const setInput = (el, v) => { if (el) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); } };
  const onLaptopReady = cb => {
    if (!$('toggleBtnLaptop').classList.contains('active')) $('toggleBtnLaptop').click();
    const t0 = Date.now();
    (function wait() {
      const busy = typeof LaptopStore === 'undefined' || LaptopStore.loading;
      if (busy && Date.now() - t0 < 15000) return setTimeout(wait, 120);
      cb(!busy && LaptopStore.loaded);
    })();
  };

  root.addEventListener('click', e => {
    const a = e.target.closest('.bento-link');
    if (!a) return;
    e.preventDefault();                                          // hash yazılmaz
    document.querySelectorAll('.brand-link[aria-pressed="true"]').forEach(b => b.setAttribute('aria-pressed', 'false'));
    const d = a.dataset;
    if (d.bentoPhone) {
      if (!$('toggleBtnPhone').classList.contains('active')) $('toggleBtnPhone').click();
      setInput($('q'), '');
      $('advClearBtn').click();
      document.querySelector('#categoryFilters button[data-group="PHONE"]').click();
      document.querySelector('#quickusePills button[data-quick="' + d.bentoPhone + '"]').click();
      return go('catalog');
    }
    onLaptopReady(ok => {
      if (d.bentoForm) {
        $('laptopFindBtn').click();                              // mevcut form (taslak + odak + Escape)
        const u = $('lfUsage');
        if (u && !u.value) { u.value = d.bentoForm; u.dispatchEvent(new Event('change', { bubbles: true })); }
        return;
      }
      if (ok) {
        setInput($('laptopQ'), '');
        $('laptopFilterClearBtn').click();
        const b = [...document.querySelectorAll('#laptopUsageGroup button')].find(x => x.dataset.val === d.bentoLaptop);
        if (b) b.click();                                        // yoksa: tüm laptoplar
      }
      go('laptopCatalogTitle');
    });
  });
})();

// ================================================================
// REDESIGN ADIM 7 — ÖNE ÇIKAN FIRSATLAR + YENİ GELENLER + LAPTOP FIRSATLARI
// Bağımsız blok; mevcut fonksiyonlar/veri DEĞİŞMEZ. Kartlar mevcut kart
// yapısıyla (telefon: render() ile aynı işaretleme + openProduct/toggleFav/
// toggleCompare; laptop: laptopCardMarkup + openLaptopProductFromCard).
// Vitrinler #grid / #laptopGrid'e ASLA yazmaz; sadece onları izler
// (MutationObserver) ve kendi kaplarına yazar -> döngü oluşmaz.
// Laptop vitrini yalnızca LaptopStore dolunca oluşur (yeni istek YOK).
// ================================================================
(function initVitrin() {
  const $ = id => document.getElementById(id);
  const phoneGrid = $('grid');
  const laptopGrid = $('laptopGrid');
  const secDeals = $('vitrinDeals'), trackDeals = $('vitrinDealsTrack');
  const secNew = $('vitrinNew'), trackNew = $('vitrinNewTrack');
  const secLaptop = $('vitrinLaptopDeals'), trackLaptop = $('vitrinLaptopDealsTrack');
  if (!phoneGrid || !secDeals || !secNew) return;

  const MAX = 8;                                   // mobil şerit; masaüstünde CSS ilk 4'ü gösterir
  const NO_PHOTO = /gorsel-yok\.jpg(?:[?#]|$)/i;  // telefon + laptop "görsel yok" dosyaları
  const failed = new Set();                        // gerçek görseli yüklenemeyen modeller (oturum boyunca)
  const norm = v => String(v || '').trim().toLocaleUpperCase('tr');
  const smooth = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // --- Seçim kuralları (ileride tarih alanı gelirse sadece burası değişir) ---
  const isVitrinDeal = p => p.tagLabel === 'Fırsat' && p.group === 'PHONE';   // kişisel bakım hariç
  const isVitrinNew = p => p.tagLabel === 'Yeni';
  const phoneOk = p => !isNonProductRow(p) && p.stock === 'IN' && p.p !== null;
  const hasPhonePhoto = p => displayImageCandidates(p).some(u => !NO_PHOTO.test(u));
  const phoneKey = p => 'p|' + norm(p.b) + '|' + norm(p.m);
  const laptopOk = p => p.deal && p.stock === 'IN' && p.price !== null && !!String(p.img || '').trim();
  const laptopKey = p => 'l|' + norm(p.brand) + '|' + norm(p.model);

  // Aynı model tek kart + markalar arasında dönüşümlü seçim. Her markanın
  // içindeki sıra ve markaların sırası gerçek katalog sırasıdır.
  function pick(list, keyOf, brandOf) {
    const seen = new Set(), byBrand = new Map();
    list.forEach(p => {
      const k = keyOf(p);
      if (seen.has(k) || failed.has(k)) return;
      seen.add(k);
      const b = norm(brandOf(p));
      if (!byBrand.has(b)) byBrand.set(b, []);
      byBrand.get(b).push(p);
    });
    const queues = [...byBrand.values()], out = [];
    for (let i = 0; out.length < MAX && queues.some(q => i < q.length); i++) {
      queues.forEach(q => { if (i < q.length && out.length < MAX) out.push(q[i]); });
    }
    return out;
  }

  // Telefon kartı: katalogla AYNI ortak fonksiyon (phoneCardHtml).
  function phoneCard(p) {
    return phoneCardHtml(p, 'data-vitrin-key="' + escapeHtml(phoneKey(p)) + '"');
  }

  // Favori/karşılaştırma değişince kartları yeniden çizmeden durumu eşitle.
  function syncPhoneState(track) {
    track.querySelectorAll('.card[data-i]').forEach(card => {
      const p = products[+card.dataset.i];
      if (!p) return;
      const cmp = compareList.includes(favKeyOf(p));
      const fav = isFav(p);
      card.classList.toggle('comparing', cmp);
      const f = card.querySelector('.fav');
      if (f && f.classList.contains('active') !== fav) {
        f.classList.toggle('active', fav);
        f.setAttribute('aria-label', fav ? 'Favorilerden çıkar' : 'Favoriye ekle');
      }
      const c = card.querySelector('.compare-toggle');
      if (c && c.classList.contains('active') !== cmp) {
        c.classList.toggle('active', cmp);
        c.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#ic-compare"></use></svg> ' + (cmp ? 'Seçildi' : 'Karşılaştır');
      }
    });
  }

  // Bölümü doldur / gizle. İçerik aynıysa DOM'a dokunulmaz (görseller yeniden yüklenmez).
  function fill(section, track, items, sig, markup) {
    if (!items.length) {
      section.hidden = true;
      track.innerHTML = '';
      track.dataset.sig = '';
      return;
    }
    section.hidden = false;
    if (track.dataset.sig === sig) return;
    track.dataset.sig = sig;
    track.innerHTML = items.map(markup).join('');
  }

  function laptopCard(p) {
    // Mevcut laptop kartı; vitrinde tek rozet (Fırsat) — katalog kartı değişmez.
    const k = escapeHtml(laptopKey(p));
    return laptopCardMarkup(p).replace('<article class="laptop-card"', '<article class="laptop-card" data-vitrin-key="' + k + '"');
  }
  function singleLaptopBadge(track) {
    track.querySelectorAll('.laptop-card-tags').forEach(box => {
      while (box.children.length > 1) box.lastElementChild.remove();
      if (box.firstElementChild) box.firstElementChild.textContent = 'Fırsat';
    });
  }

  function update() {
    if (Array.isArray(products) && products.length) {
      const base = products.filter(phoneOk);
      const deals = pick(base.filter(p => isVitrinDeal(p) && hasPhonePhoto(p)), phoneKey, p => p.b);
      const fresh = pick(base.filter(p => isVitrinNew(p) && hasPhonePhoto(p)), phoneKey, p => p.b);
      const sigOf = list => list.map(p => [products.indexOf(p), phoneKey(p), p.s, p.p, p.tagLabel].join('~')).join('|');
      fill(secDeals, trackDeals, deals, sigOf(deals), phoneCard);
      fill(secNew, trackNew, fresh, sigOf(fresh), phoneCard);
      syncPhoneState(trackDeals);
      syncPhoneState(trackNew);
    }
    updateLaptop();
  }

  // Laptop vitrini ilk kez görününce üstte yer açılır. Kullanıcı az önce
  // laptop kataloğuna giden bir bağlantıya bastıysa (veri henüz yüklenirken
  // başlamış kaydırma), hedef kaymasın diye başlığa yeniden hizalanır.
  let lastLaptopNav = 0;
  let laptopShowcaseMode = false;
  document.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('a[href="#laptopCatalogTitle"]:not([data-bento-form]), [data-brand-val], #laptopStockBtn');
    if (el) lastLaptopNav = Date.now();
  }, true);
  // Sheet "Vitrin" sütununda en az bir "Evet" varsa vitrin YALNIZ seçilen
  // modellerdir (Sheet sırası, marka karıştırma yok, Fırsat işareti seçimin
  // yerine geçmez). Hiç seçim yoksa eski "Laptop Fırsatları" davranışı sürer.
  function showcaseList(all) {
    const seen = new Set(), out = [];
    all.forEach(p => {
      const k = laptopKey(p);
      if (out.length >= MAX || seen.has(k) || failed.has(k)) return;
      if (!(p.showcase && p.stock === 'IN' && p.price !== null && String(p.img || '').trim())) return;
      seen.add(k);
      out.push(p);
    });
    return out;
  }
  function setLaptopVitrinMode(showcase) {
    laptopShowcaseMode = showcase;
    const title = $('vitrinLaptopDealsTitle');
    const more = $('vitrinLaptopMore');
    if (title) title.textContent = showcase ? 'Öne Çıkan Laptoplar' : 'Laptop Fırsatları';
    if (more && more.firstChild) more.firstChild.nodeValue = showcase ? 'Tüm Laptoplar ' : 'Fırsatları Gör ';
  }
  function updateLaptop() {
    if (!secLaptop || typeof LaptopStore === 'undefined' || !LaptopStore.products || !LaptopStore.products.length) return;
    const showcase = LaptopStore.products.some(p => p.showcase);
    const list = showcase ? showcaseList(LaptopStore.products)
      : pick(LaptopStore.products.filter(laptopOk), laptopKey, p => p.brand);
    const sig = (showcase ? 'v|' : 'f|') + list.map(p => [LaptopStore.products.indexOf(p), laptopKey(p), p.price].join('~')).join('|');
    const before = trackLaptop.dataset.sig;
    const wasHidden = secLaptop.hidden;
    setLaptopVitrinMode(showcase);
    fill(secLaptop, trackLaptop, list, sig, laptopCard);
    if (!showcase && trackLaptop.dataset.sig !== before) singleLaptopBadge(trackLaptop);
    if (wasHidden && !secLaptop.hidden && Date.now() - lastLaptopNav < 5000) {
      const t = $('laptopCatalogTitle');
      if (t) requestAnimationFrame(() => t.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' }));
    }
  }

  let queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; update(); });
  }

  // Görsel kontrolü: yedek görseller tükenip "görsel yok" dosyasına düşen
  // (ya da hiç yüklenemeyen) kart vitrinden çıkarılır, sıradaki ürün gelir.
  function watchPhotos(section, track, dropOnAnyError) {
    const drop = img => {
      const card = img.closest('[data-vitrin-key]');
      if (!card || !track.contains(card)) return;
      failed.add(card.dataset.vitrinKey);
      card.remove();
      track.dataset.sig = 'x';                      // bir sonraki güncellemede yeniden seç
      if (!track.children.length) section.hidden = true;
      schedule();
    };
    track.addEventListener('load', e => {
      const t = e.target;
      if (t && t.tagName === 'IMG' && NO_PHOTO.test(t.currentSrc || t.src)) drop(t);
    }, true);
    track.addEventListener('error', e => {
      const t = e.target;
      if (!t || t.tagName !== 'IMG') return;
      if (dropOnAnyError || NO_PHOTO.test(t.src)) drop(t);   // telefon: ara hatalar tryNextProductImage'da
    }, true);
  }
  watchPhotos(secDeals, trackDeals, false);
  watchPhotos(secNew, trackNew, false);

  if (secLaptop && trackLaptop) {
    watchPhotos(secLaptop, trackLaptop, true);
    trackLaptop.addEventListener('click', e => {
      const card = e.target.closest('.laptop-card');
      if (card && trackLaptop.contains(card)) openLaptopProductFromCard(card);   // Enter/Space: karttaki gerçek <button class="card-open"> tıklaması buraya kabarır
    });
    const more = $('vitrinLaptopMore');
    if (more) more.addEventListener('click', e => {
      e.preventDefault();                                                      // hash yazılmaz
      const lq = $('laptopQ');
      if (lq && lq.value) { lq.value = ''; lq.dispatchEvent(new Event('input', { bubbles: true })); }
      const clr = $('laptopFilterClearBtn');
      if (clr) clr.click();
      const sort = $('laptopSort');
      // Fırsat modunda mevcut "Fırsatlar" sıralaması; Vitrin modunda sıralama değişmez.
      if (sort && !laptopShowcaseMode) { sort.value = 'deal'; sort.dispatchEvent(new Event('change', { bubbles: true })); }
      const t = $('laptopCatalogTitle');
      if (t) t.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
    });
  }

  // Telefon: kare başına tek güncelleme. Laptop: hemen (mikro görev) —
  // böylece vitrin, veri yüklenince yapılan kaydırmalardan ÖNCE yerini alır.
  new MutationObserver(schedule).observe(phoneGrid, { childList: true });
  if (laptopGrid) new MutationObserver(updateLaptop).observe(laptopGrid, { childList: true });
  schedule();
})();

// ================================================================
// AFİŞ VİTRİNİ — "Haftanın Laptopları" (#posterVitrin)
// Kaynak: catalog-laptop.json'daki "poster" alanı (laptop-photos/afis/<ID>.webp,
// bkz. generate-catalog-laptop.js). Seçim: afişi olan + stokta (IN) + fiyatı
// olan ürünler, en yeni eklenen önce, en fazla 8. Satılınca (OUT) kendiliğinden
// çıkar. Fiyat afişte DEĞİL, her zaman katalogdaki güncel değerden yazılır.
// Afişe dokunmak mevcut ürün penceresini açar (openLaptopProduct, #laptop/slug).
// #laptopGrid'e yazmaz, yalnız izler (diğer vitrinlerle aynı desen).
// ================================================================
(function initPosterVitrin() {
  const sec = document.getElementById('posterVitrin');
  const track = document.getElementById('posterVitrinTrack');
  const dots = document.getElementById('posterVitrinDots');
  const prev = document.getElementById('posterVitrinPrev');
  const next = document.getElementById('posterVitrinNext');
  const laptopGrid = document.getElementById('laptopGrid');
  if (!sec || !track) return;

  const MAX = 8;
  const failed = new Set();                          // yüklenemeyen afiş (oturum boyunca)
  const smooth = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function list() {
    const all = (typeof LaptopStore !== 'undefined' && Array.isArray(LaptopStore.products)) ? LaptopStore.products : [];
    const out = [];
    for (let i = all.length - 1; i >= 0 && out.length < MAX; i--) {
      const p = all[i];
      if (p && p.poster && !failed.has(p.poster) && p.stock === 'IN' && p.price !== null) out.push(i);
    }
    return out;
  }

  function specLine(p) {
    const ram = laptopUnit(p.ramGB, 'GB');
    return [p.cpu, ram && (ram + ' RAM'), p.gpu].filter(Boolean).slice(0, 3).join(' • ');
  }

  function itemHtml(i) {
    const p = LaptopStore.products[i];
    const title = [p.brand, p.model].filter(Boolean).join(' ') || 'Laptop';
    const price = fmt(p.price) + ' TL';
    const spec = specLine(p);
    return '<button type="button" class="poster-item" data-laptop-index="' + i + '"'
      + ' aria-label="' + escapeHtml(title + ', ' + price + ', ürünü görüntüle') + '">'
      + '<span class="poster-frame"><img src="' + escapeHtml(p.poster) + '" alt="" width="900" height="900" loading="lazy" decoding="async"></span>'
      + '<span class="poster-meta">'
      + '<span class="poster-name">' + escapeHtml(title) + '</span>'
      + (spec ? '<span class="poster-spec">' + escapeHtml(spec) + '</span>' : '')
      + '<span class="poster-price">' + escapeHtml(price) + '</span>'
      + '</span></button>';
  }

  function step() {
    const first = track.firstElementChild;
    if (!first) return 0;
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    return first.getBoundingClientRect().width + gap;
  }

  function sync() {
    const n = track.children.length;
    const s = step();
    const active = s ? Math.min(n - 1, Math.round(track.scrollLeft / s)) : 0;
    if (dots) Array.prototype.forEach.call(dots.children, (d, k) => d.classList.toggle('on', k === active));
    const overflow = track.scrollWidth > track.clientWidth + 4;
    sec.classList.toggle('is-scrollable', overflow);
    if (prev) prev.disabled = track.scrollLeft < 4;
    if (next) next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
  }

  function update() {
    const idx = list();
    if (!idx.length) {
      sec.hidden = true;
      track.innerHTML = '';
      track.dataset.sig = '';
      if (dots) dots.innerHTML = '';
      return;
    }
    sec.hidden = false;
    const sig = idx.map(i => { const p = LaptopStore.products[i]; return [i, p.poster, p.price, p.model].join('~'); }).join('|');
    if (track.dataset.sig === sig) return;           // aynıysa DOM'a dokunma (görseller yeniden yüklenmez)
    track.dataset.sig = sig;
    track.innerHTML = idx.map(itemHtml).join('');
    if (dots) dots.innerHTML = idx.length > 1 ? idx.map(() => '<i></i>').join('') : '';
    afterPaint(sync);                                // ölçüm çizimden sonra: zorunlu yerleşim yok
  }

  track.addEventListener('click', e => {
    const btn = e.target.closest && e.target.closest('.poster-item');
    if (btn && track.contains(btn)) openLaptopProductFromCard(btn);
  });
  // Afiş dosyası yüklenemezse o ürün vitrinden çıkar (boş kutu kalmaz).
  track.addEventListener('error', e => {
    const t = e.target;
    if (!t || t.tagName !== 'IMG') return;
    const btn = t.closest('.poster-item');
    const p = btn && LaptopStore.products[+btn.dataset.laptopIndex];
    if (p && p.poster) failed.add(p.poster);
    track.dataset.sig = 'x';
    update();
  }, true);
  track.addEventListener('scroll', () => requestAnimationFrame(sync), { passive: true });
  window.addEventListener('resize', () => requestAnimationFrame(sync), { passive: true });
  const page = dir => track.scrollBy({ left: dir * track.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
  if (prev) prev.addEventListener('click', () => page(-1));
  if (next) next.addEventListener('click', () => page(1));

  if (laptopGrid) new MutationObserver(update).observe(laptopGrid, { childList: true });
  update();
})();

// ================================================================
// REDESIGN ADIM 8–10 — ALT BÖLÜM + KATALOG "TÜMÜNÜ GÖSTER"
// Bağımsız blok; mevcut fonksiyonlar/veri DEĞİŞMEZ.
// 1) Alt bilgideki Telefonlar/Laptoplar: header'daki mevcut mağaza
//    bağlantısını tetikler (aynı geçiş + kaydırma + lazy-load davranışı).
// (Katalogdaki "Daha Fazla Göster" artık parçalı yüklemedir: bkz.
//  createChunkedGrid — kartlar DOM'a parça parça yazılır.)
// ================================================================
(function initHomeBottom() {
  document.querySelectorAll('[data-footer-store]').forEach(a => {
    a.addEventListener('click', e => {
      const link = document.querySelector('.nav-links [data-nav-store="' + a.dataset.footerStore + '"]');
      if (!link) return;                        // yoksa normal bağlantı gibi davranır
      e.preventDefault();
      link.click();
    });
  });
})();

// ================================================================
// REDESIGN SAĞLAMLAŞTIRMA — PENCERE ERİŞİLEBİLİRLİĞİ (telefon + laptop)
// Ürün, Favoriler, Telefon Bul, Karşılaştır, KVKK, büyük fotoğraf, laptop
// ürün/form pencereleri ve mobil filtre çekmeceleri için: açılınca odak
// pencerenin içinde, Tab/Shift+Tab pencerede döner, Escape en üsttekini kapatır,
// kapanınca odak açan öğeye geri döner. Mevcut aç/kapa fonksiyonları DEĞİŞMEZ;
// sadece sınıf değişimi izlenir.
// ================================================================
(function initDialogA11y() {
  // DENETİM 2026-10-03: telefon VE laptop pencereleri tek yığında. Escape
  // yalnız EN ÜSTTEKİ pencereyi kapatır; Tab yalnız en üstteki pencerede döner.
  // filterPanel / laptopFilterPanel: mobil çekmece (masaüstünde "open" almaz).
  const DIALOGS = [
    ['modal', 'open', () => closeProduct()], ['favmodal', 'open', () => closeFavModal()],
    ['findermodal', 'open', () => closeFinderModal()], ['comparemodal', 'open', () => closeCompareModal()],
    ['legalmodal', 'open', () => closeLegalModal()], ['lightbox', 'active', () => closeLightbox()],
    ['filterPanel', 'open', () => closeFilterDrawer()],
    ['laptopModal', 'open', () => closeLaptopProduct()], ['laptopFinderModal', 'open', () => closeLaptopFinder()],
    ['laptopFilterPanel', 'open', () => closeLaptopFilterDrawer()]
  ];
  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
  const stack = [];                      // { el, opener, close }
  let lastOutside = null;
  const dialogEls = DIALOGS.map(([id]) => document.getElementById(id)).filter(Boolean);
  const inDialog = t => dialogEls.some(d => d.contains(t));
  const visible = el => !!(el && el.isConnected && el.getClientRects().length);
  // Pencere içindeki odaklar "açan öğe" sayılmaz (açılış anında da).
  document.addEventListener('focusin', e => { if (!inDialog(e.target)) lastOutside = e.target; }, true);

  DIALOGS.forEach(([id, cls, close]) => {
    const el = document.getElementById(id);
    if (!el) return;
    let wasOpen = el.classList.contains(cls);
    if (wasOpen) stack.push({ el, opener: null, close });
    new MutationObserver(() => {
      const isOpen = el.classList.contains(cls);
      if (isOpen === wasOpen) return;
      wasOpen = isOpen;
      if (isOpen) {
        stack.push({ el, opener: lastOutside, close });
        if (!el.contains(document.activeElement)) {
          const first = [...el.querySelectorAll(FOCUSABLE)].find(visible);
          if (first) first.focus({ preventScroll: true });
        }
      } else {
        const i = stack.findIndex(d => d.el === el);
        const entry = i > -1 ? stack.splice(i, 1)[0] : null;
        const a = document.activeElement;
        if (entry && (!a || a === document.body || el.contains(a)) && visible(entry.opener)) entry.opener.focus({ preventScroll: true });
      }
    }).observe(el, { attributes: true, attributeFilter: ['class'] });
  });

  document.addEventListener('keydown', e => {
    if (!stack.length) return;
    const top = stack[stack.length - 1];
    if (e.key === 'Escape') {
      e.preventDefault();
      top.close();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = [...top.el.querySelectorAll(FOCUSABLE)].filter(visible);
    if (!items.length) { e.preventDefault(); return; }
    const first = items[0], last = items[items.length - 1];
    if (!top.el.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
})();

// ================================================================
// SON BAKTIKLARINIZ (2026-11)
// Ziyaretçinin açtığı son ürünler (en çok 8) YALNIZ kendi cihazında
// (localStorage "mixgsm-recent-v1") tutulur; hiçbir yere gönderilmez.
// Telefon: yalnız bağlantı adı (slug) saklanır; ad/fiyat/görsel her zaman
// güncel katalogdan gelir. Laptop: katalog ancak laptop bölümüne geçince
// yüklendiği için ad + görsel adresi de saklanır; fiyat yalnız katalog
// yüklüyse (güncel değerle) gösterilir. Katalogda artık olmayan ürün
// şeritte gösterilmez. Kayıt güvenilmeyen girdi sayılır ve doğrulanır.
// ================================================================
const RECENT_KEY = 'mixgsm-recent-v1';
const RECENT_MAX = 8;
const RECENT_SLUG = /^[a-z0-9-]{1,200}$/;
let recentItems = [];
let recentRenderTimer = null;

function sanitizeRecentList(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [], seen = new Set();
  raw.slice(0, 40).forEach(it => {
    if (!it || typeof it !== 'object') return;
    const t = it.t === 'l' ? 'l' : it.t === 'p' ? 'p' : '';
    const s = typeof it.s === 'string' ? it.s : '';
    if (!t || !RECENT_SLUG.test(s) || seen.has(t + s) || out.length >= RECENT_MAX) return;
    seen.add(t + s);
    const entry = { t, s };
    if (t === 'l') {
      entry.b = typeof it.b === 'string' ? it.b.slice(0, 60) : '';
      entry.m = typeof it.m === 'string' ? it.m.slice(0, 120) : '';
      const img = typeof it.i === 'string' ? it.i : '';
      entry.i = img.startsWith(LAPTOP_IMAGES_PREFIX) && /^[A-Za-z0-9._%-]+$/.test(img.slice(LAPTOP_IMAGES_PREFIX.length)) ? img : '';
    }
    out.push(entry);
  });
  return out;
}
try { recentItems = sanitizeRecentList(JSON.parse(localStorage.getItem(RECENT_KEY) || '[]')); } catch (e) { recentItems = []; }

function saveRecent() {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(recentItems)); } catch (e) { /* gizli sekme / kota: yalnız bu oturumda */ }
}

function recordRecentView(type, p) {
  try {
    if (!p) return;
    const entry = type === 'l'
      ? { t: 'l', s: laptopSlugOf(p), b: String(p.brand || ''), m: String(p.model || ''), i: String(p.img || '').trim() }
      : { t: 'p', s: productSlug(p) };
    const clean = sanitizeRecentList([entry].concat(recentItems.filter(x => !(x.t === entry.t && x.s === entry.s))));
    if (!clean.length || clean[0].s !== entry.s) return;      // geçersiz kayıt eklenmez
    recentItems = clean;
    saveRecent();
    // Şerit, açılış geçişi bittikten sonra yenilenir (tıklanan kutu yerinde kalsın).
    clearTimeout(recentRenderTimer);
    recentRenderTimer = setTimeout(renderRecentStrip, 700);
  } catch (e) {}
}

function recentTileHtml(type, slug, brand, name, imgHtml, priceText) {
  const label = [brand, name].filter(Boolean).join(' ');
  return '<button type="button" class="recent-tile" data-recent-type="' + type + '" data-recent-slug="' + escapeHtml(slug) + '" aria-label="' + escapeHtml(label) + ' ürününü görüntüle">'
    + '<span class="recent-thumb">' + imgHtml + '</span>'
    + '<span class="recent-text">'
    + (brand ? '<span class="recent-brand">' + escapeHtml(brand) + '</span>' : '')
    + '<span class="recent-name">' + escapeHtml(name) + '</span>'
    + (priceText ? '<span class="recent-price">' + escapeHtml(priceText) + '</span>' : '')
    + '</span></button>';
}

function renderRecentStrip() {
  const sec = document.getElementById('recentStrip');
  const track = document.getElementById('recentTrack');
  if (!sec || !track) return;
  const laptopsLoaded = typeof LaptopStore !== 'undefined' && Array.isArray(LaptopStore.products) && LaptopStore.products.length > 0;
  const tiles = [];
  recentItems.forEach(it => {
    if (it.t === 'p') {
      if (!Array.isArray(products) || !products.length) return;
      const idx = findProductBySlug(it.s);
      const p = idx > -1 ? products[idx] : null;
      if (!p || isNonProductRow(p)) return;
      const price = p.stock === 'OUT' ? 'Tükendi' : p.p === null ? 'Fiyat için sorun' : fmt(p.p) + ' TL';
      tiles.push(recentTileHtml('p', it.s, p.b, p.m, autoImageMarkup(p), price));
    } else {
      const idx = laptopsLoaded ? findLaptopBySlug(it.s) : -1;
      if (laptopsLoaded && idx < 0) return;                    // katalogdan kalkmış
      const p = idx > -1 ? LaptopStore.products[idx] : null;
      const brand = p ? (p.brand || '') : it.b;
      const name = p ? (p.model || 'Laptop') : (it.m || 'Laptop');
      const imgUrl = p ? laptopProductImageOrFallback(p) : (it.i || LAPTOP_FALLBACK_IMAGE);
      const price = !p ? '' : isLaptopSold(p) ? 'Satıldı' : p.price === null ? 'Fiyat için sorun' : fmt(p.price) + ' TL';
      const imgHtml = '<img ' + laptopStageImgAttrs(imgUrl, 'sm') + ' alt="' + escapeHtml([brand, name].filter(Boolean).join(' ')) + '" loading="lazy" decoding="async">';
      tiles.push(recentTileHtml('l', it.s, brand, name, imgHtml, price));
    }
  });
  sec.hidden = !tiles.length;
  const sig = tiles.join('');
  if (track.dataset.sig === sig) return;                       // aynıysa DOM'a dokunma
  track.dataset.sig = sig;
  track.innerHTML = sig;
}

(function initRecentStrip() {
  const sec = document.getElementById('recentStrip');
  const track = document.getElementById('recentTrack');
  if (!sec || !track) return;

  track.addEventListener('click', e => {
    const tile = e.target.closest ? e.target.closest('.recent-tile') : null;
    if (!tile || !track.contains(tile)) return;
    const slug = tile.dataset.recentSlug || '';
    if (!RECENT_SLUG.test(slug)) return;
    if (tile.dataset.recentType === 'p') {
      const i = findProductBySlug(slug);
      if (i > -1) openProduct(i);
      return;
    }
    if (activateStorefrontFn) activateStorefrontFn('laptop');
    const i = LaptopStore.products.length ? findLaptopBySlug(slug) : -1;
    if (i > -1) { openLaptopProduct(i); return; }
    // Laptop kataloğu henüz yüklenmedi: adres ürün bağlantısına çevrilir,
    // katalog gelince mevcut akış (maybeOpenLaptopFromHash) pencereyi açar.
    try { history.pushState({ laptopSlug: slug, pushed: true }, '', location.pathname + location.search + '#laptop/' + slug); } catch (err) {}
  });

  // Laptop görseli yüklenemezse bir kez ortak "görsel yok" dosyasına düşer.
  track.addEventListener('error', e => {
    const t = e.target;
    if (!t || t.tagName !== 'IMG' || !t.closest('[data-recent-type="l"]')) return;
    if (t.dataset.recentFallback) return;
    t.dataset.recentFallback = '1';
    t.src = LAPTOP_FALLBACK_IMAGE;
  }, true);

  const clearBtn = document.getElementById('recentClear');
  if (clearBtn) clearBtn.addEventListener('click', () => {
    recentItems = [];
    try { localStorage.removeItem(RECENT_KEY); } catch (e) {}
    renderRecentStrip();
  });

  // Katalog verisi geldikçe (telefon / laptop ızgarası dolunca) şerit güncellenir.
  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; renderRecentStrip(); });
  };
  ['grid', 'laptopGrid'].forEach(id => {
    const el = document.getElementById(id);
    if (el) new MutationObserver(schedule).observe(el, { childList: true });
  });
  schedule();
})();

// ================================================================
// ZİYARET SAYACI (2026-11) — Cloudflare Web Analytics (çerezsiz).
// Sayaç anahtarı index.html'deki <meta name="mixgsm-sayac" content="...">
// etiketinden okunur. Anahtar boşsa ya da biçimi uymuyorsa HİÇBİR ŞEY
// yüklenmez. Yalnız gerçek sitede (mixgsm.tr) çalışır; test/önizleme
// ziyaretleri sayılmaz. Sayaç çerez kullanmaz, cihaza kayıt bırakmaz.
// CSP: script-src static.cloudflareinsights.com, connect-src
// cloudflareinsights.com (index.html'deki CSP meta etiketinde izinli).
// ================================================================
(function initVisitCounter() {
  try {
    const meta = document.querySelector('meta[name="mixgsm-sayac"]');
    const token = meta ? String(meta.getAttribute('content') || '').trim() : '';
    if (!/^[a-f0-9]{32}$/i.test(token)) return;
    if (location.hostname !== 'mixgsm.tr' && location.hostname !== 'www.mixgsm.tr') return;
    // PERFORMANS: sayac betigi acilista ~0,3 sn'lik tek uzun is yapiyordu ve sayfanin
    // ilk etkilesimiyle yarisiyordu. Sayfa tamamen yuklenip tarayici bosa ciktiginda
    // (en gec 4 sn) yuklenir; ziyaret yine sayilir, yukleme zamanlari tarayicinin
    // kendi kayitlarindan okunur.
    const load = () => {
      const s = document.createElement('script');
      s.defer = true;
      s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
      s.setAttribute('data-cf-beacon', JSON.stringify({ token: token }));
      document.head.appendChild(s);
    };
    const whenIdle = () => (typeof window.requestIdleCallback === 'function'
      ? window.requestIdleCallback(load, { timeout: 4000 })
      : setTimeout(load, 2000));
    if (document.readyState === 'complete') whenIdle();
    else window.addEventListener('load', whenIdle, { once: true });
  } catch (e) {}
})();


// ================================================================
// TAKSIT 2026-12-05: ana sayfa "Taksit Hesaplama" bolumu (#taksitHesapla).
// HESAP: pesin + pesin*%vade + (pesin*%vade)*%vade, 100 TL'ye yukari yuvarlanir.
// ORANLAR taksit/taksit.js ile AYNI olmali (scripts/tests/taksit.test.js kontrol eder).
// ================================================================
const TAKSIT_VADE = { 2: 9, 3: 11, 4: 14, 5: 16, 6: 18, 7: 20, 8: 22 };
(function initHomeTaksit() {
  const input = document.getElementById('tkFiyat');
  const monthsBox = document.getElementById('tkMonths');
  if (!input || !monthsBox) return;
  const aylar = Object.keys(TAKSIT_VADE).map(Number);
  let sel = 3;
  const tl = n => Math.round(n).toLocaleString('tr-TR') + ' ₺';
  const hesapla = (pesin, ay) => {
    const r = TAKSIT_VADE[ay] / 100;
    const a = pesin * r;
    const toplam = Math.ceil((pesin + a + a * r) / 100) * 100;
    return { toplam, aylik: toplam / ay };
  };
  aylar.forEach(m => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = String(m);
    b.dataset.m = String(m);
    b.setAttribute('aria-label', m + ' taksit');
    monthsBox.appendChild(b);
  });
  const fiyat = () => parseInt(input.value.replace(/\D/g, ''), 10) || 0;
  function ciz() {
    const p = fiyat();
    monthsBox.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.m === sel)));
    document.getElementById('tkRLbl').textContent = sel + ' taksit · aylık';
    const tbody = document.getElementById('tkTbl');
    tbody.textContent = '';
    const wa = document.getElementById('tkWa');
    if (!p) {
      document.getElementById('tkMonthly').textContent = '—';
      document.getElementById('tkTotal').textContent = '—';
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 3; td.className = 'tk-empty';
      td.textContent = 'Fiyatı yazınca tüm seçenekler burada görünür.';
      tr.appendChild(td); tbody.appendChild(tr);
      wa.href = 'https://wa.me/905424818255?text=' + encodeURIComponent('Merhaba, kredi kartı taksit hakkında bilgi almak istiyorum.');
      return;
    }
    const h = hesapla(p, sel);
    document.getElementById('tkMonthly').textContent = tl(h.aylik) + ' / ay';
    document.getElementById('tkTotal').textContent = tl(h.toplam);
    aylar.forEach(m => {
      const x = hesapla(p, m);
      const tr = document.createElement('tr');
      tr.dataset.m = String(m);
      if (m === sel) tr.className = 'on';
      [m + ' taksit', tl(x.aylik), tl(x.toplam)].forEach(t => { const td = document.createElement('td'); td.textContent = t; tr.appendChild(td); });
      tbody.appendChild(tr);
    });
    wa.href = 'https://wa.me/905424818255?text=' + encodeURIComponent(
      'Merhaba, peşin fiyatı ' + tl(p) + ' olan ürünü ' + sel + ' taksitle (' + sel + ' × ' + tl(h.aylik) + ', toplam ' + tl(h.toplam) + ') almak istiyorum.');
  }
  input.addEventListener('input', () => {
    const d = input.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 8);
    input.value = d ? parseInt(d, 10).toLocaleString('tr-TR') : '';
    ciz();
  });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); });
  monthsBox.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { sel = +b.dataset.m; ciz(); } });
  document.getElementById('tkTbl').addEventListener('click', e => { const tr = e.target.closest('tr[data-m]'); if (tr) { sel = +tr.dataset.m; ciz(); } });
  ciz();
})();

})();
