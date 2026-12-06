/* Logo ve kampüs görseli yardımcıları */

// Üniversite logosu: img/banu-logo.webp (192 px, ~10 KB). Dosya yüklenemezse basit bir SVG amblem çizilir.
window.banuLogoSVG = function () {
  return `
<svg viewBox="0 0 64 64" class="logo-svg" aria-hidden="true">
  <circle cx="32" cy="32" r="30" fill="#fff" stroke="#1d70b8" stroke-width="3"/>
  <circle cx="32" cy="32" r="23" fill="none" stroke="#1d70b8" stroke-width="1.5"/>
  <text x="32" y="41" text-anchor="middle" font-size="24" font-weight="800" fill="#1d70b8" font-family="Segoe UI,Arial">Ü</text>
</svg>`;
};
window.banuLogo = function () {
  return `<img class="logo-img" src="img/banu-logo.webp" width="192" height="187" decoding="async"
            alt="Bandırma Onyedi Eylül Üniversitesi logosu" onerror="this.outerHTML = window.banuLogoSVG()">`;
};

/* Gerçek kampüs görseli (img/kampus.webp). Hava durumu efektleri CSS filtreleri ve katmanlarla uygulanır:
   hava-kar → gökyüzü griler, yer beyazlar · hava-yagmur → renkler solar · hava-sis → puslanır */
window.kampusFoto = function (id) {
  return '<div class="kf kf-' + id + '">' +
    '<img class="kf-img" src="img/kampus.webp" width="1628" height="500" decoding="async" ' +
    'alt="Bandırma Onyedi Eylül Üniversitesi kampüsü" draggable="false">' +
    '<div class="kf-kar"></div><div class="kf-sis"></div>' +
    '</div>';
};
