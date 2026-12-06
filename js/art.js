// Bandırma Onyedi Eylül Üniversitesi Merkez Yerleşkesi çizimi (SVG, elle çizildi).
// Rektörlük binası, Denizcilik Fakültesi (radarlı), yeşil kemer çatılı spor salonu,
// bayraklar, ağaçlar ve yerleşke giriş tabelası.
// Hava durumu <html> sınıflarıyla çizimi değiştirir:
//   hava-kar     → çatılarda, ağaçlarda ve çimlerde kar
//   hava-yagmur  → koyu bulutlar ve su birikintileri
//   hava-sis     → sis perdesi
//   gece         → koyu gökyüzü, ay, yıldızlar, yanan pencereler ve sokak lambaları
window.kampusSVG = function (id = 'a') {
  const uzun = id === 'hero';
  const H = uzun ? 350 : 300;
  const ZEMIN = 262;

  const pencereler = (x0, y0, kol, sat, w, h, dx, dy) => {
    let s = '';
    for (let r = 0; r < sat; r++)
      for (let c = 0; c < kol; c++)
        s += `<rect class="a-pencere" style="animation-delay:${((r * kol + c) * 0.37) % 5}s" x="${x0 + c * dx}" y="${y0 + r * dy}" width="${w}" height="${h}" rx="1"/>`;
    return s;
  };
  const agac = (x, y, r) => `
    <g class="a-agac-g">
      <rect x="${x - 2}" y="${y}" width="4" height="${r + 6}" class="a-govde"/>
      <circle cx="${x}" cy="${y - r * 0.2}" r="${r}" class="a-agac"/>
      <path class="a-kar" d="M${x - r * 0.9} ${y - r * 0.55}q${r * 0.9} ${-r * 1.15} ${r * 1.8} 0q${-r * 0.9} ${-r * 0.35} ${-r * 1.8} 0z"/>
    </g>`;
  const yildizlar = Array.from({ length: 22 }, (_, i) =>
    `<circle class="a-yildiz" cx="${(i * 97) % 740 + 10}" cy="${(i * 53) % 120 + 12}" r="${i % 3 === 0 ? 1.6 : 1}" style="animation-delay:${(i % 7) * 0.4}s"/>`).join('');
  const kar = (x, y, w) => `<rect class="a-kar" x="${x - 2}" y="${y - 5}" width="${w + 4}" height="6" rx="3"/>`;

  return `
<svg class="kampus-art" viewBox="0 0 760 ${H}" preserveAspectRatio="xMaxYMax meet" role="img"
     aria-label="Bandırma Onyedi Eylül Üniversitesi Merkez Yerleşkesi çizimi">
  <defs>
    <linearGradient id="${id}-gece" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0b1a36"/><stop offset="1" stop-color="#27406b"/>
    </linearGradient>
    <linearGradient id="${id}-cam" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="var(--art-cam1)"/><stop offset="1" stop-color="var(--art-cam2)"/>
    </linearGradient>
    <radialGradient id="${id}-isik"><stop offset="0" stop-color="#fde68a" stop-opacity=".9"/><stop offset="1" stop-color="#fde68a" stop-opacity="0"/></radialGradient>
  </defs>

  <!-- gece gökyüzü, ay, yıldızlar -->
  <rect class="a-gece-gok" x="0" y="0" width="760" height="${ZEMIN}" fill="url(#${id}-gece)"/>
  <g class="a-gece-ogeler">${yildizlar}
    <circle cx="600" cy="62" r="20" fill="#fef3c7"/><circle cx="610" cy="56" r="18" class="a-ay-golge"/>
  </g>

  <!-- güneş ve bulutlar -->
  <circle cx="600" cy="62" r="28" class="a-sun"/>
  <g class="a-cloud drift-a"><path d="M90 70a16 16 0 0 1 30-7a20 20 0 0 1 37 5a13 13 0 0 1 1 26h-66a12 12 0 0 1-2-24z"/></g>
  <g class="a-cloud drift-b"><path d="M420 46a13 13 0 0 1 25-6a17 17 0 0 1 31 4a11 11 0 0 1 1 21h-55a10 10 0 0 1-2-19z"/></g>
  <g class="a-cloud a-ekbulut drift-a"><path d="M250 40a18 18 0 0 1 34-8a23 23 0 0 1 42 6a15 15 0 0 1 1 30h-76a14 14 0 0 1-2-28z"/></g>
  <g class="a-cloud a-ekbulut drift-b"><path d="M640 88a15 15 0 0 1 28-6a19 19 0 0 1 35 5a12 12 0 0 1 1 24h-62a11 11 0 0 1-2-23z"/></g>

  <!-- uzak tepeler ve Marmara ufku -->
  <path class="a-hill2" d="M0 214C70 196 140 192 210 204S350 184 430 198S580 180 660 192S730 196 760 190V${ZEMIN}H0z"/>
  <rect x="0" y="226" width="760" height="10" class="a-deniz"/>
  <path class="a-hill" d="M0 238C110 226 200 230 290 236S470 226 560 232S700 228 760 232V${ZEMIN}H0z"/>

  <!-- Denizcilik Fakültesi -->
  <g>
    <rect x="150" y="188" width="135" height="${ZEMIN - 188}" class="a-bina"/>
    <rect x="150" y="188" width="135" height="12" class="a-bant"/>
    <text x="217" y="196.5" text-anchor="middle" class="a-yazi-k">DENİZCİLİK FAKÜLTESİ</text>
    ${pencereler(158, 207, 7, 2, 12, 14, 18, 24)}
    ${kar(150, 188, 135)}
    <path d="M262 188V158M254 160h16" class="a-mast"/>
    <g class="a-radar"><path d="M252 156h20" class="a-mast"/></g>
    <circle cx="262" cy="158" r="2.5" class="a-radar-isik"/>
  </g>

  <!-- Rektörlük: sol kanat, cam kule, sağ kanat -->
  <g>
    <rect x="300" y="160" width="112" height="${ZEMIN - 160}" class="a-bina"/>
    ${pencereler(308, 172, 6, 3, 11, 16, 17, 30)}
    ${kar(300, 160, 112)}
    <rect x="488" y="160" width="112" height="${ZEMIN - 160}" class="a-bina"/>
    ${pencereler(496, 172, 6, 3, 11, 16, 17, 30)}
    ${kar(488, 160, 112)}

    <rect x="410" y="112" width="80" height="${ZEMIN - 112}" class="a-bina a-kule"/>
    <rect x="418" y="140" width="64" height="82" fill="url(#${id}-cam)" class="a-cam"/>
    <path d="M428 140v82M438 140v82M448 140v82M458 140v82M468 140v82M418 160h64M418 181h64M418 202h64" class="a-cam-cizgi"/>
    <rect x="418" y="140" width="64" height="82" class="a-cam-gece"/>
    <rect x="410" y="112" width="80" height="22" class="a-bant"/>
    <circle cx="450" cy="123" r="8" class="a-amblem"/>
    <text x="450" y="126.2" text-anchor="middle" class="a-amblem-yazi">Ü</text>
    ${kar(410, 112, 80)}
    <!-- giriş saçağı -->
    <rect x="398" y="228" width="104" height="6" rx="1.5" class="a-sacak"/>
    ${kar(398, 228, 104)}
    <path d="M406 234V${ZEMIN}M494 234V${ZEMIN}" class="a-kolon"/>
    <rect x="436" y="238" width="28" height="${ZEMIN - 238}" class="a-kapi"/>
    <text x="450" y="244.5" text-anchor="middle" class="a-yazi-k">REKTÖRLÜK</text>
  </g>

  <!-- yeşil kemer çatılı spor salonu -->
  <g>
    <rect x="615" y="214" width="128" height="${ZEMIN - 214}" class="a-bina"/>
    ${pencereler(624, 232, 6, 1, 13, 10, 20, 0)}
    <path d="M610 216Q679 166 748 216z" class="a-kemer"/>
    <path d="M622 210Q679 176 736 210" class="a-kemer-cizgi"/>
    <path d="M610 216Q679 166 748 216" class="a-kar a-kar-cizgi"/>
  </g>

  <!-- bayraklar -->
  <g>
    <path d="M362 ${ZEMIN}V176M376 ${ZEMIN}V172M390 ${ZEMIN}V176" class="a-direk"/>
    <g class="a-bayrak"><rect x="362" y="177" width="20" height="13" fill="#e30a17"/><circle cx="369" cy="183.5" r="3.6" fill="#fff"/><circle cx="370.2" cy="183.5" r="2.9" fill="#e30a17"/><circle cx="374.2" cy="183.5" r="1.1" fill="#fff"/></g>
    <g class="a-bayrak" style="animation-delay:.4s"><rect x="376" y="173" width="20" height="13" fill="#1d70b8"/><circle cx="386" cy="179.5" r="4" fill="none" stroke="#fff" stroke-width="1.2"/></g>
    <g class="a-bayrak" style="animation-delay:.8s"><rect x="390" y="177" width="20" height="13" fill="#e30a17"/><circle cx="397" cy="183.5" r="3.6" fill="#fff"/><circle cx="398.2" cy="183.5" r="2.9" fill="#e30a17"/><circle cx="402.2" cy="183.5" r="1.1" fill="#fff"/></g>
  </g>

  <!-- zemin: çim, yol -->
  <rect x="0" y="${ZEMIN}" width="760" height="${H - ZEMIN}" class="a-cim"/>
  <polygon points="430,${ZEMIN} 470,${ZEMIN} 530,${H} 370,${H}" class="a-yol"/>
  <rect x="0" y="${ZEMIN}" width="760" height="3" class="a-kaldirim"/>
  <g class="a-su">
    <ellipse cx="448" cy="${ZEMIN + 22}" rx="16" ry="3"/><ellipse cx="478" cy="${ZEMIN + 40}" rx="12" ry="2.5"/><ellipse cx="420" cy="${ZEMIN + 52}" rx="14" ry="2.6"/>
  </g>

  <!-- sokak lambaları -->
  <g>
    <path d="M340 ${ZEMIN + 4}V236h8M560 ${ZEMIN + 4}V236h-8" class="a-direk"/>
    <circle cx="349" cy="237" r="2.5" class="a-lamba"/><circle cx="551" cy="237" r="2.5" class="a-lamba"/>
    <circle cx="349" cy="240" r="16" fill="url(#${id}-isik)" class="a-lamba-isik"/>
    <circle cx="551" cy="240" r="16" fill="url(#${id}-isik)" class="a-lamba-isik"/>
  </g>

  <!-- ağaçlar -->
  ${agac(135, 248, 12)}${agac(292, 252, 9)}${agac(606, 250, 10)}${agac(752, 246, 11)}
  ${agac(330, 286, 13)}${agac(575, 290, 14)}${agac(30, 280, 15)}${agac(690, 292, 13)}

  <!-- yerleşke giriş tabelası -->
  <g>
    <rect x="96" y="${ZEMIN + 14}" width="196" height="20" rx="3" class="a-tabela"/>
    <rect x="96" y="${ZEMIN + 14}" width="6" height="20" class="a-tabela-serit"/>
    <text x="199" y="${ZEMIN + 27.5}" text-anchor="middle" class="a-tabela-yazi">BANDIRMA ONYEDİ EYLÜL ÜNİVERSİTESİ</text>
    ${kar(96, ZEMIN + 14, 196)}
  </g>

  <!-- martılar (yerleşke denize yakın) -->
  <path class="a-gull" transform="translate(200 98) scale(.8)" d="M0 0q7 -7 14 0q7 -7 14 0"/>
  <path class="a-gull" style="animation-delay:1.1s" transform="translate(520 120) scale(.6)" d="M0 0q7 -7 14 0q7 -7 14 0"/>

  <!-- sis perdesi -->
  <rect class="a-sis" x="0" y="0" width="760" height="${H}"/>
</svg>`;
};

// Üniversite logosu: img/banu-logo.png varsa onu kullan, yoksa yedek amblem.
window.banuLogoSVG = function () {
  return `
<svg viewBox="0 0 64 64" class="logo-svg" aria-hidden="true">
  <circle cx="32" cy="32" r="30" fill="#fff" stroke="#1d70b8" stroke-width="3"/>
  <circle cx="32" cy="32" r="23" fill="none" stroke="#1d70b8" stroke-width="1.5"/>
  <text x="32" y="41" text-anchor="middle" font-size="24" font-weight="800" fill="#1d70b8" font-family="Segoe UI,Arial">Ü</text>
</svg>`;
};
window.banuLogo = function () {
  return `<img class="logo-img" src="img/banu-logo.png" alt="Bandırma Onyedi Eylül Üniversitesi logosu"
            onerror="this.outerHTML = window.banuLogoSVG()">`;
};

/* Gerçek kampüs görseli (img/kampus.webp). Hava durumu efektleri CSS filtreleri ve katmanlarla uygulanır. */
window.kampusFoto = function (id) {
  return '<div class="kf kf-' + id + '">' +
    '<img class="kf-img" src="img/kampus.webp" alt="Bandırma Onyedi Eylül Üniversitesi kampüsü" draggable="false">' +
    '<div class="kf-kar"></div><div class="kf-sis"></div>' +
    '<div class="kf-gece"><span class="kf-ay"></span></div>' +
    '</div>';
};
