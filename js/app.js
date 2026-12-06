/* =========================================================
   BANÜ Öğrenci Bilgi Sistemi — uygulama
   Tüm veriler Supabase (PostgreSQL + Auth + Realtime) üzerinden gelir.
   ========================================================= */
(() => {
  'use strict';

  const C = window.UBYS_CONFIG;
  const sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KEY);
  const AKTIF = C.AKTIF_DONEM;

  const HARFLER = [['AA', 90, 4], ['BA', 85, 3.5], ['BB', 80, 3], ['CB', 75, 2.5], ['CC', 65, 2], ['DC', 58, 1.5], ['DD', 50, 1], ['FD', 40, 0.5], ['FF', 0, 0]];
  const GUNLER = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma'];
  const DEVAM_SINIRI = 14; // ders saati (demo kuralı)
  const RENKLER = ['#2563eb', '#0891b2', '#7c3aed', '#d97706', '#db2777', '#16a34a'];
  const SEKMELER = ['ana', 'sohbet', 'duyurular', 'notdurum', 'hedef', 'program', 'transkript', 'kayit'];

  const S = {
    ogr: null, kayitlar: [], ist: {}, transkript: [], siralama: null, duyurular: [],
    sekme: 'ana', donem: AKTIF, kanal: null, mesajlar: [], mesajlarYuklendi: false,
    duyuruFiltre: 'Tümü', hedefler: {}, menuHaftaKaydir: 0,
  };

  /* ---------------- yardımcılar ---------------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const trUp = (s) => String(s ?? '').toLocaleUpperCase('tr-TR');
  const harfNotu = (p) => (p == null || isNaN(p) ? null : HARFLER.find((h) => p >= h[1])[0]);
  const katsayi = (h) => (HARFLER.find((x) => x[0] === h) || [])[2];
  const fmtNot = (p) => (p == null ? '' : Number(p) % 1 === 0 ? String(Number(p)) : Number(p).toFixed(2));
  const fmtPara = (n) => Number(n).toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' });
  const hocaAd = (h) => (h ? `${h.unvan} ${h.ad} ${trUp(h.soyad)}` : '—');
  const donemSira = (d) => { const [y, t] = d.split(' '); return parseInt(y, 10) * 2 + (t === 'Bahar' ? 1 : 0); };
  const harfRozet = (h, ek = '') => (h ? `<span class="harf-rozet h-${h}">${h}${ek}</span>` : '');
  const isoGun = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  function fmtTarih(ts, { saat = true, satir = false } = {}) {
    if (!ts) return '';
    const d = new Date(ts);
    const t = `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
    if (!saat) return t;
    const s = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    return satir ? `${t}<br>${s}` : `${t} ${s.slice(0, 5)}`;
  }

  function toast(mesaj, tip = 'ok') {
    const el = document.createElement('div');
    el.className = 'toast ' + (tip === 'hata' ? 'hata-t' : 'ok');
    el.innerHTML = `<i class="fa-solid ${tip === 'hata' ? 'fa-circle-exclamation' : 'fa-circle-check'}"></i><span>${esc(mesaj)}</span>`;
    $('#toastlar').append(el);
    setTimeout(() => { el.style.transition = 'opacity .3s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, 3400);
  }

  function modalAc(baslik, ikon, govde, { genis = false } = {}) {
    modalKapat();
    const arka = document.createElement('div');
    arka.className = 'modal-arka';
    arka.innerHTML = `
      <div class="modal ${genis ? 'genis' : ''}" role="dialog" aria-modal="true" aria-label="${esc(baslik)}">
        <div class="modal-bas"><h3><i class="${ikon}"></i> ${esc(baslik)}</h3>
          <button class="kapat" aria-label="Kapat"><i class="fa-solid fa-xmark"></i></button></div>
        <div class="modal-govde">${govde}</div>
      </div>`;
    arka.addEventListener('click', (e) => { if (e.target === arka || e.target.closest('.kapat')) modalKapat(); });
    document.body.append(arka);
    return $('.modal-govde', arka);
  }
  const modalKapat = () => $$('.modal-arka').forEach((m) => m.remove());

  function supabaseHata(error, varsayilan = 'İşlem başarısız oldu.') {
    console.error(error);
    if (!error) return varsayilan;
    if (error.code === '23505') return 'Bu kayıt zaten mevcut.';
    return error.message || varsayilan;
  }

  /* ---------------- tema ---------------- */
  // Koyu (gece) tema kapatıldı: site her zaman açık temada görünür.
  document.documentElement.classList.remove('koyu');
  localStorage.removeItem('ubys-tema');
  function temaIkonu() {}

  /* =========================================================
     GİRİŞ / ÇIKIŞ
     ========================================================= */
  function girisGoster() {
    if (S.kanal) { sb.removeChannel(S.kanal); S.kanal = null; }
    Object.assign(S, { ogr: null, kayitlar: [], mesajlar: [], mesajlarYuklendi: false, donem: AKTIF, hedefler: {} });
    modalKapat();
    $('#yukleniyor').hidden = true;
    $('#uygulama').hidden = true;
    $('#giris').hidden = false;
    history.replaceState(null, '', location.pathname);
    setTimeout(() => $('#g-eposta').focus(), 50);
  }

  function girisHata(m) {
    const h = $('#giris-hata');
    h.textContent = m;
    h.hidden = false;
    const k = $('.giris-kart');
    k.classList.remove('salla'); void k.offsetWidth; k.classList.add('salla');
  }

  $('#giris-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('#giris-hata').hidden = true;
    let eposta = $('#g-eposta').value.trim().toLowerCase();
    const sifre = $('#g-sifre').value;
    if (!eposta || !sifre) return girisHata('E-posta ve şifre alanlarını doldurun.');
    if (!eposta.includes('@')) eposta += C.OGRENCI_EPOSTA_UZANTISI;
    if (!eposta.endsWith(C.OGRENCI_EPOSTA_UZANTISI)) return girisHata(`Lütfen ${C.OGRENCI_EPOSTA_UZANTISI} uzantılı öğrenci e-postanı kullan.`);

    const btn = $('#giris-btn');
    btn.disabled = true; btn.querySelector('span').textContent = 'Giriş yapılıyor…';
    const { error } = await sb.auth.signInWithPassword({ email: eposta, password: sifre });
    btn.disabled = false; btn.querySelector('span').textContent = 'Giriş Yap';
    if (error) {
      return girisHata(/invalid login/i.test(error.message) ? 'E-posta veya şifre hatalı.' : 'Giriş yapılamadı: ' + error.message);
    }
    $('#g-sifre').value = '';
    await paneliAc();
  });

  $('#sifre-goster').addEventListener('click', () => {
    const i = $('#g-sifre');
    const goster = i.type === 'password';
    i.type = goster ? 'text' : 'password';
    $('#sifre-goster').innerHTML = `<i class="fa-regular ${goster ? 'fa-eye-slash' : 'fa-eye'}"></i>`;
  });
  ['keyup', 'keydown'].forEach((ev) => $('#g-sifre').addEventListener(ev, (e) => {
    if (e.getModifierState) $('#capslock').hidden = !e.getModifierState('CapsLock');
  }));

  async function cikisYap() {
    await sb.auth.signOut();
    girisGoster();
    toast('Güvenli şekilde çıkış yapıldı.');
  }

  /* =========================================================
     VERİ YÜKLEME
     ========================================================= */
  async function paneliAc() {
    $('#giris').hidden = true;
    $('#yukleniyor').hidden = false;
    try {
      await verileriYukle();
    } catch (err) {
      console.error(err);
      await sb.auth.signOut();
      girisGoster();
      girisHata(err.message || 'Veriler yüklenemedi.');
      return;
    }
    $('#yukleniyor').hidden = true;
    $('#uygulama').hidden = false;
    temaIkonu();
    heroCiz();
    sekmeAc(location.hash.slice(1) || 'ana');
    havaUygula();
    mesajKanaliniAc();
  }

  async function verileriYukle() {
    const [o, k, i, t, s, d] = await Promise.all([
      sb.from('ogrenciler').select('*, bolum:bolumler(*), danisman:ogretim_uyeleri(*)').maybeSingle(),
      sb.from('kayitlar').select('id, devamsizlik, ders:dersler(*, hoca:ogretim_uyeleri(unvan, ad, soyad), sinavlar(*), saatler:ders_saatleri(*)), notlar(*)'),
      sb.rpc('ders_istatistikleri'),
      sb.rpc('transkriptim'),
      sb.rpc('benim_siralamam'),
      sb.from('duyurular').select('*').order('tarih', { ascending: false }),
    ]);
    for (const r of [o, k, i, t, s, d]) if (r.error) throw r.error;
    if (!o.data) throw new Error('Bu hesap bir öğrenci kaydıyla eşleşmiyor.');
    S.ogr = o.data;
    S.kayitlar = k.data;
    S.kayitlar.forEach((x) => x.ders.sinavlar.sort((a, b) => a.sira - b.sira));
    S.ist = Object.fromEntries(i.data.map((x) => [x.sinav_id, x]));
    S.transkript = t.data;
    S.siralama = s.data?.[0] || null;
    S.duyurular = d.data;
  }

  // Bir dersin ilan edilmiş notlarından ağırlıklı ortalama
  function dersSonuc(k) {
    let top = 0, ag = 0;
    k.ders.sinavlar.forEach((s) => {
      const n = k.notlar.find((x) => x.sinav_id === s.id);
      if (n) { top += (n.girmedi ? 0 : Number(n.puan)) * s.agirlik; ag += s.agirlik; }
    });
    return { ort: ag ? top / ag : null, ilanAgirlik: ag, bilinenPuan: top / 100, tamam: ag === 100 };
  }

  const aktifKayitlar = (donem = AKTIF) =>
    S.kayitlar.filter((k) => k.ders.donem === donem)
      .sort((a, b) => (a.ders.bolum_id ? 1 : 0) - (b.ders.bolum_id ? 1 : 0) || a.ders.kod.localeCompare(b.ders.kod, 'tr'));
  const donemler = () => [...new Set(S.kayitlar.map((k) => k.ders.donem))].sort((a, b) => donemSira(b) - donemSira(a));

  /* =========================================================
     HERO
     ========================================================= */
  function heroCiz() {
    const o = S.ogr;
    const sir = S.siralama;
    $('#h-ad').innerHTML = `${esc(o.ad)}<br>${esc(trUp(o.soyad))}`;
    const cip = (ikon, renk, baslik, deger, ek = '') => `
      <div class="cip"><span class="ikon-kutu ${renk}"><i class="${ikon}"></i></span>
        <div><small>${baslik}</small><b>${deger}</b></div>${ek}</div>`;
    $('#cipler').innerHTML =
      cip('fa-solid fa-graduation-cap', 'mavi', 'Eğitim Seviyesi', `${o.sinif}. Sınıf`) +
      cip('fa-solid fa-bookmark', 'mor', 'Bölüm', esc(o.bolum.ad)) +
      cip('fa-solid fa-chart-line', 'yesil', 'Genel Ortalama',
        sir?.gno != null ? `${Number(sir.gno).toFixed(2)} <small style="display:inline;font-weight:600">· bölümde ${sir.bolum_sira}/${sir.bolum_mevcut}</small>` : '—') +
      cip('fa-solid fa-user-tie', 'turuncu', 'Danışman', esc(hocaAd(o.danisman)),
        `<button class="sohbet-mini" data-sekme="sohbet"><i class="fa-solid fa-comments"></i> Sohbet</button>`);
  }

  /* ---------- hava durumu: kampüs çizimi canlı havaya göre değişir ---------- */
  // Hava rozetine tıklayınca önizleme modları arasında geçilir (sunum için).
  // Akşam olunca kampüs görseli kararmaz; gece sadece rozetteki ikonda (ay) belli olur.
  const HAVA_MODLARI = ['canli', 'kar', 'yagmur', 'acik'];
  let havaCanli = null;
  let havaMod = 'canli';

  const kodCoz = (kod) =>
    kod === 0 ? { ad: 'Açık', ikon: 'fa-sun', tur: 'acik' } :
    kod <= 3 ? { ad: 'Parçalı bulutlu', ikon: 'fa-cloud-sun', tur: 'bulut' } :
    kod <= 48 ? { ad: 'Sisli', ikon: 'fa-smog', tur: 'sis' } :
    kod <= 67 ? { ad: 'Yağmurlu', ikon: 'fa-cloud-rain', tur: 'yagmur' } :
    kod <= 77 ? { ad: 'Karlı', ikon: 'fa-snowflake', tur: 'kar' } :
    kod <= 82 ? { ad: 'Sağanak', ikon: 'fa-cloud-showers-heavy', tur: 'yagmur' } :
    kod <= 86 ? { ad: 'Kar sağanağı', ikon: 'fa-snowflake', tur: 'kar' } :
    { ad: 'Fırtınalı', ikon: 'fa-cloud-bolt', tur: 'yagmur' };

  async function havaDurumu() {
    try {
      const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=40.35&longitude=27.97&current=temperature_2m,weather_code,wind_speed_10m,is_day&timezone=Europe%2FIstanbul');
      const j = await r.json();
      havaCanli = { ...kodCoz(j.current.weather_code), sicaklik: j.current.temperature_2m, ruzgar: j.current.wind_speed_10m, gunduz: j.current.is_day === 1 };
    } catch {
      havaCanli = null;
    }
    havaUygula();
  }

  function havaUygula() {
    const onizleme = havaMod !== 'canli';
    let h = havaCanli ? { ...havaCanli } : { ad: '', ikon: 'fa-cloud', tur: 'acik', gunduz: true, sicaklik: null, ruzgar: null };
    if (havaMod === 'kar') h = { ...h, ad: 'Karlı', ikon: 'fa-snowflake', tur: 'kar', gunduz: true, sicaklik: -2 };
    if (havaMod === 'yagmur') h = { ...h, ad: 'Yağmurlu', ikon: 'fa-cloud-rain', tur: 'yagmur', gunduz: true, sicaklik: 9 };
    if (havaMod === 'acik') h = { ...h, ad: 'Güneşli', ikon: 'fa-sun', tur: 'acik', gunduz: true, sicaklik: 16 };
    if (!h.gunduz && h.ikon === 'fa-sun') h.ikon = 'fa-moon';

    const cl = document.documentElement.classList;
    ['hava-acik', 'hava-bulut', 'hava-yagmur', 'hava-kar', 'hava-sis', 'gece'].forEach((c) => cl.remove(c));
    cl.add('hava-' + h.tur);
    parcaciklar(['kar', 'yagmur'].includes(h.tur) ? h.tur : '');

    const el = $('#hava');
    if (!havaCanli && !onizleme) { el.hidden = true; return; }
    el.innerHTML = `<span class="hava-ikon" style="${h.gunduz ? '' : 'background:linear-gradient(135deg,#312e81,#1e3a8a)'}"><i class="fa-solid ${h.ikon}"></i></span>
      <div><b>${h.sicaklik != null ? Math.round(h.sicaklik) + '°' : ''}</b> <span>${h.ad}</span>${onizleme ? '<span class="onizleme">ÖNİZLEME</span>' : ''}
      <small><i class="fa-solid fa-location-dot"></i> BANÜ Merkez Yerleşke${!onizleme && h.ruzgar != null ? ` · rüzgâr ${Math.round(h.ruzgar)} km/s` : ''}</small></div>`;
    el.hidden = false;
  }

  function parcaciklar(tur) {
    $$('[data-parcacik]').forEach((kap) => {
      kap.className = 'hero-parcacik ' + tur;
      if (!tur) { kap.innerHTML = ''; return; }
      kap.innerHTML = Array.from({ length: tur === 'kar' ? 60 : 45 }, () => {
        const s = tur === 'kar' ? 3 + Math.random() * 5 : 2;
        return `<span style="left:${Math.random() * 105}%;width:${s}px;height:${s}px;opacity:${0.6 + Math.random() * 0.4};animation-duration:${(tur === 'kar' ? 7 : 0.9) + Math.random() * (tur === 'kar' ? 5 : 0.8)}s;animation-delay:${-Math.random() * 10}s"></span>`;
      }).join('');
    });
  }

  /* =========================================================
     SEKMELER
     ========================================================= */
  function sekmeAc(ad) {
    if (!SEKMELER.includes(ad)) ad = 'ana';
    S.sekme = ad;
    history.replaceState(null, '', '#' + ad);
    $$('#sekmeler button').forEach((b) => b.classList.toggle('aktif', b.dataset.sekme === ad));
    const ic = $('#icerik');
    ic.style.animation = 'none'; void ic.offsetWidth; ic.style.animation = '';
    ({ ana: anaSayfa, sohbet: sohbetSayfa, duyurular: duyurularSayfa, notdurum: notDurumSayfa, hedef: hedefSayfa, program: programSayfa, transkript: transkriptSayfa, kayit: kayitOnaySayfa })[ad]();
    if (ad === 'sohbet') $('#sohbet-rozet').hidden = true;
  }

  /* ---------------- ANA SAYFA ---------------- */
  function anaSayfa() {
    const kayitlar = aktifKayitlar(S.donem);
    $('#icerik').innerHTML = `
      <div class="izgara-ana">
        <section class="kart panel">
          <div class="panel-baslik">
            <h2><span class="ikon-kutu"><i class="fa-solid fa-book"></i></span> Derslerim</h2>
            <select class="donem-sec" id="donem-sec" aria-label="Dönem seç">
              ${donemler().map((d) => `<option value="${esc(d)}" ${d === S.donem ? 'selected' : ''}>${esc(trUp(d))} DÖNEMİ</option>`).join('')}
            </select>
          </div>
          <div class="ders-izgara">${kayitlar.map(dersKarti).join('') || '<p class="bos">Bu dönemde kayıtlı ders yok.</p>'}</div>
        </section>
        <div class="sag-kolon">
          ${duyuruKarti(5)}
          <section class="kart panel" id="mini-yemek"><div class="skeleton" style="height:120px"></div></section>
          <section class="kart panel" id="mini-kart"><div class="skeleton" style="height:140px"></div></section>
        </div>
      </div>`;
    $('#donem-sec').onchange = (e) => { S.donem = e.target.value; anaSayfa(); };
    yemekMini();
    kartMini();
  }

  function dersKarti(k) {
    const d = k.ders;
    const r = dersSonuc(k);
    const harf = harfNotu(r.ort);
    const satirlar = d.sinavlar.map((s) => {
      const n = k.notlar.find((x) => x.sinav_id === s.id);
      const ist = S.ist[s.id];
      const notHtml = !n ? '' : n.girmedi ? '<span class="not-deger gm" title="Sınava girmedi">GM</span>'
        : `<span class="not-deger ${n.puan < 50 ? 'dusuk' : ''}">${fmtNot(n.puan)}</span>`;
      return `<tr class="${n && !n.girmedi ? 'tikla' : ''}" data-analiz="${k.id}:${s.id}" ${n && !n.girmedi ? 'title="Sınav analizini görmek için tıkla"' : ''}>
          <td>${esc(s.tur)}<br><span class="soluk">(% ${s.agirlik})</span></td>
          <td>${notHtml}</td>
          <td>${ist ? fmtNot(ist.ortalama) : ''}</td>
          <td>${n ? fmtTarih(s.ilan_tarihi, { satir: true }) : ''}</td>
          <td>${fmtTarih(s.sinav_tarihi, { satir: true })}</td></tr>`;
    }).join('');
    const devamOran = Math.min(1, k.devamsizlik / DEVAM_SINIRI);
    const devamRenk = devamOran > 0.7 ? '#dc2626' : devamOran > 0.4 ? '#f59e0b' : '#16a34a';
    return `
      <article class="ders-kart">
        <div class="dk-ust">
          <div class="dk-satir">
            <span class="dk-kod">${esc(d.kod)}</span>
            <span class="rozet ${d.ogretim_turu === 'Uzaktan' ? 'yesil' : 'mavi'}">${esc(d.ogretim_turu)}</span>
            <span class="dk-harf">${r.tamam ? harfRozet(harf) : ''}</span>
          </div>
          <div class="dk-ad">${esc(d.ad)} · ${d.akts} AKTS</div>
          <div class="dk-hoca">${esc(hocaAd(d.hoca))}</div>
        </div>
        <div class="tablo-sar"><table class="not-tablo">
          <thead><tr><th>Sınav Türü</th><th>Not</th><th>Sınıf Ort.</th><th>İlan Tarihi</th><th>Sınav Tarihi</th></tr></thead>
          <tbody>${satirlar}</tbody></table></div>
        <div class="dk-alt">
          <span class="dk-alt-sol">
            <span class="onayli"><i class="fa-solid fa-check"></i> Onaylı</span>
            <button class="rapor-btn" data-devam="${k.id}" title="Devamsızlık: ${k.devamsizlik}/${DEVAM_SINIRI} saat">DEVAMSIZLIK RAPOR</button>
            <span class="cubuk" title="Devamsızlık ${k.devamsizlik}/${DEVAM_SINIRI} saat"><span style="width:${devamOran * 100}%;background:${devamRenk}"></span></span>
          </span>
          <span>${r.tamam ? 'Ort.' : 'Anlık ort.'} <b>${r.ort != null ? r.ort.toFixed(2) : '—'}</b> ${!r.tamam && harf ? harfRozet(harf, ' ?') : ''}</span>
        </div>
      </article>`;
  }

  function duyuruKarti(adet) {
    return `
      <section class="kart panel">
        <div class="panel-baslik">
          <h2><span class="ikon-kutu"><i class="fa-solid fa-bullhorn"></i></span> Duyurular</h2>
          <button class="link-btn" data-sekme="duyurular">Tüm Duyurular →</button>
        </div>
        <div class="duyuru-liste">${S.duyurular.slice(0, adet).map(duyuruSatir).join('')}</div>
      </section>`;
  }
  const duyuruSatir = (d) => `
    <div class="duyuru" data-duyuru>
      <span class="dot" style="background:${esc(d.renk)}"></span>
      <b>${esc(d.baslik)}</b>
      <time>${fmtTarih(d.tarih, { saat: false })}</time>
      <div class="detay"><span class="rozet" style="margin-right:6px">${esc(d.kategori)}</span>${esc(d.icerik)}</div>
    </div>`;

  async function yemekMini() {
    const el = $('#mini-yemek');
    const { data } = await sb.from('yemek_menusu').select('*').gte('tarih', isoGun(new Date())).order('tarih').limit(1);
    if (!el.isConnected) return;
    const m = data?.[0];
    const bugun = m && m.tarih === isoGun(new Date());
    el.innerHTML = `
      <div class="panel-baslik"><h3><span class="ikon-kutu"><i class="fa-solid fa-utensils"></i></span>
        ${bugun ? 'Bugün Yemekhanede' : m ? `${GUNLER[new Date(m.tarih).getDay() - 1] || ''} Menüsü` : 'Yemek Menüsü'}</h3>
        <button class="link-btn" data-islem="yemek">Haftalık →</button></div>
      ${m ? `<div class="mini-menu">
        <div><i class="fa-solid fa-mug-hot"></i> ${esc(m.corba)}</div>
        <div><i class="fa-solid fa-drumstick-bite"></i> ${esc(m.ana_yemek)}</div>
        <div><i class="fa-solid fa-bowl-rice"></i> ${esc(m.yardimci)}</div>
        <div><i class="fa-solid fa-ice-cream"></i> ${esc(m.tatli)}</div>
        <div class="soluk"><i class="fa-solid fa-fire"></i> ${m.kalori} kcal · ${fmtTarih(m.tarih, { saat: false })}</div></div>`
        : '<p class="bos">Menü bulunamadı.</p>'}`;
  }

  async function kartMini() {
    const el = $('#mini-kart');
    const { data } = await sb.rpc('kart_bakiyem');
    if (!el.isConnected) return;
    el.innerHTML = `
      <div class="panel-baslik"><h3><span class="ikon-kutu"><i class="fa-regular fa-credit-card"></i></span> Kampüs Kart</h3>
        <button class="link-btn" data-islem="kart">Yükle →</button></div>
      <div class="kampus-kart">
        <small>Bakiye</small><div class="bakiye-buyuk">${fmpOrDash(data)}</div>
        <div class="kk-alt"><span>${esc(S.ogr.ad)} ${esc(trUp(S.ogr.soyad))}<br>${esc(S.ogr.ogrenci_no)}</span><i class="fa-solid fa-anchor fa-2x" style="opacity:.6"></i></div>
      </div>`;
  }
  const fmpOrDash = (n) => (n == null ? '—' : fmtPara(n));

  /* ---------------- SINAV ANALİZİ ---------------- */
  function histogram(dagilim, puan) {
    const max = Math.max(...dagilim, 1);
    const ben = puan == null ? -1 : Math.min(9, Math.floor(puan / 10));
    return `
      <div class="histogram">${dagilim.map((c, i) => `
        <div class="bar ${i === ben ? 'ben' : ''}" style="height:${Math.max(3, (c / max) * 100)}%"
             title="${i * 10}–${i === 9 ? 100 : i * 10 + 9}: ${c} öğrenci"><span>${c || ''}</span></div>`).join('')}
      </div>
      <div class="hist-etiket">${dagilim.map((_, i) => `<span>${i * 10}</span>`).join('')}</div>`;
  }

  function analizAc(kayitId, sinavId) {
    const k = S.kayitlar.find((x) => x.id === kayitId);
    const s = k.ders.sinavlar.find((x) => x.id === sinavId);
    const n = k.notlar.find((x) => x.sinav_id === sinavId);
    const ist = S.ist[sinavId];
    if (!n || n.girmedi || !ist) return;
    const fark = n.puan - ist.ortalama;
    modalAc(`${k.ders.kod} · ${s.tur}`, 'fa-solid fa-chart-simple', `
      <p class="soluk" style="margin-top:0">${esc(k.ders.ad)} — ${ist.katilan} öğrenci sınava girdi.</p>
      <div class="stat-satir">
        <div class="stat"><small>Notun</small><b class="${n.puan < 50 ? 'dusuk' : ''}">${fmtNot(n.puan)}</b></div>
        <div class="stat"><small>Sınıf Ort.</small><b>${fmtNot(ist.ortalama)}</b></div>
        <div class="stat"><small>En Düşük</small><b>${fmtNot(ist.en_dusuk)}</b></div>
        <div class="stat"><small>En Yüksek</small><b>${fmtNot(ist.en_yuksek)}</b></div>
      </div>
      <div class="yuzdelik-cumle"><i class="fa-solid ${fark >= 0 ? 'fa-arrow-trend-up' : 'fa-arrow-trend-down'}"></i>
        Sınıf ortalamasının ${Math.abs(fark).toFixed(1)} puan ${fark >= 0 ? 'üstündesin' : 'altındasın'}.
        Senden düşük alan öğrenci oranı: %${ist.benim_yuzdelik ?? 0}</div>
      <h4 style="margin:22px 0 4px">Not dağılımı</h4>
      ${histogram(ist.dagilim, n.puan)}
      ${k.ders.donem === AKTIF ? `<div style="margin-top:20px;text-align:right"><button class="btn cerceve kucuk" data-itiraz-not="${n.id}"><i class="fa-regular fa-file-lines"></i> Bu nota itiraz et</button></div>` : ''}
    `);
  }

  function devamsizlikRaporu(kayitId) {
    const k = S.kayitlar.find((x) => x.id === kayitId);
    if (!k) return;
    const oran = k.devamsizlik / DEVAM_SINIRI;
    const kalan = Math.max(0, DEVAM_SINIRI - k.devamsizlik);
    modalAc(`${k.ders.kod} · Devamsızlık Raporu`, 'fa-regular fa-clock', `
      <p class="soluk" style="margin-top:0">${esc(k.ders.ad)} — ${esc(hocaAd(k.ders.hoca))}</p>
      <div class="stat-satir" style="grid-template-columns:repeat(3,1fr)">
        <div class="stat"><small>Devamsızlık</small><b>${k.devamsizlik} saat</b></div>
        <div class="stat"><small>Sınır</small><b>${DEVAM_SINIRI} saat</b></div>
        <div class="stat"><small>Kalan hak</small><b class="${kalan <= 3 ? 'dusuk' : 'yuksek'}">${kalan} saat</b></div>
      </div>
      <div class="doluluk"><span style="width:${Math.min(100, oran * 100)}%"></span></div>
      <div class="yuzdelik-cumle" style="margin-top:14px">
        ${oran >= 1 ? '<i class="fa-solid fa-triangle-exclamation"></i> Devamsızlık sınırını aştın; bu dersten devamsızlıktan kalabilirsin.'
          : oran > 0.7 ? '<i class="fa-solid fa-triangle-exclamation"></i> Sınıra çok yaklaştın, kalan derslere mutlaka katıl.'
          : '<i class="fa-solid fa-circle-check"></i> Devam durumun iyi görünüyor.'}
      </div>
      <p class="soluk" style="font-size:12.5px;margin-bottom:0">Ders kaydı danışman tarafından onaylanmıştır. Sınır: teorik derslerde %30 (demo kuralı: ${DEVAM_SINIRI} saat).</p>`);
  }

  /* ---------------- DUYURULAR ---------------- */
  function duyurularSayfa() {
    const kategoriler = ['Tümü', ...new Set(S.duyurular.map((d) => d.kategori))];
    const liste = S.duyurular.filter((d) => S.duyuruFiltre === 'Tümü' || d.kategori === S.duyuruFiltre);
    $('#icerik').innerHTML = `
      <section class="kart panel">
        <div class="panel-baslik">
          <h2><span class="ikon-kutu"><i class="fa-solid fa-bullhorn"></i></span> Duyurular</h2>
          <div class="filtreler">${kategoriler.map((k) => `<button data-filtre="${esc(k)}" class="${k === S.duyuruFiltre ? 'aktif' : ''}">${esc(k)}</button>`).join('')}</div>
        </div>
        <div class="duyuru-liste">${liste.map(duyuruSatir).join('')}</div>
      </section>`;
    $$('[data-filtre]').forEach((b) => b.onclick = () => { S.duyuruFiltre = b.dataset.filtre; duyurularSayfa(); });
    $$('.duyuru').slice(0, 1).forEach((d) => d.classList.add('acik'));
  }

  /* ---------------- NOT DURUM ---------------- */
  function notDurumSayfa() {
    const kayitlar = aktifKayitlar(S.donem);
    const turler = [...new Set(kayitlar.flatMap((k) => k.ders.sinavlar.map((s) => s.tur)))];
    const analizler = kayitlar.flatMap((k) => k.ders.sinavlar.map((s) => ({ k, s, n: k.notlar.find((x) => x.sinav_id === s.id) })))
      .filter((x) => x.n && !x.n.girmedi && S.ist[x.s.id]);

    $('#icerik').innerHTML = `
      <section class="kart panel">
        <div class="panel-baslik">
          <h2><span class="ikon-kutu"><i class="fa-solid fa-chart-column"></i></span> Not Durum</h2>
          <select class="donem-sec" id="donem-sec">${donemler().map((d) => `<option value="${esc(d)}" ${d === S.donem ? 'selected' : ''}>${esc(trUp(d))} DÖNEMİ</option>`).join('')}</select>
        </div>
        <div class="tablo-sar"><table class="tablo">
          <thead><tr><th>Ders</th><th>AKTS</th>${turler.map((t) => `<th>${esc(t)}</th>`).join('')}<th>Ortalama</th><th>Harf</th><th>Durum</th></tr></thead>
          <tbody>${kayitlar.map((k) => {
            const r = dersSonuc(k);
            const h = harfNotu(r.ort);
            const durum = r.ort == null ? '<span class="rozet">Bekleniyor</span>'
              : r.tamam ? (['FD', 'FF'].includes(h) ? '<span class="rozet kirmizi">Kaldı</span>' : '<span class="rozet yesil">Geçti</span>')
              : r.ort >= 65 ? '<span class="rozet yesil">İyi gidiyor</span>' : r.ort >= 50 ? '<span class="rozet sari">Sınırda</span>' : '<span class="rozet kirmizi">Riskli</span>';
            return `<tr><td><b>${esc(k.ders.kod)}</b> <span class="soluk">${esc(k.ders.ad)}</span></td><td>${k.ders.akts}</td>
              ${turler.map((t) => {
                const s = k.ders.sinavlar.find((x) => x.tur === t);
                const n = s && k.notlar.find((x) => x.sinav_id === s.id);
                return `<td>${!s ? '<span class="soluk">—</span>' : !n ? '<span class="soluk">·</span>' : n.girmedi ? '<b class="not-deger gm">GM</b>' : `<b class="${n.puan < 50 ? 'dusuk' : ''}">${fmtNot(n.puan)}</b>`}</td>`;
              }).join('')}
              <td><b>${r.ort != null ? r.ort.toFixed(2) : '—'}</b>${!r.tamam && r.ort != null ? ` <small class="soluk">(%${r.ilanAgirlik} ilan)</small>` : ''}</td>
              <td>${harfRozet(h, r.tamam ? '' : ' ?')}</td><td>${durum}</td></tr>`;
          }).join('')}</tbody></table></div>
        <p class="soluk" style="font-size:13px;margin-bottom:0"><i class="fa-solid fa-circle-info"></i> "?" işaretli harfler, yalnızca ilan edilmiş sınavlara göre hesaplanan tahmini harflerdir. GM: sınava girmedi.</p>
      </section>
      <section class="kart panel">
        <div class="panel-baslik"><h2><span class="ikon-kutu"><i class="fa-solid fa-chart-simple"></i></span> Sınav Analizleri</h2>
          <span class="soluk">Sınıf dağılımı içinde nerede olduğunu gör</span></div>
        <div class="analiz-izgara">${analizler.map(({ k, s, n }) => {
          const ist = S.ist[s.id];
          return `<div class="analiz-kart">
            <h4>${esc(k.ders.kod)} · ${esc(s.tur)}</h4>
            <div class="soluk" style="font-size:13px">Notun <b class="${n.puan < 50 ? 'dusuk' : ''}" style="color:var(--yazi)">${fmtNot(n.puan)}</b> · Ort. ${fmtNot(ist.ortalama)} · Senden düşük: %${ist.benim_yuzdelik ?? 0}</div>
            <div style="margin-top:22px">${histogram(ist.dagilim, n.puan)}</div></div>`;
        }).join('') || '<p class="bos">Bu dönem için ilan edilmiş sınav yok.</p>'}</div>
      </section>`;
    $('#donem-sec').onchange = (e) => { S.donem = e.target.value; notDurumSayfa(); };
  }

  /* ---------------- HEDEF HESAPLAYICI ---------------- */
  function hedefSayfa() {
    const kayitlar = aktifKayitlar(AKTIF);
    $('#icerik').innerHTML = `
      <section class="kart panel">
        <div class="panel-baslik">
          <h2><span class="ikon-kutu"><i class="fa-solid fa-bullseye"></i></span> Hedef Hesaplayıcı</h2>
          <span class="soluk">"Finalden kaç almalıyım?" sorusunun cevabı</span>
        </div>
        <div class="ozet-izgara" id="hedef-ozet"></div>
        <div class="kart" style="padding:14px 18px;margin-bottom:16px;box-shadow:none;background:var(--yumusak)">
          <div class="kaydirac-ust"><span><b style="color:var(--yazi)">Tüm dersler için</b> kalan sınavlardan beklenen ortalama</span><b id="toplu-deger" style="color:var(--yazi)">—</b></div>
          <input type="range" min="0" max="100" value="70" class="kaydirac" id="toplu-kaydirac" aria-label="Tüm dersler için beklenen not">
        </div>
        <div id="hedef-satirlar">${kayitlar.map((k) => {
          const r = dersSonuc(k);
          const kalan = 100 - r.ilanAgirlik;
          const v = S.hedefler[k.id] ?? 70;
          const kalanTurler = k.ders.sinavlar.filter((s) => !k.notlar.some((n) => n.sinav_id === s.id)).map((s) => `${s.tur} (%${s.agirlik})`).join(', ');
          return `<div class="hedef-satir" data-kayit="${k.id}">
            <div><h4>${esc(k.ders.kod)} <span class="soluk" style="font-weight:600">· ${k.ders.akts} AKTS</span></h4>
              <div class="soluk" style="font-size:13px">${esc(k.ders.ad)}</div>
              <div style="font-size:13px;margin-top:6px">Şu ana kadar: <b>${r.bilinenPuan.toFixed(1)}</b> / ${r.ilanAgirlik} puan</div></div>
            <div>${kalan > 0 ? `
              <div class="kaydirac-ust"><span>Kalan: ${esc(kalanTurler)}</span><b data-deger style="color:var(--yazi)">${v}</b></div>
              <input type="range" min="0" max="100" value="${v}" class="kaydirac" data-kaydirac aria-label="${esc(k.ders.kod)} beklenen not">
              <div class="sonuc">Tahmini ortalama: <b data-tahmin></b> <span data-harf></span></div>` : '<span class="rozet yesil">Tüm notlar ilan edildi</span>'}
            </div>
            <div><div class="soluk" style="font-size:12.5px;margin-bottom:6px">Hedef harf için kalan sınavlardan gereken ortalama:</div>
              <div class="gerekli">${HARFLER.slice(0, 7).map(([h, esik]) => {
                if (kalan === 0) return '';
                const gerek = (esik - r.bilinenPuan) / (kalan / 100);
                const cls = gerek > 100 ? 'imkansiz' : gerek <= 0 ? 'garanti' : '';
                return `<span class="${cls}" title="${h} için ${esik}+ gerekli"><b>${h}</b>${gerek > 100 ? '✗' : gerek <= 0 ? '✓' : Math.ceil(gerek)}</span>`;
              }).join('')}</div></div>
          </div>`;
        }).join('')}</div>
        <p class="soluk" style="font-size:13px;margin-bottom:0"><i class="fa-solid fa-circle-info"></i>
          Harf aralıkları: AA 90+, BA 85+, BB 80+, CB 75+, CC 65+, DC 58+, DD 50+, FD 40+, FF 0+. ✓ = garanti, ✗ = artık mümkün değil.</p>
      </section>`;

    $$('[data-kaydirac]').forEach((inp) => inp.addEventListener('input', () => {
      S.hedefler[+inp.closest('[data-kayit]').dataset.kayit] = +inp.value;
      hedefGuncelle();
    }));
    $('#toplu-kaydirac').addEventListener('input', (e) => {
      $$('[data-kaydirac]').forEach((inp) => { inp.value = e.target.value; S.hedefler[+inp.closest('[data-kayit]').dataset.kayit] = +inp.value; });
      $('#toplu-deger').textContent = e.target.value;
      hedefGuncelle();
    });
    hedefGuncelle();
  }

  function hedefGuncelle() {
    let donemPuan = 0, donemAkts = 0;
    aktifKayitlar(AKTIF).forEach((k) => {
      const r = dersSonuc(k);
      const kalan = 100 - r.ilanAgirlik;
      const v = S.hedefler[k.id] ?? 70;
      const tahmin = r.bilinenPuan + (v * kalan) / 100;
      const h = harfNotu(tahmin);
      donemPuan += katsayi(h) * k.ders.akts;
      donemAkts += k.ders.akts;
      const satir = $(`[data-kayit="${k.id}"]`);
      if (!satir || kalan === 0) return;
      $('[data-deger]', satir).textContent = v;
      $('[data-tahmin]', satir).textContent = tahmin.toFixed(1);
      $('[data-harf]', satir).innerHTML = harfRozet(h);
    });
    const gecmis = S.transkript.filter((t) => t.tamamlandi && t.donem !== AKTIF);
    const gPuan = gecmis.reduce((a, t) => a + Number(t.katsayi) * t.akts, 0);
    const gAkts = gecmis.reduce((a, t) => a + t.akts, 0);
    const dno = donemAkts ? donemPuan / donemAkts : 0;
    const yeniGno = (gPuan + donemPuan) / ((gAkts + donemAkts) || 1);
    const mevcut = S.siralama?.gno != null ? Number(S.siralama.gno) : null;
    const fark = mevcut != null ? yeniGno - mevcut : 0;
    $('#hedef-ozet').innerHTML = `
      <div class="ozet"><small>Mevcut GNO</small><b>${mevcut != null ? mevcut.toFixed(2) : '—'}</b></div>
      <div class="ozet"><small>Tahmini dönem ortalaması (DNO)</small><b>${dno.toFixed(2)}</b></div>
      <div class="ozet"><small>Dönem sonu tahmini GNO</small><b>${yeniGno.toFixed(2)}</b>
        ${mevcut != null ? `<span class="fark ${fark >= 0 ? 'yuksek' : 'dusuk'}">${fark >= 0 ? '▲' : '▼'} ${Math.abs(fark).toFixed(2)}</span>` : ''}</div>
      <div class="ozet"><small>Durum</small><b style="font-size:18px">${yeniGno >= 3.5 ? '🏅 Yüksek Onur' : yeniGno >= 3 ? '🎖️ Onur' : yeniGno >= 2 ? '✅ Başarılı' : '⚠️ Sınamalı'}</b></div>`;
  }

  /* ---------------- DERS PROGRAMI ---------------- */
  function programSayfa() {
    const BAS = 8, BIT = 21, SAAT_H = 46;
    const dk = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
    // Bir ders haftada birden fazla oturumda olabilir (ders_saatleri); her oturum ayrı blok olarak çizilir.
    const dersler = aktifKayitlar(AKTIF).flatMap((k, renk) => {
      const d = k.ders;
      const oturumlar = d.saatler?.length ? d.saatler : d.gun ? [d] : [];
      return oturumlar.map((s) => ({ kod: d.kod, ad: d.ad, gun: s.gun, baslangic: s.baslangic, bitis: s.bitis, derslik: s.derslik, renk }));
    });
    const simdi = new Date();
    const bugunIdx = simdi.getDay() - 1; // 0 = Pazartesi
    const simdiDk = simdi.getHours() * 60 + simdi.getMinutes();

    // sıradaki ders
    let siradaki = null;
    for (let i = 0; i < 7 && !siradaki; i++) {
      const g = (bugunIdx + i + 7) % 7;
      const aday = dersler.filter((d) => d.gun - 1 === g && (i > 0 || dk(d.baslangic) > simdiDk))
        .sort((a, b) => dk(a.baslangic) - dk(b.baslangic))[0];
      if (aday) siradaki = { d: aday, gunFark: i };
    }
    const devamEden = dersler.find((d) => d.gun - 1 === bugunIdx && dk(d.baslangic) <= simdiDk && dk(d.bitis) > simdiDk);

    $('#icerik').innerHTML = `
      <section class="kart panel">
        <div class="panel-baslik"><h2><span class="ikon-kutu"><i class="fa-regular fa-calendar-days"></i></span> Ders Programı</h2>
          <span class="soluk">${esc(trUp(AKTIF))} DÖNEMİ</span></div>
        ${devamEden ? `<div class="siradaki"><span class="ikon-kutu"><i class="fa-solid fa-person-chalkboard"></i></span><div><b>Şu an derstesin:</b> ${esc(devamEden.kod)} ${esc(devamEden.ad)} · ${esc(devamEden.derslik)}</div></div>`
          : siradaki ? `<div class="siradaki"><span class="ikon-kutu"><i class="fa-solid fa-forward"></i></span><div><b>Sıradaki ders:</b> ${esc(siradaki.d.kod)} ${esc(siradaki.d.ad)} — ${siradaki.gunFark === 0 ? 'bugün' : siradaki.gunFark === 1 ? 'yarın' : GUNLER[siradaki.d.gun - 1]} ${siradaki.d.baslangic.slice(0, 5)} · ${esc(siradaki.d.derslik)}</div></div>` : ''}
        <div class="tablo-sar"><div class="program">
          <div class="gun-bas" style="border-left:0"></div>
          ${GUNLER.map((g, i) => `<div class="gun-bas ${i === bugunIdx ? 'bugun' : ''}">${g}</div>`).join('')}
          <div class="saatler">${Array.from({ length: BIT - BAS }, (_, i) => `<div>${pad(BAS + i)}:00</div>`).join('')}</div>
          ${GUNLER.map((_, gi) => `
            <div class="gun-kolon ${gi === bugunIdx ? 'bugun' : ''}" style="height:${(BIT - BAS) * SAAT_H}px">
              ${gi === bugunIdx && simdiDk > BAS * 60 && simdiDk < BIT * 60 ? `<div class="simdi-cizgi" style="top:${((simdiDk - BAS * 60) / 60) * SAAT_H}px"></div>` : ''}
              ${dersler.filter((d) => d.gun - 1 === gi).map((d) => {
                const i = d.renk;
                const top = ((dk(d.baslangic) - BAS * 60) / 60) * SAAT_H;
                const h = ((dk(d.bitis) - dk(d.baslangic)) / 60) * SAAT_H;
                const saat = `${d.baslangic.slice(0, 5)}–${d.bitis.slice(0, 5)}`;
                const baslik = `${d.kod} ${d.ad} · ${saat} · ${d.derslik}`;
                // 1 saatten kısa oturumlar (ör. 45 dk) tek satırda gösterilir
                if (dk(d.bitis) - dk(d.baslangic) < 60) {
                  return `<div class="ders-blok kisa" title="${esc(baslik)}" style="top:${top}px;height:${h}px;background:${RENKLER[i % RENKLER.length]}">
                    <b>${esc(d.kod)}</b><span style="opacity:.9">${saat} · ${esc(d.derslik)}</span></div>`;
                }
                return `<div class="ders-blok" title="${esc(baslik)}" style="top:${top}px;height:${h}px;background:${RENKLER[i % RENKLER.length]}">
                  <b>${esc(d.kod)}</b>${esc(d.ad)}<br><span style="opacity:.85">${saat} · ${esc(d.derslik)}</span></div>`;
              }).join('')}
            </div>`).join('')}
        </div></div>
      </section>`;
  }

  /* ---------------- TRANSKRİPT ---------------- */
  function transkriptSayfa() {
    const o = S.ogr;
    const gruplar = {};
    S.transkript.forEach((t) => (gruplar[t.donem] ||= []).push(t));
    const sirali = Object.keys(gruplar).sort((a, b) => donemSira(a) - donemSira(b));
    const sir = S.siralama;
    $('#icerik').innerHTML = `
      <section class="kart panel">
        <div class="panel-baslik">
          <h2><span class="ikon-kutu"><i class="fa-solid fa-scroll"></i></span> Transkript</h2>
          <button class="btn birincil kucuk yazdirma-gizle" id="yazdir"><i class="fa-solid fa-print"></i> Yazdır / PDF</button>
        </div>
        <table class="tablo" style="margin-bottom:22px"><tbody>
          <tr><td class="soluk">Ad Soyad</td><td><b>${esc(o.ad)} ${esc(trUp(o.soyad))}</b></td><td class="soluk">Öğrenci No</td><td><b>${esc(o.ogrenci_no)}</b></td></tr>
          <tr><td class="soluk">Fakülte</td><td>${esc(o.bolum.fakulte)}</td><td class="soluk">Bölüm</td><td>${esc(o.bolum.ad)}</td></tr>
        </tbody></table>
        ${sirali.map((d) => {
          const satir = gruplar[d];
          const tam = satir.filter((t) => t.tamamlandi);
          const akts = tam.reduce((a, t) => a + t.akts, 0);
          const dno = akts ? tam.reduce((a, t) => a + Number(t.katsayi) * t.akts, 0) / akts : null;
          return `<div class="donem-blok">
            <h3>${esc(d)} Dönemi ${d === AKTIF ? '<span class="rozet sari">Devam ediyor</span>' : ''}</h3>
            <div class="tablo-sar"><table class="tablo">
              <thead><tr><th>Kod</th><th>Ders</th><th>AKTS</th><th>Başarı Notu</th><th>Harf</th><th>Katsayı</th></tr></thead>
              <tbody>${satir.map((t) => `<tr><td><b>${esc(t.kod)}</b></td><td>${esc(t.ad)}</td><td>${t.akts}</td>
                <td>${t.tamamlandi ? Number(t.ortalama).toFixed(2) : '<span class="soluk">Devam ediyor</span>'}</td>
                <td>${harfRozet(t.harf)}</td><td>${t.tamamlandi ? Number(t.katsayi).toFixed(1) : ''}</td></tr>`).join('')}</tbody>
              ${dno != null ? `<tfoot><tr><td colspan="2">Dönem Ortalaması (DNO)</td><td>${akts}</td><td colspan="3">${dno.toFixed(2)}</td></tr></tfoot>` : ''}
            </table></div></div>`;
        }).join('')}
        <div class="ozet-izgara">
          <div class="ozet"><small>Genel Not Ortalaması (GNO)</small><b>${sir?.gno != null ? Number(sir.gno).toFixed(2) : '—'}</b></div>
          <div class="ozet"><small>Kazanılan AKTS</small><b>${sir?.kazanilan_akts ?? 0}</b></div>
          <div class="ozet"><small>Bölüm Sıralaması</small><b>${sir?.gno != null ? `${sir.bolum_sira} / ${sir.bolum_mevcut}` : '—'}</b></div>
        </div>
        <p class="soluk" style="font-size:12px;margin:0">Bu belge ödev/demo amaçlıdır ve resmî transkript yerine geçmez. Oluşturulma: ${fmtTarih(new Date())}</p>
      </section>`;
    $('#yazdir').onclick = () => window.print();
  }

  /* ---------------- KAYIT ONAY ---------------- */
  function kayitOnaySayfa() {
    const kayitlar = aktifKayitlar(AKTIF);
    const top = kayitlar.reduce((a, k) => a + k.ders.akts, 0);
    $('#icerik').innerHTML = `
      <section class="kart panel">
        <div class="panel-baslik"><h2><span class="ikon-kutu"><i class="fa-regular fa-square-check"></i></span> Kayıt Onay</h2>
          <span class="rozet yesil"><i class="fa-solid fa-check"></i> Danışman onayı tamamlandı · 26.09.2026</span></div>
        <div class="tablo-sar"><table class="tablo">
          <thead><tr><th>Kod</th><th>Ders</th><th>Öğretim Elemanı</th><th>Tür</th><th>AKTS</th><th>Durum</th></tr></thead>
          <tbody>${kayitlar.map((k) => `<tr><td><b>${esc(k.ders.kod)}</b></td><td>${esc(k.ders.ad)}</td><td>${esc(hocaAd(k.ders.hoca))}</td>
            <td>${esc(k.ders.ogretim_turu)}</td><td>${k.ders.akts}</td><td><span class="rozet yesil">Onaylandı</span></td></tr>`).join('')}</tbody>
          <tfoot><tr><td colspan="4">Toplam</td><td>${top}</td><td></td></tr></tfoot>
        </table></div>
        <p class="soluk" style="font-size:13px;margin-bottom:0">Danışman: <b>${esc(hocaAd(S.ogr.danisman))}</b> · Ofis: ${esc(S.ogr.danisman?.ofis || '—')}</p>
      </section>`;
  }

  /* ---------------- SOHBET (Realtime) ---------------- */
  async function sohbetSayfa() {
    const d = S.ogr.danisman;
    const bas = (d?.ad?.[0] || '') + (d?.soyad?.[0] || '');
    $('#icerik').innerHTML = `
      <section class="kart sohbet">
        <div class="sohbet-ust">
          <div class="avatar cevrimici">${esc(bas)}</div>
          <div><b>${esc(hocaAd(d))}</b><div class="soluk" style="font-size:13px">Akademik Danışman · ${esc(d?.ofis || '')}</div></div>
          <span class="rozet yesil" style="margin-left:auto"><i class="fa-solid fa-bolt"></i> Canlı</span>
        </div>
        <div class="mesajlar" id="mesajlar"><div class="skeleton" style="height:60px;width:60%"></div></div>
        <div class="sohbet-alt">
          <div class="oneriler">
            ${['Final sınavları ne zaman?', 'Not itirazı nasıl yapılır?', 'Devamsızlık sınırım nedir?', 'Ortalamamı nasıl yükseltirim?']
              .map((t) => `<button type="button" data-oneri="${esc(t)}">${esc(t)}</button>`).join('')}
          </div>
          <form class="gonder-form" id="gonder-form">
            <input id="mesaj-girdi" maxlength="1000" placeholder="Danışmanına bir mesaj yaz…" autocomplete="off">
            <button class="btn birincil" type="submit" aria-label="Gönder"><i class="fa-solid fa-paper-plane"></i></button>
          </form>
        </div>
      </section>`;
    $('#gonder-form').onsubmit = (e) => { e.preventDefault(); mesajGonder($('#mesaj-girdi').value); };
    $$('[data-oneri]').forEach((b) => b.onclick = () => mesajGonder(b.dataset.oneri));

    if (!S.mesajlarYuklendi) {
      const { data, error } = await sb.from('mesajlar').select('*').order('tarih');
      if (error) return toast(supabaseHata(error), 'hata');
      S.mesajlar = data;
      S.mesajlarYuklendi = true;
    }
    mesajlariCiz();
    $('#mesaj-girdi')?.focus();
  }

  function mesajlariCiz(yaziyor = false) {
    const kap = $('#mesajlar');
    if (!kap) return;
    let sonGun = '';
    kap.innerHTML = S.mesajlar.map((m) => {
      const g = fmtTarih(m.tarih, { saat: false });
      const ayrac = g !== sonGun ? `<div class="gun-ayrac">${g}</div>` : '';
      sonGun = g;
      const t = new Date(m.tarih);
      return `${ayrac}<div class="mesaj ${m.gonderen}">
        ${m.otomatik ? '<span class="oto"><i class="fa-solid fa-robot"></i> Otomatik yanıt</span>' : ''}
        ${esc(m.icerik)}<time>${pad(t.getHours())}:${pad(t.getMinutes())}</time></div>`;
    }).join('') + (yaziyor ? '<div class="yaziyor"><span></span><span></span><span></span></div>' : '');
    kap.scrollTop = kap.scrollHeight;
  }

  async function mesajGonder(metin) {
    metin = (metin || '').trim();
    if (!metin) return;
    $('#mesaj-girdi').value = '';
    const { data, error } = await sb.from('mesajlar')
      .insert({ ogrenci_id: S.ogr.id, gonderen: 'ogrenci', icerik: metin }).select().single();
    if (error) return toast(supabaseHata(error, 'Mesaj gönderilemedi.'), 'hata');
    mesajEkle(data);
    mesajlariCiz(true);
    // Realtime gecikirse yedek olarak listeyi yenile
    setTimeout(async () => {
      if (S.mesajlar.some((m) => m.gonderen === 'danisman' && m.id > data.id)) return;
      const { data: tum } = await sb.from('mesajlar').select('*').order('tarih');
      if (tum) { S.mesajlar = tum; if (S.sekme === 'sohbet') mesajlariCiz(); }
    }, 5000);
  }

  function mesajEkle(m) {
    if (S.mesajlar.some((x) => x.id === m.id)) return false;
    S.mesajlar.push(m);
    S.mesajlar.sort((a, b) => new Date(a.tarih) - new Date(b.tarih) || a.id - b.id);
    return true;
  }

  function mesajKanaliniAc() {
    if (S.kanal) sb.removeChannel(S.kanal);
    S.kanal = sb.channel('mesajlar-' + S.ogr.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mesajlar', filter: `ogrenci_id=eq.${S.ogr.id}` }, (p) => {
        const m = p.new;
        if (m.gonderen !== 'danisman') { mesajEkle(m); return; }
        if (S.sekme === 'sohbet') {
          setTimeout(() => { if (mesajEkle(m)) mesajlariCiz(); }, 1100); // "yazıyor…" efekti
        } else {
          mesajEkle(m);
          $('#sohbet-rozet').hidden = false;
          toast('Danışmanından yeni bir mesaj var.');
        }
      })
      .subscribe();
  }

  /* =========================================================
     İŞLEMLER (modallar)
     ========================================================= */
  const ISLEMLER = {
    iletisim() {
      const o = S.ogr;
      const g = modalAc('İletişim Güncelle', 'fa-solid fa-phone', `
        <form id="f-iletisim">
          <label class="alan"><span>Kurumsal E-posta</span><div class="girdi"><i class="fa-regular fa-envelope"></i><input value="${esc(o.eposta)}" disabled></div></label>
          <label class="alan"><span>Cep Telefonu</span><div class="girdi"><i class="fa-solid fa-mobile-screen"></i><input name="tel" value="${esc(o.telefon || '')}" placeholder="05XX XXX XX XX" required></div></label>
          <label class="alan"><span>İkamet Şehri</span><div class="girdi"><i class="fa-solid fa-city"></i><input name="sehir" value="${esc(o.sehir || '')}"></div></label>
          <button class="btn birincil genis">Kaydet</button>
        </form>`);
      $('#f-iletisim', g).onsubmit = async (e) => {
        e.preventDefault();
        const f = e.target;
        const { error } = await sb.rpc('iletisim_guncelle', { p_telefon: f.tel.value.trim(), p_sehir: f.sehir.value });
        if (error) return toast(supabaseHata(error), 'hata');
        o.telefon = f.tel.value.trim(); o.sehir = f.sehir.value;
        modalKapat(); toast('İletişim bilgilerin güncellendi.');
      };
    },

    parola() {
      const g = modalAc('Parola Değiştir', 'fa-solid fa-lock', `
        <form id="f-parola">
          <label class="alan"><span>Yeni Parola</span><div class="girdi"><i class="fa-solid fa-key"></i><input type="password" name="p1" minlength="8" autocomplete="new-password" required></div>
            <small class="soluk">En az 8 karakter; harf ve rakam içermeli.</small></label>
          <label class="alan"><span>Yeni Parola (tekrar)</span><div class="girdi"><i class="fa-solid fa-key"></i><input type="password" name="p2" autocomplete="new-password" required></div></label>
          <div class="hata" id="parola-hata" hidden></div>
          <button class="btn birincil genis">Parolayı Güncelle</button>
        </form>`);
      $('#f-parola', g).onsubmit = async (e) => {
        e.preventDefault();
        const { p1, p2 } = e.target;
        const h = $('#parola-hata');
        const hata = (m) => { h.textContent = m; h.hidden = false; };
        if (p1.value.length < 8 || !/[a-zA-ZğüşöçıİĞÜŞÖÇ]/.test(p1.value) || !/\d/.test(p1.value)) return hata('Parola en az 8 karakter olmalı ve harf ile rakam içermelidir.');
        if (p1.value !== p2.value) return hata('Parolalar eşleşmiyor.');
        const { error } = await sb.auth.updateUser({ password: p1.value });
        if (error) return hata(supabaseHata(error));
        modalKapat(); toast('Parolan başarıyla değiştirildi.');
      };
    },

    async itiraz(seciliNotId) {
      const secenekler = aktifKayitlar(AKTIF).flatMap((k) => k.ders.sinavlar.map((s) => ({ k, s, n: k.notlar.find((x) => x.sinav_id === s.id) })))
        .filter((x) => x.n);
      const g = modalAc('Not İtiraz', 'fa-regular fa-file-lines', `
        <form id="f-itiraz">
          <label class="alan"><span>İtiraz edilecek sınav</span>
            <select class="girdi" name="not" required>${secenekler.map(({ k, s, n }) =>
              `<option value="${n.id}" ${n.id === seciliNotId ? 'selected' : ''}>${esc(k.ders.kod)} · ${esc(s.tur)} — ${n.girmedi ? 'GM' : fmtNot(n.puan)}</option>`).join('')}</select></label>
          <label class="alan"><span>Gerekçe</span><textarea class="girdi" name="gerekce" minlength="10" maxlength="1000" placeholder="Örn: 3. sorunun puanlamasının yeniden değerlendirilmesini talep ediyorum…" required></textarea></label>
          <button class="btn birincil genis">İtirazı Gönder</button>
        </form>
        <h4 style="margin:24px 0 8px">İtirazlarım</h4><div id="itirazlarim"><div class="skeleton" style="height:40px"></div></div>`);
      const listele = async () => {
        const { data } = await sb.from('not_itirazlari').select('*, not:notlar(puan, sinav:sinavlar(tur, ders:dersler(kod)))').order('tarih', { ascending: false });
        const el = $('#itirazlarim');
        if (!el) return;
        el.innerHTML = data?.length ? data.map((i) => `
          <div class="hareket"><span><b>${esc(i.not?.sinav?.ders?.kod)}</b> · ${esc(i.not?.sinav?.tur)}<br><small class="soluk">${fmtTarih(i.tarih)}</small></span>
            <span class="rozet ${i.durum === 'Kabul' ? 'yesil' : i.durum === 'Ret' ? 'kirmizi' : 'sari'}">${esc(i.durum)}</span></div>`).join('')
          : '<p class="soluk" style="margin:0">Henüz itirazın yok.</p>';
      };
      listele();
      $('#f-itiraz', g).onsubmit = async (e) => {
        e.preventDefault();
        const f = e.target;
        if (f.gerekce.value.trim().length < 10) return toast('Gerekçe en az 10 karakter olmalı.', 'hata');
        const { error } = await sb.from('not_itirazlari').insert({ ogrenci_id: S.ogr.id, not_id: +f.not.value, gerekce: f.gerekce.value.trim() });
        if (error) return toast(error.code === '23505' ? 'Bu sınav notu için zaten itiraz ettin.' : supabaseHata(error), 'hata');
        f.gerekce.value = '';
        toast('İtirazın alındı. Durumunu buradan takip edebilirsin.');
        listele();
      };
    },

    dersSecme() {
      const kayitlar = aktifKayitlar(AKTIF);
      modalAc('Ders Seçme', 'fa-regular fa-pen-to-square', `
        <ul class="bilgi-liste">
          <li><i class="fa-solid fa-calendar-xmark"></i><div><b>Ders seçme dönemi kapalı.</b><br><span class="soluk">2026-2027 Güz ders kayıtları 15–26 Eylül 2026 tarihlerinde yapıldı. Bahar dönemi kayıtları Şubat 2027'de açılacaktır.</span></div></li>
          <li><i class="fa-solid fa-list-check"></i><div><b>Kayıtlı dersler (${kayitlar.length})</b><br><span class="soluk">${kayitlar.map((k) => esc(k.ders.kod)).join(' · ')} — toplam ${kayitlar.reduce((a, k) => a + k.ders.akts, 0)} AKTS</span></div></li>
        </ul>`);
    },

    belge() {
      const o = S.ogr;
      const kod = (o.ogrenci_no + isoGun(new Date())).split('').reduce((h, c) => ((h << 5) - h + c.charCodeAt(0)) | 0, 7).toString(36).toUpperCase().replace('-', 'X');
      const g = modalAc('Öğrenci Belgesi', 'fa-solid fa-stamp', `
        <div class="belge">
          <div class="belge-bas"><div class="logo">${window.banuLogo()}</div>
            <div><b>T.C.<br>BANDIRMA ONYEDİ EYLÜL ÜNİVERSİTESİ</b><br>Öğrenci İşleri Daire Başkanlığı</div></div>
          <h3 style="text-align:center;letter-spacing:2px">ÖĞRENCİ BELGESİ</h3>
          <table><tbody>
            <tr><td>Adı Soyadı</td><td>${esc(o.ad)} ${esc(trUp(o.soyad))}</td></tr>
            <tr><td>Öğrenci Numarası</td><td>${esc(o.ogrenci_no)}</td></tr>
            <tr><td>Fakülte</td><td>${esc(o.bolum.fakulte)}</td></tr>
            <tr><td>Bölüm</td><td>${esc(o.bolum.ad)}</td></tr>
            <tr><td>Sınıf</td><td>${o.sinif}. Sınıf</td></tr>
            <tr><td>Kayıt Yılı</td><td>${o.kayit_yili}</td></tr>
            <tr><td>Durum</td><td>Aktif öğrenci</td></tr>
          </tbody></table>
          <p>Yukarıda bilgileri yer alan kişinin ${esc(AKTIF)} döneminde üniversitemizin kayıtlı öğrencisi olduğunu gösterir.</p>
          <div class="dogrulama"><span>Tarih: ${fmtTarih(new Date(), { saat: false })}</span><span>Doğrulama kodu: BANU-${kod}</span></div>
          <p style="font-size:11px;color:#777;margin-bottom:0">* Ödev/demo projesi çıktısıdır; resmî belge değildir.</p>
        </div>
        <div style="text-align:right;margin-top:16px"><button class="btn birincil" id="belge-yazdir"><i class="fa-solid fa-print"></i> Yazdır</button></div>`, { genis: true });
      $('#belge-yazdir', g).onclick = () => {
        document.body.classList.add('modal-yazdir');
        window.print();
        setTimeout(() => document.body.classList.remove('modal-yazdir'), 300);
      };
    },

    async yemek() {
      const g = modalAc('Yemek Menüsü', 'fa-solid fa-utensils', '<div class="skeleton" style="height:220px"></div>', { genis: true });
      const ciz = async () => {
        const bugun = new Date();
        const pzt = new Date(bugun);
        const gun = bugun.getDay();
        pzt.setDate(bugun.getDate() + (gun === 0 ? 1 : gun === 6 ? 2 : 1 - gun) + S.menuHaftaKaydir * 7);
        const cuma = new Date(pzt); cuma.setDate(pzt.getDate() + 4);
        const { data, error } = await sb.from('yemek_menusu').select('*').gte('tarih', isoGun(pzt)).lte('tarih', isoGun(cuma)).order('tarih');
        if (error) return toast(supabaseHata(error), 'hata');
        g.innerHTML = `
          <div class="panel-baslik"><button class="btn kucuk cerceve" id="m-geri"><i class="fa-solid fa-chevron-left"></i></button>
            <b>${fmtTarih(pzt, { saat: false })} – ${fmtTarih(cuma, { saat: false })}</b>
            <button class="btn kucuk cerceve" id="m-ileri"><i class="fa-solid fa-chevron-right"></i></button></div>
          <div class="menu-hafta">${Array.from({ length: 5 }, (_, i) => {
            const t = new Date(pzt); t.setDate(pzt.getDate() + i);
            const m = data.find((x) => x.tarih === isoGun(t));
            return `<div class="menu-gun ${isoGun(t) === isoGun(bugun) ? 'bugun' : ''}">
              <h5>${GUNLER[i]} <span class="soluk">${pad(t.getDate())}.${pad(t.getMonth() + 1)}</span></h5>
              ${m ? `<span>🍲 ${esc(m.corba)}</span><span>🍽️ ${esc(m.ana_yemek)}</span><span>🍚 ${esc(m.yardimci)}</span><span>🍮 ${esc(m.tatli)}</span><span class="kal">${m.kalori} kcal</span>`
                : '<span class="soluk">Menü yok</span>'}</div>`;
          }).join('')}</div>
          <p class="soluk" style="font-size:13px;margin-bottom:0">Öğle yemeği: 11:30–14:00 · Merkez Yemekhane · Öğrenci fiyatı 40 TL</p>`;
        $('#m-geri').onclick = () => { S.menuHaftaKaydir--; ciz(); };
        $('#m-ileri').onclick = () => { S.menuHaftaKaydir++; ciz(); };
      };
      S.menuHaftaKaydir = 0;
      ciz();
    },

    async kart() {
      const g = modalAc('Kart Para Yükleme', 'fa-regular fa-credit-card', '<div class="skeleton" style="height:220px"></div>');
      let secili = 100;
      const ciz = async () => {
        const [b, h] = await Promise.all([
          sb.rpc('kart_bakiyem'),
          sb.from('kart_hareketleri').select('*').order('tarih', { ascending: false }).limit(8),
        ]);
        if (b.error || h.error) return toast(supabaseHata(b.error || h.error), 'hata');
        g.innerHTML = `
          <div class="kampus-kart"><small>Güncel bakiye</small><div class="bakiye-buyuk">${fmtPara(b.data)}</div>
            <div class="kk-alt"><span>${esc(S.ogr.ad)} ${esc(trUp(S.ogr.soyad))} · ${esc(S.ogr.ogrenci_no)}</span><i class="fa-solid fa-anchor fa-2x" style="opacity:.6"></i></div></div>
          <div class="tutar-sec">${[50, 100, 200, 500].map((t) => `<button data-tutar="${t}" class="${t === secili ? 'secili' : ''}">${t} ₺</button>`).join('')}</div>
          <button class="btn birincil genis" id="yukle"><i class="fa-solid fa-plus"></i> ${secili} ₺ Yükle</button>
          <p class="soluk" style="font-size:12px;text-align:center">Demo: gerçek ödeme alınmaz, yalnızca veritabanına hareket eklenir.</p>
          <h4 style="margin:16px 0 0">Son hareketler</h4>
          <div class="hareketler">${h.data.map((x) => `<div class="hareket"><span>${esc(x.aciklama)}<br><small class="soluk">${fmtTarih(x.tarih)}</small></span>
            <span class="${x.tutar > 0 ? 'art' : 'eks'}">${x.tutar > 0 ? '+' : ''}${fmtPara(x.tutar)}</span></div>`).join('')}</div>`;
        $$('[data-tutar]', g).forEach((bt) => bt.onclick = () => { secili = +bt.dataset.tutar; ciz(); });
        $('#yukle', g).onclick = async (e) => {
          e.currentTarget.disabled = true;
          const { error } = await sb.rpc('kart_yukle', { p_tutar: secili });
          if (error) return toast(supabaseHata(error), 'hata');
          toast(`${secili} ₺ kartına yüklendi.`);
          ciz();
          if ($('#mini-kart')) kartMini();
        };
      };
      ciz();
    },

    kutuphane() {
      const s = new Date().getHours();
      const doluluk = Math.round(Math.min(95, Math.max(8, 20 + 60 * Math.sin(((s - 8) / 14) * Math.PI))));
      modalAc('Kütüphane', 'fa-solid fa-book', `
        <div class="ozet"><small>Merkez Kütüphane anlık doluluk (tahmini)</small><b>%${doluluk}</b>
          <div class="doluluk"><span style="width:${doluluk}%"></span></div>
          <small>${doluluk > 75 ? 'Oldukça kalabalık — Denizcilik Fakültesi okuma salonunu deneyebilirsin.' : 'Rahatça yer bulabilirsin.'}</small></div>
        <ul class="bilgi-liste" style="margin-top:14px">
          <li><i class="fa-regular fa-clock"></i><div><b>Çalışma saatleri</b><br><span class="soluk">Hafta içi 08:00–23:00 · Hafta sonu 10:00–20:00 · Final döneminde 7/24</span></div></li>
          <li><i class="fa-solid fa-book-open-reader"></i><div><b>Ödünç alma</b><br><span class="soluk">Lisans öğrencileri 15 gün süreyle 5 kitap ödünç alabilir.</span></div></li>
          <li><i class="fa-solid fa-database"></i><div><b>E-kaynaklar</b><br><span class="soluk">Kampüs dışından erişim için öğrenci e-postan ile giriş yapabilirsin.</span></div></li>
        </ul>`);
    },

    wifi() {
      modalAc('Wi-Fi Bağlantı', 'fa-solid fa-wifi', `
        <ul class="bilgi-liste">
          <li><i class="fa-solid fa-tower-broadcast"></i><div><b>Ağ adı (SSID): eduroam</b><br><span class="soluk">Tüm kampüs binalarında ve yurtlarda geçerlidir.</span></div></li>
          <li><i class="fa-solid fa-user"></i><div><b>Kullanıcı adı</b><br><span class="soluk">${esc(S.ogr.eposta)}</span></div></li>
          <li><i class="fa-solid fa-key"></i><div><b>Parola</b><br><span class="soluk">Öğrenci bilgi sistemi parolan</span></div></li>
          <li><i class="fa-solid fa-shield"></i><div><b>Güvenlik</b><br><span class="soluk">EAP yöntemi: PEAP · Aşama 2: MSCHAPv2 · Sertifika: Sistem sertifikalarını kullan</span></div></li>
        </ul>`);
    },

    kisayollar() {
      modalAc('Klavye Kısayolları', 'fa-regular fa-keyboard', `
        <ul class="bilgi-liste">
          <li><kbd>1</kbd>–<kbd>8</kbd><div>Sekmeler arasında geçiş</div></li>
          <li><kbd>M</kbd><div>Yemek menüsü</div></li>
          <li><kbd>?</kbd><div>Bu pencere</div></li>
          <li><kbd>Esc</kbd><div>Pencereyi kapat</div></li>
        </ul>`);
    },
  };

  /* =========================================================
     OLAY BAĞLAMA
     ========================================================= */
  document.addEventListener('click', (e) => {
    const sekme = e.target.closest('[data-sekme]');
    if (sekme) { modalKapat(); sekmeAc(sekme.dataset.sekme); window.scrollTo({ top: $('#sekmeler').offsetTop - 90, behavior: 'smooth' }); return; }
    const islem = e.target.closest('[data-islem]');
    if (islem) { ISLEMLER[islem.dataset.islem]?.(); return; }
    const analiz = e.target.closest('tr.tikla[data-analiz]');
    if (analiz) { const [k, s] = analiz.dataset.analiz.split(':').map(Number); analizAc(k, s); return; }
    const devam = e.target.closest('[data-devam]');
    if (devam) { devamsizlikRaporu(+devam.dataset.devam); return; }
    const itiraz = e.target.closest('[data-itiraz-not]');
    if (itiraz) { ISLEMLER.itiraz(+itiraz.dataset.itirazNot); return; }
    const duyuru = e.target.closest('[data-duyuru]');
    if (duyuru) duyuru.classList.toggle('acik');
  });

  $('#daha-btn').addEventListener('click', () => {
    const d = $('#daha-fazla');
    d.hidden = !d.hidden;
    $('#daha-btn').classList.toggle('acik', !d.hidden);
    $('#daha-btn span').textContent = d.hidden ? 'Daha Fazla' : 'Daha Az';
  });
  $('#cikis-btn').addEventListener('click', cikisYap);
  $('#ust-sohbet').addEventListener('click', () => sekmeAc('sohbet'));

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') return modalKapat();
    if ($('#uygulama').hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
    if (/^[1-8]$/.test(e.key)) sekmeAc(SEKMELER[+e.key - 1]);
    else if (e.key.toLowerCase() === 'm') ISLEMLER.yemek();
    else if (e.key === '?') ISLEMLER.kisayollar();
  });

  /* =========================================================
     BAŞLAT
     ========================================================= */
  $$('[data-logo]').forEach((el) => (el.innerHTML = window.banuLogo()));
  $$('[data-art]').forEach((el) => (el.innerHTML = window.kampusFoto(el.dataset.art)));
  $('#hava').addEventListener('click', () => {
    havaMod = HAVA_MODLARI[(HAVA_MODLARI.indexOf(havaMod) + 1) % HAVA_MODLARI.length];
    havaUygula();
    toast(havaMod === 'canli' ? 'Canlı hava durumuna dönüldü.' : 'Hava önizlemesi: ' + { kar: 'kar', yagmur: 'yağmur', acik: 'güneşli' }[havaMod]);
  });
  havaDurumu();
  setInterval(havaDurumu, 15 * 60 * 1000);

  sb.auth.onAuthStateChange((olay) => {
    if (olay === 'SIGNED_OUT' && !$('#uygulama').hidden) girisGoster();
  });

  (async () => {
    const { data: { session } } = await sb.auth.getSession();
    if (session) await paneliAc();
    else girisGoster();
  })();
})();
