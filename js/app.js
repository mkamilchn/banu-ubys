/* =========================================================
   BANÜ Bilgi Sistemi — uygulama
   Tüm veriler Supabase (PostgreSQL + Auth + Realtime) üzerinden gelir.
   Öğrenci paneli bu dosyada; öğretim üyesi paneli js/hoca.js içindedir.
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
  const AZ_HAREKET = window.matchMedia('(prefers-reduced-motion: reduce)');

  const S = {
    rol: 'ogrenci', ogr: null, kayitlar: [], ist: {}, transkript: [], siralama: null, duyurular: [],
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
  // Sayı: animasyonla 0'dan sayarak gösterilir (data-sayac)
  const sayi = (n, ondalik = 0) => `<span data-sayac="${n}" data-ondalik="${ondalik}">${Number(n).toFixed(ondalik)}</span>`;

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
    el.setAttribute('role', tip === 'hata' ? 'alert' : 'status');
    el.innerHTML = `<i class="fa-solid ${tip === 'hata' ? 'fa-circle-exclamation' : 'fa-circle-check'}"></i><span>${esc(mesaj)}</span>`;
    $('#toastlar').append(el);
    setTimeout(() => { el.classList.add('gidiyor'); setTimeout(() => el.remove(), 260); }, tip === 'hata' ? 5000 : 3400);
  }

  /* ---------------- modal ---------------- */
  let modalOncekiOdak = null;
  function modalAc(baslik, ikon, govde, { genis = false } = {}) {
    modalKapat(true);
    modalOncekiOdak = document.activeElement;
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
    const odak = $('.modal-govde input:not([disabled]), .modal-govde textarea, .modal-govde select', arka) || $('.kapat', arka);
    setTimeout(() => odak?.focus({ preventScroll: true }), 30);
    return $('.modal-govde', arka);
  }
  function modalKapat(hemen = false) {
    $$('.modal-arka').forEach((m) => {
      if (m.dataset.kapaniyor) return;
      m.dataset.kapaniyor = '1';
      m._kapaninca?.();
      if (hemen || AZ_HAREKET.matches) m.remove();
      else { m.classList.add('kapaniyor'); setTimeout(() => m.remove(), 160); }
    });
    if (!hemen && modalOncekiOdak?.isConnected) modalOncekiOdak.focus({ preventScroll: true });
    if (!hemen) modalOncekiOdak = null;
  }
  // Onay penceresi: Promise<boolean>
  function onayla({ baslik, mesaj, evet = 'Tamam', hayir = 'Vazgeç', tehlike = false, ikon = 'fa-solid fa-circle-question' }) {
    return new Promise((coz) => {
      const g = modalAc(baslik, ikon, `
        <div class="onay-metin">${mesaj}</div>
        <div class="onay-alt">
          <button type="button" class="btn cerceve" data-onay="0">${esc(hayir)}</button>
          <button type="button" class="btn ${tehlike ? 'kirmizi' : 'birincil'}" data-onay="1">${esc(evet)}</button>
        </div>`);
      const arka = g.closest('.modal-arka');
      let bitti = false;
      const bitir = (v) => { if (!bitti) { bitti = true; coz(v); } };
      arka._kapaninca = () => bitir(false);
      $$('[data-onay]', g).forEach((b) => b.addEventListener('click', () => { bitir(b.dataset.onay === '1'); modalKapat(); }));
      setTimeout(() => $('[data-onay="1"]', g)?.focus(), 40);
    });
  }

  function supabaseHata(error, varsayilan = 'İşlem başarısız oldu.') {
    console.error(error);
    if (!error) return varsayilan;
    if (error.code === '23505') return 'Bu kayıt zaten mevcut.';
    if (/failed to fetch|network/i.test(error.message || '')) return 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.';
    return error.message || varsayilan;
  }

  function csvIndir(dosya, satirlar) {
    const hucre = (h) => { const s = String(h ?? ''); return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const metin = '﻿' + satirlar.map((r) => r.map(hucre).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob([metin], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: dosya });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ---------------- animasyonlar ---------------- */
  // .kademeli kapsayıcıların çocukları sırayla belirir; [data-sayac] sayıları 0'dan sayar.
  function animasyonlar(kap = document) {
    if (!kap) return;
    $$('.kademeli, .cipler', kap).forEach((k) => [...k.children].forEach((c, i) => c.style.setProperty('--sira', i)));
    if (kap.matches?.('.kademeli, .cipler')) [...kap.children].forEach((c, i) => c.style.setProperty('--sira', i));
    if (AZ_HAREKET.matches) return;
    $$('[data-sayac]', kap).forEach((el) => {
      const hedef = Number(el.dataset.sayac), ond = +el.dataset.ondalik || 0;
      if (!isFinite(hedef) || hedef === 0) return;
      const bas = performance.now(), sure = 700;
      const adim = (t) => {
        const p = Math.min(1, (t - bas) / sure);
        el.textContent = (hedef * (1 - Math.pow(1 - p, 3))).toFixed(ond);
        if (p < 1 && el.isConnected) requestAnimationFrame(adim);
      };
      requestAnimationFrame(adim);
    });
  }

  /* =========================================================
     GİRİŞ / ÇIKIŞ
     ========================================================= */
  const GIRIS = {
    ogrenci: {
      sistem: 'Öğrenci Bilgi Sistemi', baslik: 'Öğrenci Girişi', aciklama: 'Kurumsal öğrenci e-postan ve şifrenle giriş yap.',
      etiket: 'Öğrenci E-postası', yer: 'ogrencino@ogr.bandirma.edu.tr', ipucu: 'Sadece öğrenci numaranı da yazabilirsin.',
      slogan: 'Derslerin, sınav notların, ders programın ve danışmanın tek ekranda.', uzanti: C.OGRENCI_EPOSTA_UZANTISI,
    },
    hoca: {
      sistem: 'Akademik Bilgi Sistemi', baslik: 'Öğretim Üyesi Girişi', aciklama: 'Kurumsal e-posta adresiniz ve şifrenizle giriş yapın.',
      etiket: 'Kurumsal E-posta', yer: 'ad.soyad@bandirma.edu.tr', ipucu: 'Sadece ad.soyad kısmını da yazabilirsiniz.',
      slogan: 'Not girişi, not itirazları, danışmanlık ve ders programınız tek ekranda.', uzanti: C.HOCA_EPOSTA_UZANTISI,
    },
  };
  let girisRol = localStorage.getItem('ubys-giris-rol') === 'hoca' ? 'hoca' : 'ogrenci';

  function girisRolSec(rol, animasyon = true) {
    girisRol = rol;
    localStorage.setItem('ubys-giris-rol', rol);
    const m = GIRIS[rol];
    const form = $('#giris-form');
    form.classList.toggle('hoca', rol === 'hoca');
    $$('[data-rol-sec]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.rolSec === rol)));
    $('#g-sistem').textContent = m.sistem;
    $('#g-baslik').textContent = m.baslik;
    $('#g-aciklama').textContent = m.aciklama;
    $('#g-etiket').textContent = m.etiket;
    $('#g-eposta').placeholder = m.yer;
    $('#g-ipucu').textContent = m.ipucu;
    $('#g-slogan').textContent = m.slogan;
    $('#giris-hata').hidden = true;
    if (animasyon) ['#g-baslik', '#g-aciklama', '#g-slogan'].forEach((s) => { const el = $(s); el.classList.remove('degisti'); void el.offsetWidth; el.classList.add('degisti'); });
  }
  $$('[data-rol-sec]').forEach((b) => b.addEventListener('click', () => { girisRolSec(b.dataset.rolSec); $('#g-eposta').focus(); }));

  // "Ayşe.Gündoğdu" → "ayse.gundogdu" (e-posta adreslerinde Türkçe karakter yok)
  const asciiYap = (s) => s.toLocaleLowerCase('tr-TR').replace(/[çğıöşü]/g, (c) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' }[c]));

  function girisGoster() {
    if (S.kanal) { sb.removeChannel(S.kanal); S.kanal = null; }
    HOCA.temizle();
    Object.assign(S, { ogr: null, kayitlar: [], mesajlar: [], mesajlarYuklendi: false, donem: AKTIF, hedefler: {}, sekme: 'ana' });
    clearTimeout(K.zamanlayici);
    Object.assign(K, { donem: null, dersler: [], talep: null, secim: new Set(), yuklendi: false, zamanlayici: null, kayitZaman: null, mesgul: false });
    modalKapat(true);
    $('#yukleniyor').hidden = true;
    $('#uygulama').hidden = true;
    $('#giris').hidden = false;
    $('#sohbet-rozet').hidden = true;
    history.replaceState(null, '', location.pathname);
    girisRolSec(girisRol, false);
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
    const m = GIRIS[girisRol];
    let eposta = $('#g-eposta').value.trim();
    const sifre = $('#g-sifre').value;
    if (!eposta || !sifre) return girisHata('E-posta ve şifre alanlarını doldurun.');
    eposta = girisRol === 'hoca' ? asciiYap(eposta) : eposta.toLowerCase();
    if (!eposta.includes('@')) eposta += m.uzanti;
    if (girisRol === 'hoca' && eposta.endsWith(C.OGRENCI_EPOSTA_UZANTISI)) return girisHata('Bu bir öğrenci e-postası. Öğrenci girişi için üstteki "Öğrenci" sekmesini seçin.');
    if (!eposta.endsWith(m.uzanti)) return girisHata(`Lütfen ${m.uzanti} uzantılı ${girisRol === 'hoca' ? 'kurumsal' : 'öğrenci'} e-postanı kullan.`);

    const btn = $('#giris-btn');
    btn.disabled = true; btn.classList.add('yukleniyor-btn'); btn.querySelector('span').textContent = 'Giriş yapılıyor…';
    const { data, error } = await sb.auth.signInWithPassword({ email: eposta, password: sifre });
    btn.disabled = false; btn.classList.remove('yukleniyor-btn'); btn.querySelector('span').textContent = 'Giriş Yap';
    if (error) {
      return girisHata(/invalid login/i.test(error.message) ? 'E-posta veya şifre hatalı.' : supabaseHata(error, 'Giriş yapılamadı.'));
    }
    const hesapRol = data.user?.app_metadata?.rol === 'hoca' ? 'hoca' : 'ogrenci';
    if (hesapRol !== girisRol) {
      await sb.auth.signOut();
      return girisHata(hesapRol === 'hoca' ? 'Bu bir öğretim üyesi hesabı. "Öğretim Üyesi" sekmesinden giriş yapın.' : 'Bu bir öğrenci hesabı. "Öğrenci" sekmesinden giriş yap.');
    }
    $('#g-sifre').value = '';
    await paneliAc(data.session);
  });

  $('#sifre-goster').addEventListener('click', () => {
    const i = $('#g-sifre');
    const goster = i.type === 'password';
    i.type = goster ? 'text' : 'password';
    $('#sifre-goster').innerHTML = `<i class="fa-regular ${goster ? 'fa-eye-slash' : 'fa-eye'}"></i>`;
    $('#sifre-goster').setAttribute('aria-label', goster ? 'Şifreyi gizle' : 'Şifreyi göster');
  });
  ['keyup', 'keydown'].forEach((ev) => $('#g-sifre').addEventListener(ev, (e) => {
    if (e.getModifierState) $('#capslock').hidden = !e.getModifierState('CapsLock');
  }));

  /* ---------- Şifremi unuttum: e-postaya sıfırlama bağlantısı ---------- */
  const SIFRE_YENILE = 'sifre-yenile';
  const parolaHatasi = (p1, p2) => {
    if (p1.length < 8 || !/[a-zA-ZğüşöçıİĞÜŞÖÇ]/.test(p1) || !/\d/.test(p1)) return 'Parola en az 8 karakter olmalı ve harf ile rakam içermelidir.';
    if (p1 !== p2) return 'Parolalar eşleşmiyor.';
    return '';
  };
  // Giriş formundaki gibi: "2210..." → öğrenci e-postası, "ad.soyad" → kurumsal e-posta
  function epostaDuzenle(ham) {
    const m = GIRIS[girisRol];
    let e = ham.trim();
    e = girisRol === 'hoca' ? asciiYap(e) : e.toLowerCase();
    if (e && !e.includes('@')) e += m.uzanti;
    return e;
  }
  // Şifremi unuttum: önce yöntem sorulur (e-posta bağlantısı ya da SMS kodu)
  $('#sifremi-unuttum').addEventListener('click', () => {
    const g = modalAc('Şifremi Unuttum', 'fa-solid fa-key', '');
    const hocaMi = girisRol === 'hoca';
    let zamanlayici = null;
    g.closest('.modal-arka')._kapaninca = () => clearInterval(zamanlayici);
    const geriBtn = '<button type="button" class="link-btn sifirla-geri" data-sifirla-geri><i class="fa-solid fa-arrow-left"></i> Yöntemi değiştir</button>';
    const mesaj = (id, html, tur = 'hata') => { const el = $('#' + id, g); el.className = tur; el.innerHTML = html; el.hidden = !html; };

    function yontemSec() {
      clearInterval(zamanlayici);
      g.innerHTML = `
        <p class="soluk sifirla-not">Şifre yenileme bilgisini nereye gönderelim?</p>
        <div class="sifirla-yontemler" role="group" aria-label="Şifre yenileme yöntemi">
          <button type="button" class="sifirla-yontem" data-yontem="eposta">
            <span class="ikon-kutu"><i class="fa-regular fa-envelope"></i></span>
            <span><b>E-posta ile</b><small>${hocaMi ? 'Kurumsal e-postanıza' : 'Öğrenci e-postana'} şifre yenileme bağlantısı gelir.</small></span>
            <i class="fa-solid fa-chevron-right ok"></i></button>
          <button type="button" class="sifirla-yontem" data-yontem="sms" ${hocaMi ? 'disabled' : ''}>
            <span class="ikon-kutu"><i class="fa-solid fa-mobile-screen-button"></i></span>
            <span><b>SMS ile</b><small>${hocaMi ? 'Öğretim üyesi hesaplarında kayıtlı cep telefonu bulunmuyor.' : 'Kayıtlı cep telefonuna 6 haneli doğrulama kodu gelir.'}</small></span>
            <i class="fa-solid fa-chevron-right ok"></i></button>
        </div>`;
      $$('[data-yontem]', g).forEach((b) => b.addEventListener('click', () => (b.dataset.yontem === 'sms' ? smsAdim() : epostaAdim())));
      setTimeout(() => $('[data-yontem]', g)?.focus(), 50);
    }

    function epostaAdim() {
      const m = GIRIS[girisRol];
      g.innerHTML = `
        <form id="f-unuttum" novalidate>
          ${geriBtn}
          <p class="soluk sifirla-not">${hocaMi ? 'Kurumsal e-posta adresinizi' : 'Öğrenci e-postanı ya da numaranı'} yaz; kayıtlıysa şifre yenileme bağlantısı gönderilir.</p>
          <label class="alan"><span>${esc(m.etiket)}</span><div class="girdi"><i class="fa-regular fa-envelope"></i>
            <input name="eposta" type="text" autocomplete="username" placeholder="${esc(m.yer)}" value="${esc($('#g-eposta').value.trim())}" required></div></label>
          <div id="unuttum-mesaj" hidden></div>
          <button class="btn birincil genis" type="submit"><i class="fa-solid fa-paper-plane"></i> Bağlantı Gönder</button>
        </form>`;
      const f = $('#f-unuttum', g);
      $('[data-sifirla-geri]', g).onclick = yontemSec;
      setTimeout(() => f.eposta.focus(), 50);
      f.onsubmit = async (e) => {
        e.preventDefault();
        mesaj('unuttum-mesaj', '');
        const eposta = epostaDuzenle(f.eposta.value);
        if (!eposta) return mesaj('unuttum-mesaj', 'E-posta adresini yaz.');
        if (!eposta.endsWith(m.uzanti) || !/^[^@\s]+@[^@\s]+$/.test(eposta)) return mesaj('unuttum-mesaj', `Lütfen ${m.uzanti} uzantılı bir adres yaz.`);
        const btn = $('button[type=submit]', f); btn.disabled = true;
        const { error } = await sb.auth.resetPasswordForEmail(eposta, { redirectTo: `${location.origin}${location.pathname}?${SIFRE_YENILE}=1` });
        btn.disabled = false;
        if (error && /rate|too many|429|seconds/i.test(error.message + error.status)) return mesaj('unuttum-mesaj', 'Çok sık deneme yapıldı. Lütfen birkaç dakika sonra tekrar dene.');
        // Hesabın var olup olmadığı belli edilmez (kullanıcı adı taraması engellenir)
        mesaj('unuttum-mesaj', `<i class="fa-solid fa-circle-check"></i> <b>${esc(eposta)}</b> sistemde kayıtlıysa şifre yenileme bağlantısı gönderildi. Gelen kutunu (ve gereksiz klasörünü) kontrol et.`, 'basari');
        btn.innerHTML = '<i class="fa-solid fa-rotate-right"></i> Tekrar Gönder';
      };
    }

    // "0548 011 18 31" → "+905480111831"
    const telDuzenle = (ham) => { const r = ham.replace(/\D/g, '').replace(/^(90)?0?/, ''); return /^5\d{9}$/.test(r) ? '+90' + r : null; };
    const telMaske = (t) => `0${t.slice(3, 6)} *** ** ${t.slice(-4, -2)} ${t.slice(-2)}`;

    async function smsGonder(tel) {
      const { error } = await sb.auth.signInWithOtp({ phone: tel, options: { shouldCreateUser: false } });
      if (!error) return null;
      const m = `${error.message} ${error.code || ''} ${error.status || ''}`;
      if (/rate|too many|429|seconds/i.test(m)) return 'Çok sık kod istendi. Lütfen biraz bekleyip tekrar dene.';
      if (/provider|sms_send|twilio|unsupported|phone.*(disabled|not enabled)/i.test(m)) return 'SMS servisi şu an kullanılamıyor. Lütfen e-posta ile yenilemeyi dene.';
      return null; // kayıtsız numara vb.: hesabın varlığı belli edilmez
    }

    function smsAdim() {
      g.innerHTML = `
        <form id="f-sms" novalidate>
          ${geriBtn}
          <p class="soluk sifirla-not">Öğrenci bilgilerinde kayıtlı cep telefonu numaranı yaz; kayıtlıysa 6 haneli doğrulama kodu gönderilir.</p>
          <label class="alan"><span>Cep Telefonu</span><div class="girdi"><i class="fa-solid fa-mobile-screen-button"></i>
            <input name="tel" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="05XX XXX XX XX" maxlength="16" required></div></label>
          <div id="sms-mesaj" hidden></div>
          <button class="btn birincil genis" type="submit"><i class="fa-solid fa-comment-sms"></i> Kod Gönder</button>
        </form>`;
      const f = $('#f-sms', g);
      $('[data-sifirla-geri]', g).onclick = yontemSec;
      setTimeout(() => f.tel.focus(), 50);
      f.onsubmit = async (e) => {
        e.preventDefault();
        mesaj('sms-mesaj', '');
        const tel = telDuzenle(f.tel.value);
        if (!tel) return mesaj('sms-mesaj', 'Telefon numarasını 05XX XXX XX XX biçiminde yaz.');
        const btn = $('button[type=submit]', f); btn.disabled = true;
        const hata = await smsGonder(tel);
        btn.disabled = false;
        if (hata) return mesaj('sms-mesaj', hata);
        kodAdim(tel);
      };
    }

    function kodAdim(tel) {
      g.innerHTML = `
        <form id="f-kod" novalidate>
          ${geriBtn}
          <p class="soluk sifirla-not"><b>${esc(telMaske(tel))}</b> numarası kayıtlıysa 6 haneli doğrulama kodu gönderildi. Kodu aşağıya yaz.</p>
          <label class="alan"><span>Doğrulama Kodu</span><div class="girdi"><i class="fa-solid fa-shield-halved"></i>
            <input name="kod" class="kod-girdi" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••" required></div></label>
          <div id="kod-mesaj" hidden></div>
          <button class="btn birincil genis" type="submit"><i class="fa-solid fa-check"></i> Kodu Doğrula</button>
          <button type="button" class="link-btn sifirla-tekrar" data-kod-tekrar disabled></button>
        </form>`;
      const f = $('#f-kod', g);
      const tekrar = $('[data-kod-tekrar]', g);
      $('[data-sifirla-geri]', g).onclick = yontemSec;
      const sayac = () => {
        let kalan = 60;
        clearInterval(zamanlayici);
        const yaz = () => { tekrar.disabled = kalan > 0; tekrar.textContent = kalan > 0 ? `Kodu tekrar gönder (${kalan} sn)` : 'Kodu tekrar gönder'; };
        yaz();
        zamanlayici = setInterval(() => { kalan--; yaz(); if (kalan <= 0) clearInterval(zamanlayici); }, 1000);
      };
      sayac();
      tekrar.onclick = async () => {
        tekrar.disabled = true;
        const hata = await smsGonder(tel);
        if (hata) { mesaj('kod-mesaj', hata); tekrar.disabled = false; return; }
        mesaj('kod-mesaj', '<i class="fa-solid fa-circle-check"></i> Yeni kod gönderildi.', 'basari');
        sayac();
      };
      f.kod.addEventListener('input', () => { f.kod.value = f.kod.value.replace(/\D/g, '').slice(0, 6); });
      setTimeout(() => f.kod.focus(), 50);
      f.onsubmit = async (e) => {
        e.preventDefault();
        mesaj('kod-mesaj', '');
        const token = f.kod.value.trim();
        if (!/^\d{6}$/.test(token)) return mesaj('kod-mesaj', 'Kod 6 haneli olmalı.');
        const btn = $('button[type=submit]', f); btn.disabled = true;
        const { data, error } = await sb.auth.verifyOtp({ phone: tel, token, type: 'sms' });
        btn.disabled = false;
        if (error || !data?.session) {
          return mesaj('kod-mesaj', /rate|too many|429/i.test(error?.message || '') ? 'Çok fazla deneme yapıldı. Biraz bekle.' : 'Kod hatalı ya da süresi dolmuş.');
        }
        clearInterval(zamanlayici);
        modalKapat(true);
        yeniSifreGoster(data.session);
      };
    }

    yontemSec();
  });

  // E-postadaki bağlantıyla dönülünce: yeni şifre belirlenir, ardından panel açılır
  function yeniSifreGoster(session) {
    $('#yukleniyor').hidden = true;
    $('#giris').hidden = false;
    let tamam = false;
    const g = modalAc('Yeni Şifre Belirle', 'fa-solid fa-lock', `
      <form id="f-yeni-sifre">
        <p class="soluk sifirla-not"><b>${esc(session.user.email || '+' + session.user.phone)}</b> hesabı için yeni şifreni belirle.</p>
        <label class="alan"><span>Yeni Şifre</span><div class="girdi"><i class="fa-solid fa-key"></i><input type="password" name="p1" minlength="8" autocomplete="new-password" required></div>
          <small class="soluk">En az 8 karakter; harf ve rakam içermeli.</small></label>
        <label class="alan"><span>Yeni Şifre (tekrar)</span><div class="girdi"><i class="fa-solid fa-key"></i><input type="password" name="p2" autocomplete="new-password" required></div></label>
        <div class="hata" id="yeni-sifre-hata" hidden></div>
        <button class="btn birincil genis">Şifreyi Kaydet ve Giriş Yap</button>
      </form>`);
    const arka = g.closest('.modal-arka');
    // Şifre belirlenmeden pencere kapatılırsa kurtarma oturumu kapatılır
    arka._kapaninca = () => { if (!tamam) sb.auth.signOut().finally(() => { girisGoster(); girisHata('Şifre değiştirilmedi. Yeni bir bağlantı isteyebilirsin.'); }); };
    const f = $('#f-yeni-sifre', g);
    setTimeout(() => f.p1.focus(), 50);
    f.onsubmit = async (e) => {
      e.preventDefault();
      const h = $('#yeni-sifre-hata', g);
      const hata = parolaHatasi(f.p1.value, f.p2.value);
      if (hata) { h.textContent = hata; h.hidden = false; return; }
      const btn = $('button', f); btn.disabled = true;
      const { error } = await sb.auth.updateUser({ password: f.p1.value });
      btn.disabled = false;
      if (error) {
        h.textContent = /same|different/i.test(error.message) ? 'Yeni şifre eskisiyle aynı olamaz.' : supabaseHata(error, 'Şifre güncellenemedi.');
        h.hidden = false; return;
      }
      tamam = true;
      modalKapat(true);
      history.replaceState(null, '', location.pathname);
      girisRolSec(session.user.app_metadata?.rol === 'hoca' ? 'hoca' : 'ogrenci', false);
      toast('Şifren güncellendi. Hoş geldin!');
      await paneliAc(session);
    };
  }

  async function cikisYap() {
    if (S.rol === 'hoca' && !(await HOCA.degisiklikVarsaSor())) return;
    await sb.auth.signOut();
    girisGoster();
    toast('Güvenli şekilde çıkış yapıldı.');
  }

  /* =========================================================
     PANEL AÇILIŞI (rol: öğrenci / öğretim üyesi)
     ========================================================= */
  async function paneliAc(session) {
    S.rol = session?.user?.app_metadata?.rol === 'hoca' ? 'hoca' : 'ogrenci';
    document.body.dataset.rol = S.rol;
    const R = rol();
    $('#giris').hidden = true;
    $('#yukleniyor').hidden = false;
    try {
      await Promise.all([R.yukle(session), duyurulariYukle()]);
    } catch (err) {
      console.error(err);
      await sb.auth.signOut();
      girisGoster();
      girisHata(supabaseHata(err, 'Veriler yüklenemedi.'));
      return;
    }
    $('#ust-sistem').textContent = R.sistemAdi;
    $('#ust-sohbet').title = S.rol === 'hoca' ? 'Danışmanlık mesajları' : 'Danışmanınla sohbet';
    $('#yukleniyor').hidden = true;
    $('#uygulama').hidden = false;
    R.hero();
    // telefondaki açılır menünün başlığı
    const adKutu = document.createElement('div');
    adKutu.innerHTML = $('#h-ad').innerHTML.replace(/<br\s*\/?>|<\/span>/g, ' $&');
    $('#yan-ad').textContent = adKutu.textContent.replace(/\s+/g, ' ').trim();
    $('#yan-alt').textContent = S.rol === 'hoca' ? 'Öğretim Üyesi' : `${S.ogr.ogrenci_no} · ${S.ogr.bolum?.ad || ''}`;
    const h = location.hash.slice(1);
    sekmeAc(R.SEKMELER.includes(h) ? h : 'ana', { zorla: true, gecmis: false });
    history.replaceState(null, '', '#' + S.sekme);
    havaUygula();
    R.kanalAc();
  }

  async function duyurulariYukle() {
    const { data, error } = await sb.from('duyurular')
      .select('*, yazar:ogretim_uyeleri(unvan, ad, soyad), ders:dersler(kod, ad)')
      .order('tarih', { ascending: false }).order('id', { ascending: false });
    if (error) throw error;
    S.duyurular = data;
  }

  // Yeni / silinen duyuru (Realtime): liste yeniden çekilir, açık ekran tazelenir
  let duyuruZamanlayici = null;
  function duyuruDegisti(p) {
    clearTimeout(duyuruZamanlayici);
    duyuruZamanlayici = setTimeout(async () => {
      const onceki = new Set(S.duyurular.map((d) => d.id));
      try { await duyurulariYukle(); } catch { return; }
      duyurulariTazele();
      if (p?.eventType !== 'INSERT') return;
      const yeni = S.duyurular.find((d) => !onceki.has(d.id));
      if (yeni && !(S.rol === 'hoca' && yeni.yazar_id === HOCA.hocaId())) {
        toast(`Yeni duyuru${yeni.ders ? ' · ' + yeni.ders.kod : ''}: ${yeni.baslik}`);
      }
    }, 250);
  }
  function duyurulariTazele() {
    if (S.sekme === 'duyurular') { duyurularSayfa(); return; }
    const liste = $('#ana-duyurular');
    if (liste) liste.innerHTML = duyuruListeHtml(+liste.dataset.adet);
  }

  const kayitlarSorgu = () => sb.from('kayitlar')
    .select('id, devamsizlik, ders:dersler(*, hoca:ogretim_uyeleri(unvan, ad, soyad), sinavlar(*), saatler:ders_saatleri(*)), notlar(*)');

  async function verileriYukle() {
    const [o, k, i, t, s] = await Promise.all([
      sb.from('ogrenciler').select('*, bolum:bolumler(*), danisman:ogretim_uyeleri(unvan, ad, soyad, eposta, ofis)').maybeSingle(),
      kayitlarSorgu(),
      sb.rpc('ders_istatistikleri'),
      sb.rpc('transkriptim'),
      sb.rpc('benim_siralamam'),
    ]);
    for (const r of [o, k, i, t, s]) if (r.error) throw r.error;
    if (!o.data) throw new Error('Bu hesap bir öğrenci kaydıyla eşleşmiyor.');
    S.ogr = o.data;
    notVerisiniUygula(k.data, i.data, t.data, s.data);
  }

  function notVerisiniUygula(kayitlar, ist, transkript, siralama) {
    S.kayitlar = kayitlar;
    S.kayitlar.forEach((x) => x.ders.sinavlar.sort((a, b) => a.sira - b.sira));
    S.ist = Object.fromEntries(ist.map((x) => [x.sinav_id, x]));
    S.transkript = transkript;
    S.siralama = siralama?.[0] || null;
  }

  // Öğretim üyesi not girince (Realtime) öğrencinin notları sessizce yenilenir
  let notYenileZamanlayici = null;
  const notImzasi = () => JSON.stringify(S.kayitlar.map((k) => k.notlar.map((n) => [n.id, n.puan, n.girmedi]).sort()));
  function notlarDegisti() {
    clearTimeout(notYenileZamanlayici);
    notYenileZamanlayici = setTimeout(async () => {
      if (S.rol !== 'ogrenci' || !S.ogr) return;
      const once = notImzasi();
      const [k, i, t, s] = await Promise.all([kayitlarSorgu(), sb.rpc('ders_istatistikleri'), sb.rpc('transkriptim'), sb.rpc('benim_siralamam')]);
      if ([k, i, t, s].some((r) => r.error) || !S.ogr) return;
      notVerisiniUygula(k.data, i.data, t.data, s.data);
      if (notImzasi() === once) return;
      heroCiz();
      if (['ana', 'notdurum', 'hedef', 'transkript'].includes(S.sekme)) OGRENCI.sayfalar[S.sekme]();
      toast('Not bilgilerin güncellendi.');
    }, 600);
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
  const cip = (ikon, renk, baslik, deger, ek = '') => `
    <div class="cip"><span class="ikon-kutu ${renk}"><i class="${ikon}"></i></span>
      <div><small>${baslik}</small><b>${deger}</b></div>${ek}</div>`;

  function heroCiz() {
    const o = S.ogr;
    const sir = S.siralama;
    $('#h-ad').innerHTML = `${esc(o.ad)}<br>${esc(trUp(o.soyad))}`;
    $('#h-alt').innerHTML = 'Bandırma Onyedi Eylül Üniversitesi<br>Öğrenci Bilgi Sistemi';
    $('#cipler').innerHTML =
      cip('fa-solid fa-graduation-cap', 'mavi', 'Eğitim Seviyesi', `${o.sinif}. Sınıf`) +
      cip('fa-solid fa-bookmark', 'mor', 'Bölüm', esc(o.bolum.ad)) +
      cip('fa-solid fa-chart-line', 'yesil', 'Genel Ortalama',
        sir?.gno != null ? `${sayi(sir.gno, 2)} <small style="display:inline;font-weight:600">· bölümde ${sir.bolum_sira}/${sir.bolum_mevcut}</small>` : '<span title="İlk dönem tamamlanınca hesaplanır">—</span>') +
      cip('fa-solid fa-user-tie', 'turuncu', 'Danışman', esc(hocaAd(o.danisman)),
        '<button class="sohbet-mini" data-sekme="sohbet"><i class="fa-solid fa-comments"></i> Sohbet</button>');
    animasyonlar($('#hero'));
  }

  /* ---------- hava durumu: kampüs görseli canlı havaya göre değişir ---------- */
  // Hava rozetine tıklayınca önizleme modları arasında geçilir (sunum için).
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
      if (!r.ok) throw new Error('hava');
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
    ['hava-acik', 'hava-bulut', 'hava-yagmur', 'hava-kar', 'hava-sis'].forEach((c) => cl.remove(c));
    cl.add('hava-' + h.tur);
    parcaciklar(['kar', 'yagmur'].includes(h.tur) ? h.tur : '');

    const el = $('#hava');
    if (!havaCanli && !onizleme) { el.hidden = true; return; }
    el.innerHTML = `<span class="hava-ikon" style="${h.gunduz ? '' : 'background:linear-gradient(135deg,#312e81,#1e3a8a)'}"><i class="fa-solid ${h.ikon}"></i></span>
      <div><b>${h.sicaklik != null ? Math.round(h.sicaklik) + '°' : ''}</b> <span>${h.ad}</span>${onizleme ? '<span class="onizleme">ÖNİZLEME</span>' : ''}
      <small><i class="fa-solid fa-location-dot"></i> BANÜ Merkez Yerleşke${!onizleme && h.ruzgar != null ? ` · rüzgâr ${Math.round(h.ruzgar)} km/s` : ''}</small></div>`;
    el.hidden = false;
  }

  let sonParcacik = null;
  function parcaciklar(tur) {
    if (AZ_HAREKET.matches) tur = '';
    if (tur === sonParcacik) return; // aynı hava için parçacıkları baştan üretme
    sonParcacik = tur;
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
  async function sekmeAc(ad, { zorla = false, gecmis = true } = {}) {
    const R = rol();
    if (!R.SEKMELER.includes(ad)) ad = 'ana';
    if (!zorla && ad !== S.sekme && R.kaydedilmemis?.() && !(await R.degisiklikVarsaSor())) return false;
    S.sekme = ad;
    if (gecmis && location.hash !== '#' + ad) history.pushState(null, '', '#' + ad);
    const nav = $('#sekmeler');
    $$('#sekmeler button').forEach((b) => {
      const aktif = b.dataset.sekme === ad;
      b.classList.toggle('aktif', aktif);
      if (aktif) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
      // telefonda sekmeler yatay kayar: aktif sekme ortaya gelsin
      if (aktif && nav.scrollWidth > nav.clientWidth) {
        nav.scrollTo({ left: b.offsetLeft - (nav.clientWidth - b.offsetWidth) / 2, behavior: AZ_HAREKET.matches ? 'auto' : 'smooth' });
      }
    });
    yanMenu(false);
    const ic = $('#icerik');
    ic.style.animation = 'none'; void ic.offsetWidth; ic.style.animation = '';
    R.sayfalar[ad]();
    animasyonlar(ic);
    if (S.rol === 'ogrenci' && ad === 'sohbet') $('#sohbet-rozet').hidden = true;
    return true;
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
          <div class="ders-izgara kademeli">${kayitlar.map(dersKarti).join('') || '<p class="bos">Bu dönemde kayıtlı ders yok.</p>'}</div>
        </section>
        <div class="sag-kolon kademeli">
          ${duyuruKarti(5)}
          <section class="kart panel" id="mini-yemek"><div class="skeleton" style="height:120px"></div></section>
          <section class="kart panel" id="mini-kart"><div class="skeleton" style="height:140px"></div></section>
        </div>
      </div>`;
    $('#donem-sec').onchange = (e) => { S.donem = e.target.value; anaSayfa(); animasyonlar($('#icerik')); };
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
      const tikla = n && !n.girmedi;
      return `<tr class="${tikla ? 'tikla' : ''}" data-analiz="${k.id}:${s.id}" ${tikla ? 'title="Sınav analizini görmek için tıkla" tabindex="0"' : ''}>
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
          <div class="duyuru-arac">
            ${S.rol === 'hoca' ? '<button class="btn cerceve kucuk" data-duyuru-yayinla><i class="fa-solid fa-plus"></i> Yayınla</button>' : ''}
            <button class="link-btn" data-sekme="duyurular">Tüm Duyurular →</button>
          </div>
        </div>
        <div class="duyuru-liste" id="ana-duyurular" data-adet="${adet}">${duyuruListeHtml(adet)}</div>
      </section>`;
  }
  const duyuruListeHtml = (adet) => S.duyurular.slice(0, adet).map(duyuruSatir).join('') || '<p class="bos kucuk">Duyuru yok.</p>';
  const benimDuyurum = (d) => S.rol === 'hoca' && d.yazar_id != null && d.yazar_id === HOCA.hocaId();
  const duyuruSatir = (d) => `
    <div class="duyuru" data-duyuru="${d.id}" tabindex="0" role="button" aria-expanded="false">
      <span class="dot" style="background:${esc(d.renk)}"></span>
      <b>${d.ders ? `<span class="duyuru-ders">${esc(d.ders.kod)}</span>` : ''}${esc(d.baslik)}</b>
      <time>${fmtTarih(d.tarih, { saat: false })}</time>
      <div class="detay">
        <span class="rozet" style="margin-right:6px">${esc(d.kategori)}</span><span class="duyuru-metin">${esc(d.icerik)}</span>
        ${d.yazar || benimDuyurum(d) ? `<div class="duyuru-alt">
          ${d.yazar ? `<span><i class="fa-solid fa-user-pen"></i> ${esc(hocaAd(d.yazar))}${d.ders ? ` · yalnızca ${esc(d.ders.kod)} öğrencilerine` : ''}</span>` : ''}
          ${benimDuyurum(d) ? `<button type="button" class="link-btn kirmizi-link" data-duyuru-sil="${d.id}"><i class="fa-regular fa-trash-can"></i> Sil</button>` : ''}
        </div>` : ''}
      </div>
    </div>`;

  /* ---------- Öğretim üyesi: duyuru yayınlama / silme ---------- */
  const DUYURU_KATEGORI = ['Akademik', 'Sınav', 'Etkinlik', 'Kampüs', 'Kariyer', 'Genel'];
  function duyuruYayinla() {
    const dersler = HOCA.duyuruDersleri();
    const g = modalAc('Duyuru Yayınla', 'fa-solid fa-bullhorn', `
      <form id="f-duyuru">
        <label class="alan"><span>Kime</span>
          <select class="girdi" name="hedef">
            <option value="">Tüm öğrenciler (genel duyuru)</option>
            ${dersler.map((d) => `<option value="${d.id}">${esc(d.kod)} · ${esc(d.ad)} öğrencileri</option>`).join('')}
          </select></label>
        <label class="alan"><span>Kategori</span>
          <select class="girdi" name="kategori">${DUYURU_KATEGORI.map((k) => `<option>${k}</option>`).join('')}</select></label>
        <label class="alan"><span>Başlık</span><div class="girdi"><i class="fa-solid fa-heading"></i><input name="baslik" maxlength="150" required autocomplete="off"></div></label>
        <label class="alan"><span>İçerik</span><textarea class="girdi" name="icerik" rows="6" maxlength="3000" required></textarea>
          <small class="soluk" id="duyuru-sayac">0 / 3000</small></label>
        <div class="hata" id="duyuru-hata" hidden></div>
        <button class="btn birincil genis"><i class="fa-solid fa-paper-plane"></i> Yayınla</button>
      </form>`);
    const f = $('#f-duyuru', g);
    f.icerik.addEventListener('input', () => { $('#duyuru-sayac', g).textContent = `${f.icerik.value.length} / 3000`; });
    setTimeout(() => f.baslik.focus(), 50);
    f.onsubmit = async (e) => {
      e.preventDefault();
      const h = $('#duyuru-hata', g);
      const hata = (m) => { h.textContent = m; h.hidden = false; };
      const baslik = f.baslik.value.trim(), icerik = f.icerik.value.trim();
      if (baslik.length < 3) return hata('Başlık en az 3 karakter olmalı.');
      if (icerik.length < 3) return hata('İçerik en az 3 karakter olmalı.');
      const btn = $('button', f); btn.disabled = true;
      const { error } = await sb.from('duyurular').insert({ baslik, icerik, kategori: f.kategori.value, ders_id: f.hedef.value ? +f.hedef.value : null });
      btn.disabled = false;
      if (error) return hata(supabaseHata(error, 'Duyuru yayınlanamadı.'));
      modalKapat();
      try { await duyurulariYukle(); } catch { /* realtime yine getirir */ }
      S.duyuruFiltre = 'Tümü';
      duyurulariTazele();
      toast('Duyuru yayınlandı.');
    };
  }
  async function duyuruSil(id) {
    const d = S.duyurular.find((x) => x.id === id);
    if (!d) return;
    const ok = await onayla({ baslik: 'Duyuruyu sil', mesaj: `<b>${esc(d.baslik)}</b> duyurusu herkesten kaldırılacak. Bu işlem geri alınamaz.`, evet: 'Sil', tehlike: true, ikon: 'fa-regular fa-trash-can' });
    if (!ok) return;
    const { data, error } = await sb.from('duyurular').delete().eq('id', id).select('id');
    if (error || !data?.length) { toast(error ? supabaseHata(error, 'Duyuru silinemedi.') : 'Bu duyuruyu silme yetkiniz yok.'); return; }
    S.duyurular = S.duyurular.filter((x) => x.id !== id);
    duyurulariTazele();
    toast('Duyuru silindi.');
  }

  async function yemekMini() {
    const el = $('#mini-yemek');
    const { data } = await sb.from('yemek_menusu').select('*').gte('tarih', isoGun(new Date())).order('tarih').limit(1);
    if (!el.isConnected) return;
    const m = data?.[0];
    const bugun = m && m.tarih === isoGun(new Date());
    el.innerHTML = `
      <div class="panel-baslik"><h3><span class="ikon-kutu"><i class="fa-solid fa-utensils"></i></span>
        ${bugun ? 'Bugün Yemekhanede' : m ? `${GUNLER[new Date(m.tarih + 'T12:00').getDay() - 1] || ''} Menüsü` : 'Yemek Menüsü'}</h3>
        <button class="link-btn" data-islem="yemek">Haftalık →</button></div>
      ${m ? `<div class="mini-menu kademeli">
        ${(m.yemekler || []).map((y, i) => `<div><i class="fa-solid ${yemekIkon(y.ad, i)}"></i> <span>${esc(y.ad)}</span><small class="kcal">${y.kcal}</small></div>`).join('')}
        <div class="mm-alt"><span><i class="fa-solid fa-fire"></i> ${m.kalori} kcal</span><span class="ucret">${fmtPara(m.ucret)}</span><span>${fmtTarih(m.tarih + 'T12:00', { saat: false })}</span></div></div>`
        : '<p class="bos">Menü bulunamadı.</p>'}`;
    animasyonlar(el);
  }

  // Yemek adına göre ikon (ilk kalem her zaman çorba, ikincisi ana yemek)
  function yemekIkon(ad, i) {
    const a = ad.toLocaleLowerCase('tr-TR');
    if (i === 0 || a.includes('çorba')) return 'fa-mug-hot';
    if (/pilav|makarna|erişte|börek|spagetti/.test(a)) return 'fa-bowl-rice';
    if (/tatlı|kemalpaşa|supangle|keşkül|sütlaç|komposto/.test(a)) return 'fa-ice-cream';
    if (/meyve/.test(a)) return 'fa-apple-whole';
    if (/^ayran|^yoğurt|cacık/.test(a)) return 'fa-glass-water';
    if (/salata|piyaz|kısır|turşu|haydari|tarator|borani|sultan|söğüş/.test(a)) return 'fa-leaf';
    return i === 1 ? 'fa-drumstick-bite' : 'fa-carrot';
  }

  // Kampüs kart bakiyesi: bakiyeler tablosundan okunur (RLS: öğrenci yalnızca kendi satırını görür)
  async function bakiyeGetir() {
    const { data, error } = await sb.from('bakiyeler').select('bakiye').maybeSingle();
    if (error) throw error;
    return data ? Number(data.bakiye) : 0;
  }

  // Bakiye 0'dan (ya da önceki değerden) sayarak gelir
  function bakiyeSay(el, hedef, onceki = 0) {
    if (!el) return;
    if (AZ_HAREKET.matches || onceki === hedef) { el.textContent = fmtPara(hedef); return; }
    const bas = performance.now(), sure = 800;
    const adim = (t) => {
      const p = Math.min(1, (t - bas) / sure);
      el.textContent = fmtPara(onceki + (hedef - onceki) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(adim);
    };
    requestAnimationFrame(adim);
  }

  const kampusKartHtml = (etiket) => `
    <div class="kampus-kart">
      <div class="kk-ust"><small>${etiket}</small><span class="kk-cip" aria-hidden="true"></span></div>
      <div class="bakiye-buyuk" data-bakiye>—</div>
      <div class="kk-alt"><span>${esc(S.ogr.ad)} ${esc(trUp(S.ogr.soyad))}<br><span class="kk-no">${esc(S.ogr.ogrenci_no.replace(/(\d{4})(\d{2})(\d{3})/, '$1 $2 $3'))}</span></span><i class="fa-solid fa-anchor fa-2x" style="opacity:.6"></i></div>
    </div>`;

  async function kartMini() {
    const el = $('#mini-kart');
    let b = null;
    try { b = await bakiyeGetir(); } catch { /* sessizce geç */ }
    if (!el?.isConnected) return;
    el.innerHTML = `
      <div class="panel-baslik"><h3><span class="ikon-kutu"><i class="fa-regular fa-credit-card"></i></span> Kampüs Kart</h3>
        <button class="link-btn" data-islem="kart">Yükle →</button></div>
      ${kampusKartHtml('Bakiye')}`;
    S.bakiye = b;
    if (b != null) bakiyeSay($('[data-bakiye]', el), b); else $('[data-bakiye]', el).textContent = '—';
  }

  // Bakiye başka yerden değişince (yönetici, başka sekme) Realtime ile gelir
  function bakiyeDegisti(p) {
    const yeni = Number(p.new.bakiye), eski = S.bakiye;
    if (eski === yeni) return;
    S.bakiye = yeni;
    $$('[data-bakiye]').forEach((el) => {
      bakiyeSay(el, yeni, eski ?? 0);
      const kart = el.closest('.kampus-kart');
      kart?.classList.remove('parla'); void kart?.offsetWidth; kart?.classList.add('parla');
    });
    if (eski != null) {
      const fark = yeni - eski;
      toast(`Kart bakiyen ${fark > 0 ? 'arttı' : 'azaldı'}: ${fark > 0 ? '+' : ''}${fmtPara(fark)} · Yeni bakiye ${fmtPara(yeni)}`);
    }
    if (document.querySelector('#kart-hareketler')) kartHareketleriCiz();
  }

  async function kartHareketleriCiz() {
    const kap = $('#kart-hareketler');
    if (!kap) return;
    const { data, error } = await sb.from('kart_hareketleri').select('*').order('id', { ascending: false }).limit(8);
    if (error) return toast(supabaseHata(error), 'hata');
    if (!kap.isConnected) return;
    kap.innerHTML = data.map((x) => `<div class="hareket"><span><i class="fa-solid ${x.tutar > 0 ? 'fa-arrow-down-long art' : x.aciklama.startsWith('Yemek') ? 'fa-utensils' : x.aciklama.startsWith('Kafe') ? 'fa-mug-hot' : 'fa-arrow-up-long'}"></i>
        <span>${esc(x.aciklama)}<br><small class="soluk">${fmtTarih(x.tarih)}${x.kalan != null ? ` · kalan ${fmtPara(x.kalan)}` : ''}</small></span></span>
      <span class="${x.tutar > 0 ? 'art' : 'eks'}">${x.tutar > 0 ? '+' : ''}${fmtPara(x.tutar)}</span></div>`).join('') || '<p class="soluk">Hareket yok.</p>';
    kap.classList.add('kademeli'); animasyonlar(kap);
  }

  /* ---------------- SINAV ANALİZİ ---------------- */
  function histogram(dagilim, puan) {
    const max = Math.max(...dagilim, 1);
    const ben = puan == null ? -1 : Math.min(9, Math.floor(puan / 10));
    return `
      <div class="histogram">${dagilim.map((c, i) => `
        <div class="bar ${i === ben ? 'ben' : ''}" style="height:${Math.max(3, (c / max) * 100)}%;--sira:${i}"
             title="${i * 10}–${i === 9 ? 100 : i * 10 + 9}: ${c} öğrenci"><span>${c || ''}</span></div>`).join('')}
      </div>
      <div class="hist-etiket">${dagilim.map((_, i) => `<span>${i * 10}</span>`).join('')}</div>`;
  }

  function analizAc(kayitId, sinavId) {
    const k = S.kayitlar.find((x) => x.id === kayitId);
    const s = k?.ders.sinavlar.find((x) => x.id === sinavId);
    const n = k?.notlar.find((x) => x.sinav_id === sinavId);
    const ist = S.ist[sinavId];
    if (!n || n.girmedi || !ist) return;
    const fark = n.puan - ist.ortalama;
    const g = modalAc(`${k.ders.kod} · ${s.tur}`, 'fa-solid fa-chart-simple', `
      <p class="soluk" style="margin-top:0">${esc(k.ders.ad)} — ${ist.katilan} öğrenci sınava girdi.</p>
      <div class="stat-satir">
        <div class="stat"><small>Notun</small><b class="${n.puan < 50 ? 'dusuk' : ''}">${sayi(n.puan, n.puan % 1 ? 2 : 0)}</b></div>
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
    animasyonlar(g);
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

  /* ---------------- DUYURULAR (iki rolde ortak) ---------------- */
  function duyurularSayfa() {
    const kategoriler = ['Tümü', ...new Set(S.duyurular.map((d) => d.kategori))];
    if (!kategoriler.includes(S.duyuruFiltre)) S.duyuruFiltre = 'Tümü';
    const liste = S.duyurular.filter((d) => S.duyuruFiltre === 'Tümü' || d.kategori === S.duyuruFiltre);
    $('#icerik').innerHTML = `
      <section class="kart panel">
        <div class="panel-baslik">
          <h2><span class="ikon-kutu"><i class="fa-solid fa-bullhorn"></i></span> Duyurular</h2>
          <div class="duyuru-arac">
            <div class="filtreler">${kategoriler.map((k) => `<button data-filtre="${esc(k)}" class="${k === S.duyuruFiltre ? 'aktif' : ''}">${esc(k)}</button>`).join('')}</div>
            ${S.rol === 'hoca' ? '<button class="btn birincil kucuk" data-duyuru-yayinla><i class="fa-solid fa-plus"></i> Duyuru Yayınla</button>' : ''}
          </div>
        </div>
        <div class="duyuru-liste kademeli">${liste.map(duyuruSatir).join('') || '<p class="bos">Bu kategoride duyuru yok.</p>'}</div>
      </section>`;
    $$('[data-filtre]').forEach((b) => b.onclick = () => { S.duyuruFiltre = b.dataset.filtre; duyurularSayfa(); animasyonlar($('#icerik')); });
    const ilk = $('.duyuru');
    if (ilk) { ilk.classList.add('acik'); ilk.setAttribute('aria-expanded', 'true'); }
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
          <select class="donem-sec" id="donem-sec" aria-label="Dönem seç">${donemler().map((d) => `<option value="${esc(d)}" ${d === S.donem ? 'selected' : ''}>${esc(trUp(d))} DÖNEMİ</option>`).join('')}</select>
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
        <div class="analiz-izgara kademeli">${analizler.map(({ k, s, n }) => {
          const ist = S.ist[s.id];
          return `<div class="analiz-kart tikla" data-analiz-kart="${k.id}:${s.id}" tabindex="0" title="Ayrıntılar için tıkla">
            <h4>${esc(k.ders.kod)} · ${esc(s.tur)}</h4>
            <div class="soluk" style="font-size:13px">Notun <b class="${n.puan < 50 ? 'dusuk' : ''}" style="color:var(--yazi)">${fmtNot(n.puan)}</b> · Ort. ${fmtNot(ist.ortalama)} · Senden düşük: %${ist.benim_yuzdelik ?? 0}</div>
            <div style="margin-top:22px">${histogram(ist.dagilim, n.puan)}</div></div>`;
        }).join('') || '<p class="bos">Bu dönem için ilan edilmiş sınav yok.</p>'}</div>
      </section>`;
    $('#donem-sec').onchange = (e) => { S.donem = e.target.value; notDurumSayfa(); animasyonlar($('#icerik')); };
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
        <div id="hedef-satirlar" class="kademeli">${kayitlar.map((k) => {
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

  /* ---------------- DERS PROGRAMI (iki rolde ortak) ---------------- */
  function programCiz({ dersler: dersListesi, baslik = 'Ders Programı', simdiMetin = 'Şu an derstesin:', siradakiMetin = 'Sıradaki ders:' }) {
    const BAS = 8, BIT = 21, SAAT_H = 46;
    const dk = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
    // Bir ders haftada birden fazla oturumda olabilir (ders_saatleri); her oturum ayrı blok olarak çizilir.
    const dersler = dersListesi.flatMap((d, renk) => {
      const oturumlar = d.saatler?.length ? d.saatler : d.gun ? [d] : [];
      return oturumlar.map((s) => ({ kod: d.kod, ad: d.ad, gun: s.gun, baslangic: s.baslangic, bitis: s.bitis, derslik: s.derslik || d.ogretim_turu, renk }));
    });
    const simdi = new Date();
    const bugunIdx = simdi.getDay() - 1; // 0 = Pazartesi
    const simdiDk = simdi.getHours() * 60 + simdi.getMinutes();

    let siradaki = null;
    for (let i = 0; i < 7 && !siradaki; i++) {
      const g = (bugunIdx + i + 7) % 7;
      const aday = dersler.filter((d) => d.gun - 1 === g && (i > 0 || dk(d.baslangic) > simdiDk))
        .sort((a, b) => dk(a.baslangic) - dk(b.baslangic))[0];
      if (aday) siradaki = { d: aday, gunFark: i };
    }
    const devamEden = dersler.find((d) => d.gun - 1 === bugunIdx && dk(d.baslangic) <= simdiDk && dk(d.bitis) > simdiDk);
    // hafta sonu ya da bugünün dersleri bittiyse sıradaki dersin günü açılır
    const mobilGun = siradaki && (bugunIdx + siradaki.gunFark) % 7 < 5 ? (bugunIdx + siradaki.gunFark) % 7 : Math.min(Math.max(bugunIdx, 0), 4);

    $('#icerik').innerHTML = `
      <section class="kart panel">
        <div class="panel-baslik"><h2><span class="ikon-kutu"><i class="fa-regular fa-calendar-days"></i></span> ${esc(baslik)}</h2>
          <span class="soluk">${esc(trUp(AKTIF))} DÖNEMİ</span></div>
        ${devamEden ? `<div class="siradaki canli-nokta"><span class="ikon-kutu"><i class="fa-solid fa-person-chalkboard"></i></span><div><b>${esc(simdiMetin)}</b> ${esc(devamEden.kod)} ${esc(devamEden.ad)} · ${esc(devamEden.derslik)}</div></div>`
          : siradaki ? `<div class="siradaki"><span class="ikon-kutu"><i class="fa-solid fa-forward"></i></span><div><b>${esc(siradakiMetin)}</b> ${esc(siradaki.d.kod)} ${esc(siradaki.d.ad)} — ${siradaki.gunFark === 0 ? 'bugün' : siradaki.gunFark === 1 ? 'yarın' : GUNLER[siradaki.d.gun - 1]} ${siradaki.d.baslangic.slice(0, 5)} · ${esc(siradaki.d.derslik)}</div></div>` : ''}
        <div class="tablo-sar"><div class="program">
          <div class="gun-bas" style="border-left:0"></div>
          ${GUNLER.map((g, i) => `<div class="gun-bas ${i === bugunIdx ? 'bugun' : ''}">${g}</div>`).join('')}
          <div class="saatler">${Array.from({ length: BIT - BAS }, (_, i) => `<div>${pad(BAS + i)}:00</div>`).join('')}</div>
          ${GUNLER.map((_, gi) => `
            <div class="gun-kolon ${gi === bugunIdx ? 'bugun' : ''}" style="height:${(BIT - BAS) * SAAT_H}px">
              ${gi === bugunIdx && simdiDk > BAS * 60 && simdiDk < BIT * 60 ? `<div class="simdi-cizgi" style="top:${((simdiDk - BAS * 60) / 60) * SAAT_H}px"></div>` : ''}
              ${dersler.filter((d) => d.gun - 1 === gi).map((d, j) => {
                const top = ((dk(d.baslangic) - BAS * 60) / 60) * SAAT_H;
                const h = ((dk(d.bitis) - dk(d.baslangic)) / 60) * SAAT_H;
                const saat = `${d.baslangic.slice(0, 5)}–${d.bitis.slice(0, 5)}`;
                const baslikMetin = `${d.kod} ${d.ad} · ${saat} · ${d.derslik}`;
                const stil = `top:${top}px;height:${h}px;background:${RENKLER[d.renk % RENKLER.length]};--sira:${gi + j}`;
                // 1 saatten kısa oturumlar (ör. 45 dk) tek satırda gösterilir
                if (dk(d.bitis) - dk(d.baslangic) < 60) {
                  return `<div class="ders-blok kisa" title="${esc(baslikMetin)}" style="${stil}"><b>${esc(d.kod)}</b><span style="opacity:.9">${saat} · ${esc(d.derslik)}</span></div>`;
                }
                return `<div class="ders-blok" title="${esc(baslikMetin)}" style="${stil}">
                  <b>${esc(d.kod)}</b>${esc(d.ad)}<br><span style="opacity:.85">${saat} · ${esc(d.derslik)}</span></div>`;
              }).join('')}
            </div>`).join('')}
        </div></div>
        <div class="program-mobil">
          <div class="pg-gunler" role="tablist" aria-label="Gün seç">
            ${GUNLER.map((g, i) => {
              const say = dersler.filter((d) => d.gun - 1 === i).length;
              return `<button role="tab" data-pgun="${i}" aria-selected="${i === mobilGun}" class="${i === bugunIdx ? 'bugun' : ''}">
                <span>${['Pzt', 'Sal', 'Çar', 'Per', 'Cum'][i]}</span><small>${say ? say + ' ders' : '—'}</small></button>`;
            }).join('')}
          </div>
          <div class="pg-liste" id="pg-liste"></div>
        </div>
      </section>`;

    // Telefonda haftalık tablo yerine seçilen günün dersleri liste olarak gösterilir
    const listeCiz = (gi) => {
      const gunDersleri = dersler.filter((d) => d.gun - 1 === gi).sort((a, b) => dk(a.baslangic) - dk(b.baslangic));
      $('#pg-liste').innerHTML = gunDersleri.length ? gunDersleri.map((d, j) => {
        const simdiMi = gi === bugunIdx && dk(d.baslangic) <= simdiDk && dk(d.bitis) > simdiDk;
        const bitti = gi < bugunIdx || (gi === bugunIdx && dk(d.bitis) <= simdiDk);
        return `<div class="pg-ders ${simdiMi ? 'simdi' : ''} ${bitti ? 'bitti' : ''}" style="--renk:${RENKLER[d.renk % RENKLER.length]};--sira:${j}">
          <div class="pg-saat"><b>${d.baslangic.slice(0, 5)}</b><small>${d.bitis.slice(0, 5)}</small></div>
          <div class="pg-bilgi"><b>${esc(d.kod)}${simdiMi ? ' <span class="rozet yesil">Şu an</span>' : ''}</b><span>${esc(d.ad)}</span>
            <small><i class="fa-solid fa-location-dot"></i> ${esc(d.derslik)}</small></div>
        </div>`;
      }).join('') : `<p class="bos kucuk"><i class="fa-regular fa-face-smile"></i> ${GUNLER[gi]} günü dersin yok.</p>`;
      $$('[data-pgun]').forEach((b) => b.setAttribute('aria-selected', String(+b.dataset.pgun === gi)));
    };
    $$('[data-pgun]').forEach((b) => b.addEventListener('click', () => listeCiz(+b.dataset.pgun)));
    listeCiz(mobilGun);
  }
  const programSayfa = () => programCiz({ dersler: aktifKayitlar(AKTIF).map((k) => k.ders) });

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
        <table class="tablo kisi-tablo" style="margin-bottom:22px"><tbody>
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
        }).join('') || '<p class="bos">Henüz transkript kaydı yok.</p>'}
        <div class="ozet-izgara kademeli">
          <div class="ozet"><small>Genel Not Ortalaması (GNO)</small><b>${sir?.gno != null ? sayi(sir.gno, 2) : '—'}</b></div>
          <div class="ozet"><small>Kazanılan AKTS</small><b>${sayi(sir?.kazanilan_akts ?? 0)}</b></div>
          <div class="ozet"><small>Bölüm Sıralaması</small><b>${sir?.gno != null ? `${sir.bolum_sira} / ${sir.bolum_mevcut}` : '—'}</b></div>
        </div>
        <p class="soluk" style="font-size:12px;margin:0">Bu belge ödev/demo amaçlıdır ve resmî transkript yerine geçmez. Oluşturulma: ${fmtTarih(new Date())}</p>
      </section>`;
    $('#yazdir').onclick = () => window.print();
  }

  /* =========================================================
     DERS KAYDI ve DANIŞMAN ONAYI
     Zorunlu dersler kilitli gelir; seçmeliler eklenir. Seçimler taslak olarak
     otomatik kaydedilir, öğrenci hazır olunca danışman onayına gönderir.
     Tüm kurallar (AKTS, çakışma, kontenjan) veritabanında da denetlenir.
     ========================================================= */
  const KAYIT_DURUM = {
    'Taslak': { renk: 'mavi', ikon: 'fa-regular fa-pen-to-square', metin: 'Taslak' },
    'Onay Bekliyor': { renk: 'sari', ikon: 'fa-regular fa-hourglass-half', metin: 'Danışman onayında' },
    'Onaylandı': { renk: 'yesil', ikon: 'fa-solid fa-circle-check', metin: 'Onaylandı' },
    'Reddedildi': { renk: 'kirmizi', ikon: 'fa-solid fa-rotate-left', metin: 'Düzeltme istendi' },
  };
  const GUN_KISA = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum'];
  const dakika = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const oturumlar = (d) => (d.saatler?.length ? d.saatler : d.gun ? [d] : []).slice()
    .sort((a, b) => a.gun - b.gun || a.baslangic.localeCompare(b.baslangic));
  const oturumMetni = (d) => oturumlar(d).map((s) => `${GUN_KISA[s.gun - 1]} ${s.baslangic.slice(0, 5)}–${s.bitis.slice(0, 5)}`).join(', ');
  const derslikMetni = (d) => [...new Set(oturumlar(d).map((s) => s.derslik).filter(Boolean))].join(', ') || d.ogretim_turu;
  const donemAcik = (d) => !!d && Date.now() >= new Date(d.baslangic) && Date.now() <= new Date(d.bitis);
  const donemBaslamadi = (d) => !!d && Date.now() < new Date(d.baslangic);
  const gunKaldi = (t) => Math.max(0, Math.ceil((new Date(t) - Date.now()) / 864e5));
  // Kayıt dönemi henüz başlamadıysa (önceki dönemin kaydı bitti) gösterilen bilgi kartı
  function kayitBittiHtml(d, { hoca = false } = {}) {
    const kalan = gunKaldi(d.baslangic);
    return `
      <section class="kart panel kayit-bitti">
        <div class="kb-ikon"><i class="fa-solid fa-calendar-check"></i></div>
        <h2>Ders kaydı sona erdi</h2>
        <p>${esc(AKTIF)} dönemi ders kayıtları tamamlandı. ${hoca ? 'Danışanlarınızın' : ''} <b>${esc(d.donem)}</b> dönemi ders kayıtları Bahar döneminin başında alınacaktır.</p>
        <div class="kb-tarih">
          <div><small>Kayıt başlangıcı</small><b>${fmtTarih(d.baslangic)}</b></div>
          <div class="kb-ok"><i class="fa-solid fa-arrow-right"></i></div>
          <div><small>Son gün</small><b>${fmtTarih(d.bitis)}</b></div>
        </div>
        <span class="rozet mavi kb-kalan"><i class="fa-regular fa-hourglass-half"></i> Kayıtların başlamasına ${kalan} gün var</span>
        <p class="soluk kucuk">${hoca
          ? `Kayıtlar açıldığında danışanlarınızın gönderdiği kayıtlar bu ekranda onayınıza gelecek. Dönem yükü: ${d.min_akts}–${d.max_akts} AKTS.`
          : `Kayıtlar açıldığında zorunlu derslerin otomatik seçilecek; ${d.min_akts}–${d.max_akts} AKTS olacak şekilde seçmeli derslerini ekleyip danışman onayına göndereceksin.`}</p>
      </section>`;
  }
  // Seçilen dersler arasındaki saat çakışmaları (her ders çifti için ilk çakışan oturum)
  function cakismalar(dersler) {
    const out = [];
    for (let i = 0; i < dersler.length; i++) {
      for (let j = i + 1; j < dersler.length; j++) {
        const x = oturumlar(dersler[i]).find((a) => oturumlar(dersler[j]).some((b) =>
          a.gun === b.gun && dakika(a.baslangic) < dakika(b.bitis) && dakika(b.baslangic) < dakika(a.bitis)));
        if (x) out.push({ a: dersler[i], b: dersler[j], gun: x.gun });
      }
    }
    return out;
  }

  const K = { donem: null, dersler: [], talep: null, secim: new Set(), yuklendi: false, zamanlayici: null, kayitZaman: null, mesgul: false };
  const kayitDuzenlenebilir = () => donemAcik(K.donem) && (!K.talep || ['Taslak', 'Reddedildi'].includes(K.talep.durum));
  // Onay bekleyen / onaylı kayıt kendi kontenjanını zaten tutuyor
  const yerTutuyor = () => ['Onay Bekliyor', 'Onaylandı'].includes(K.talep?.durum);

  async function dersKaydiYukle() {
    const d = await sb.from('kayit_donemleri').select('*').order('baslangic', { ascending: false }).limit(1).maybeSingle();
    if (d.error) throw d.error;
    K.donem = d.data;
    K.dersler = []; K.talep = null; K.secim = new Set();
    if (K.donem) {
      const [m, dol, t] = await Promise.all([
        sb.from('mufredat').select('secmeli, ders:dersler(*, hoca:ogretim_uyeleri(unvan, ad, soyad), saatler:ders_saatleri(*))').eq('bolum_id', S.ogr.bolum_id),
        sb.rpc('ders_dolulugu', { p_donem: K.donem.donem }),
        sb.from('ders_kayit_talepleri').select('*, secimler:ders_kayit_secimleri(ders_id)').eq('donem', K.donem.donem).eq('ogrenci_id', S.ogr.id).maybeSingle(),
      ]);
      for (const r of [m, dol, t]) if (r.error) throw r.error;
      const dolu = Object.fromEntries(dol.data.map((x) => [x.ders_id, x.dolu]));
      K.dersler = m.data.filter((x) => x.ders?.donem === K.donem.donem)
        .map((x) => ({ ...x.ders, secmeli: x.secmeli, dolu: dolu[x.ders.id] || 0 }))
        .sort((a, b) => a.secmeli - b.secmeli || (a.bolum_id ? 0 : 1) - (b.bolum_id ? 0 : 1) || a.kod.localeCompare(b.kod, 'tr'));
      K.talep = t.data;
      (t.data?.secimler || []).forEach((s) => K.secim.add(s.ders_id));
      K.dersler.forEach((x) => { if (!x.secmeli) K.secim.add(x.id); }); // zorunlular her zaman seçili
    }
    K.yuklendi = true;
  }

  async function dersKaydiSayfa() {
    const ilk = !K.yuklendi;
    if (ilk) $('#icerik').innerHTML = '<section class="kart panel"><p class="bos"><i class="fa-solid fa-spinner fa-spin"></i> Ders kaydı bilgileri yükleniyor…</p></section>';
    else dersKaydiCiz();
    if (K.zamanlayici || K.mesgul) return; // kaydedilmemiş seçim varken sunucudan ezme
    try { await dersKaydiYukle(); } catch (e) {
      if (ilk && S.sekme === 'kayit') $('#icerik').innerHTML = `<section class="kart panel"><p class="bos">${esc(supabaseHata(e, 'Ders kaydı bilgileri alınamadı.'))}</p></section>`;
      return;
    }
    if (S.sekme !== 'kayit') return;
    if (ilk) { dersKaydiCiz(); animasyonlar($('#icerik')); } else dersKaydiGuncelle();
  }

  function dersKaydiCiz() {
    const d = K.donem;
    if (donemBaslamadi(d)) { $('#icerik').innerHTML = kayitBittiHtml(d) + gecmisKayitHtml(); return; }
    if (!d || !K.dersler.length) {
      $('#icerik').innerHTML = `<section class="kart panel"><div class="panel-baslik"><h2><span class="ikon-kutu"><i class="fa-solid fa-list-check"></i></span> Ders Kaydı</h2></div>
        <p class="bos"><i class="fa-regular fa-calendar-xmark fa-2x"></i><br>Şu an açık bir ders kayıt dönemi yok.</p></section>${gecmisKayitHtml()}`;
      return;
    }
    $('#icerik').innerHTML = `
      <section class="kart panel dkr">
        <div class="panel-baslik">
          <h2><span class="ikon-kutu"><i class="fa-solid fa-list-check"></i></span> Ders Kaydı</h2>
          <span id="dkr-rozet"></span>
        </div>
        <div class="dkr-bilgi">
          <span><i class="fa-regular fa-calendar"></i> <b>${esc(d.donem)}</b></span>
          <span><i class="fa-regular fa-clock"></i> Kayıt: ${fmtTarih(d.baslangic, { saat: false })} – ${fmtTarih(d.bitis, { saat: false })}</span>
          <span><i class="fa-solid fa-user-tie"></i> Danışman: <b>${esc(hocaAd(S.ogr.danisman))}</b></span>
          <span><i class="fa-solid fa-scale-balanced"></i> Dönem yükü: ${d.min_akts}–${d.max_akts} AKTS</span>
        </div>
        <div id="dkr-bant"></div>
        <div class="dkr-duzen">
          <div class="dkr-liste" id="dkr-liste"></div>
          <aside class="dkr-ozet" id="dkr-ozet" aria-live="polite"></aside>
        </div>
      </section>
      ${gecmisKayitHtml()}`;
    $('#dkr-liste').addEventListener('change', (e) => {
      const c = e.target.closest('[data-dkr-ders]');
      if (c) secimDegisti(+c.dataset.dkrDers, c.checked);
    });
    $('#dkr-ozet').addEventListener('click', (e) => {
      if (e.target.closest('[data-dkr-gonder]')) onayaGonder();
      else if (e.target.closest('#dkr-geri-cek')) onaydanGeriCek();
    });
    dersKaydiGuncelle();
  }

  // Liste, özet ve durum bandını (sayfayı baştan çizmeden) yeniler
  function dersKaydiGuncelle() {
    if (!$('#dkr-liste')) return;
    const d = K.donem, t = K.talep, duzen = kayitDuzenlenebilir();
    const secili = K.dersler.filter((x) => K.secim.has(x.id));
    const akts = secili.reduce((a, x) => a + x.akts, 0);
    const kredi = secili.reduce((a, x) => a + x.kredi, 0);
    const cak = cakismalar(secili);
    const cakisan = new Map();
    cak.forEach(({ a, b }) => { cakisan.set(a.id, [...(cakisan.get(a.id) || []), b.kod]); cakisan.set(b.id, [...(cakisan.get(b.id) || []), a.kod]); });
    const doluMu = (x) => x.kontenjan && x.dolu - (yerTutuyor() && K.secim.has(x.id) ? 1 : 0) >= x.kontenjan;

    // durum rozeti ve bant
    const ds = KAYIT_DURUM[t?.durum] || { renk: '', ikon: 'fa-regular fa-circle', metin: 'Henüz kaydedilmedi' };
    $('#dkr-rozet').innerHTML = `<span class="rozet ${ds.renk}"><i class="${ds.ikon}"></i> ${ds.metin}</span>`;
    const not = t?.danisman_notu ? `<blockquote class="ik-gerekce">${esc(t.danisman_notu)}<small>${esc(hocaAd(S.ogr.danisman))}${t.karar_tarihi ? ' · ' + fmtTarih(t.karar_tarihi) : ''}</small></blockquote>` : '';
    let bant;
    if (!donemAcik(d) && t?.durum !== 'Onaylandı') {
      bant = `<div class="dkr-bant sari"><i class="fa-regular fa-calendar-xmark"></i><div><b>Ders kayıt dönemi ${Date.now() < new Date(d.baslangic) ? 'henüz başlamadı' : 'sona erdi'}.</b> Kayıt tarihleri: ${fmtTarih(d.baslangic, { saat: false })} – ${fmtTarih(d.bitis, { saat: false })}.</div></div>`;
    } else if (t?.durum === 'Onay Bekliyor') {
      bant = `<div class="dkr-bant sari"><i class="fa-regular fa-hourglass-half"></i><div><b>Kaydın danışman onayında.</b> ${fmtTarih(t.gonderim_tarihi)} tarihinde gönderildi. Danışmanın karar verene kadar seçimlerini değiştiremezsin; gerekirse onaydan geri çekebilirsin.</div></div>`;
    } else if (t?.durum === 'Onaylandı') {
      bant = `<div class="dkr-bant yesil"><i class="fa-solid fa-circle-check"></i><div><b>Ders kaydın onaylandı.</b> ${fmtTarih(t.karar_tarihi)} tarihinde danışmanın tarafından onaylandı. Değişiklik için ekle-bırak haftasında danışmanınla görüşebilirsin.${not}</div></div>`;
    } else if (t?.danisman_notu) {
      bant = `<div class="dkr-bant kirmizi"><i class="fa-solid fa-rotate-left"></i><div><b>Danışmanın kaydını düzeltme için geri gönderdi.</b> Seçimlerini güncelleyip tekrar gönder.${not}</div></div>`;
    } else {
      bant = `<div class="dkr-bant mavi"><i class="fa-solid fa-circle-info"></i><div>Zorunlu derslerin seçili geldi. Seçmeli derslerini ekleyerek <b>${d.min_akts}–${d.max_akts} AKTS</b> aralığını tamamla, sonra danışman onayına gönder. Seçimlerin taslak olarak otomatik kaydedilir.</div></div>`;
    }
    $('#dkr-bant').innerHTML = bant;

    // ders listesi
    const satir = (x) => {
      const sec = K.secim.has(x.id);
      const dolu = doluMu(x);
      const kilitli = !x.secmeli || !duzen || (dolu && !sec);
      const kalan = x.kontenjan ? x.kontenjan - x.dolu : null;
      const etiket = [
        !x.secmeli ? '<span class="rozet mavi"><i class="fa-solid fa-lock"></i> Zorunlu</span>' : '',
        x.ogretim_turu === 'Uzaktan' ? '<span class="rozet yesil">Uzaktan</span>' : '',
        x.kontenjan ? (dolu ? `<span class="rozet kirmizi">Kontenjan dolu (${x.dolu}/${x.kontenjan})</span>`
          : `<span class="rozet ${kalan <= 2 ? 'sari' : ''}">Kontenjan ${x.dolu}/${x.kontenjan}${kalan <= 2 ? ` · son ${kalan}` : ''}</span>`) : '',
        cakisan.has(x.id) ? `<span class="rozet kirmizi"><i class="fa-solid fa-triangle-exclamation"></i> ${esc(cakisan.get(x.id).join(', '))} ile çakışıyor</span>` : '',
      ].join('');
      return `<label class="dkr-ders ${sec ? 'secili' : ''} ${kilitli ? 'kilitli' : ''} ${cakisan.has(x.id) ? 'cakisiyor' : ''}">
        <input type="checkbox" data-dkr-ders="${x.id}" ${sec ? 'checked' : ''} ${kilitli ? 'disabled' : ''} aria-label="${esc(x.kod)} ${esc(x.ad)}">
        <span class="dkr-ana">
          <b><span class="dkr-kod">${esc(x.kod)}</span> ${esc(x.ad)}</b>
          <small>${esc(hocaAd(x.hoca))}</small>
          <small><i class="fa-regular fa-clock"></i> ${esc(oturumMetni(x))} · ${esc(derslikMetni(x))}</small>
          ${etiket ? `<span class="dkr-etiket">${etiket}</span>` : ''}
        </span>
        <span class="dkr-akts"><b>${x.akts}</b><small>AKTS</small></span>
      </label>`;
    };
    const zorunlu = K.dersler.filter((x) => !x.secmeli), secmeli = K.dersler.filter((x) => x.secmeli);
    const secmeliSay = secmeli.filter((x) => K.secim.has(x.id)).length;
    const odak = document.activeElement?.dataset?.dkrDers; // klavyeyle seçim yapan kullanıcının odağı korunur
    $('#dkr-liste').innerHTML = `
      <h3 class="dkr-grup">Zorunlu Dersler <small>${zorunlu.length} ders · ${zorunlu.reduce((a, x) => a + x.akts, 0)} AKTS</small></h3>
      ${zorunlu.map(satir).join('')}
      <h3 class="dkr-grup">Seçmeli Dersler <small>${secmeliSay} / ${secmeli.length} seçildi</small></h3>
      ${secmeli.map(satir).join('') || '<p class="bos kucuk">Bu dönem seçmeli ders açılmadı.</p>'}`;
    if (odak) $(`[data-dkr-ders="${odak}"]`)?.focus({ preventScroll: true });

    // özet: AKTS, uyarılar, haftalık görünüm, düğmeler
    const uyarilar = [];
    if (duzen) {
      if (akts < d.min_akts) uyarilar.push(['uyari', 'fa-solid fa-circle-exclamation', `En az ${d.min_akts} AKTS gerekli: <b>${d.min_akts - akts} AKTS</b> daha seç.`]);
      if (akts > d.max_akts) uyarilar.push(['hata', 'fa-solid fa-circle-xmark', `Üst sınır ${d.max_akts} AKTS: <b>${akts - d.max_akts} AKTS</b> fazla.`]);
      cak.forEach(({ a, b, gun }) => uyarilar.push(['hata', 'fa-solid fa-triangle-exclamation', `<b>${esc(a.kod)}</b> ile <b>${esc(b.kod)}</b> ${GUNLER[gun - 1]} günü çakışıyor.`]));
      secili.filter(doluMu).forEach((x) => uyarilar.push(['hata', 'fa-solid fa-users-slash', `<b>${esc(x.kod)}</b> dersinin kontenjanı doldu; başka bir seçmeli seç.`]));
      if (!uyarilar.length) uyarilar.push(['tamam', 'fa-solid fa-circle-check', 'Seçimin danışman onayına gönderilmeye hazır.']);
    }
    const hazir = duzen && uyarilar.every((u) => u[0] === 'tamam');
    const olcek = d.max_akts + 5;
    const durumRenk = akts > d.max_akts ? 'kirmizi' : akts >= d.min_akts ? 'yesil' : 'sari';
    const hafta = GUN_KISA.map((g, gi) => {
      const blok = secili.flatMap((x) => oturumlar(x).filter((s) => s.gun === gi + 1).map((s) => ({ x, s })))
        .sort((p, q) => p.s.baslangic.localeCompare(q.s.baslangic));
      return `<div class="dkr-gun"><b>${g}</b>${blok.map(({ x, s }) => `<span class="${cakisan.has(x.id) ? 'cak' : ''} ${x.secmeli ? 'sec' : ''}" title="${esc(`${x.kod} ${x.ad} · ${s.baslangic.slice(0, 5)}–${s.bitis.slice(0, 5)}`)}">${esc(x.kod)}<small>${s.baslangic.slice(0, 5)}</small></span>`).join('') || '<em>—</em>'}</div>`;
    }).join('');
    let butonlar = '';
    if (duzen) butonlar = `<button class="btn birincil genis" id="dkr-gonder" data-dkr-gonder ${hazir && !K.mesgul ? '' : 'disabled'}><i class="fa-solid fa-paper-plane"></i> Danışman Onayına Gönder</button>`;
    else if (t?.durum === 'Onay Bekliyor' && donemAcik(d)) butonlar = `<button class="btn cerceve genis" id="dkr-geri-cek" ${K.mesgul ? 'disabled' : ''}><i class="fa-solid fa-rotate-left"></i> Onaydan Geri Çek</button>`;
    if (t && t.durum !== 'Taslak') butonlar += `<button class="btn cerceve genis" data-sekme="sohbet"><i class="fa-regular fa-comments"></i> Danışmana Yaz</button>`;
    const bilgi = K.zamanlayici || K.mesgul ? '<i class="fa-solid fa-spinner fa-spin"></i> Kaydediliyor…'
      : duzen && K.kayitZaman ? `<i class="fa-solid fa-check"></i> Taslak kaydedildi · ${pad(K.kayitZaman.getHours())}:${pad(K.kayitZaman.getMinutes())}`
      : duzen && t ? `Taslak · son değişiklik ${fmtTarih(t.guncellendi)}`
      : duzen ? 'Seçimlerin otomatik olarak taslak kaydedilir.' : '';
    $('#dkr-ozet').innerHTML = `
      <div class="dkr-akts-ust"><span>Dönem yükü</span><b>${akts} <small>/ ${d.max_akts} AKTS</small></b></div>
      <div class="dkr-cubuk ${durumRenk}" role="meter" aria-valuemin="0" aria-valuemax="${olcek}" aria-valuenow="${akts}" aria-label="Seçilen AKTS">
        <span style="width:${Math.min(100, (akts / olcek) * 100)}%"></span>
        <i style="left:${(d.min_akts / olcek) * 100}%" title="En az ${d.min_akts} AKTS"></i><i style="left:${(d.max_akts / olcek) * 100}%" title="En fazla ${d.max_akts} AKTS"></i>
      </div>
      <small class="soluk">${secili.length} ders · ${kredi} kredi</small>
      ${uyarilar.length ? `<ul class="dkr-uyarilar">${uyarilar.map(([tur, ikon, m]) => `<li class="${tur}"><i class="${ikon}"></i><span>${m}</span></li>`).join('')}</ul>` : ''}
      <div class="dkr-hafta-bas">Haftalık görünüm</div>
      <div class="dkr-hafta">${hafta}</div>
      ${butonlar ? `<div class="dkr-butonlar">${butonlar}</div>` : ''}
      ${bilgi ? `<small class="dkr-kayit-bilgi soluk">${bilgi}</small>` : ''}
      ${duzen ? `<div class="dkr-alt-bar">
        <div class="dkr-alt-akts ${durumRenk}"><b>${akts}</b><small>/ ${d.max_akts} AKTS</small></div>
        <span class="dkr-alt-metin">${hazir ? 'Göndermeye hazır' : esc(uyarilar[0][2].replace(/<[^>]+>/g, ''))}</span>
        <button class="btn birincil kucuk" data-dkr-gonder ${hazir && !K.mesgul ? '' : 'disabled'}><i class="fa-solid fa-paper-plane"></i> Gönder</button>
      </div>` : ''}`;
    $('.dkr')?.classList.toggle('alt-barli', duzen);
  }

  function secimDegisti(id, secili) {
    if (!kayitDuzenlenebilir()) return;
    if (secili) K.secim.add(id); else K.secim.delete(id);
    clearTimeout(K.zamanlayici);
    K.zamanlayici = setTimeout(() => taslakKaydet(), 700);
    dersKaydiGuncelle();
  }

  async function kayitRpc(gonder) {
    clearTimeout(K.zamanlayici); K.zamanlayici = null;
    K.mesgul = true;
    const { data, error } = await sb.rpc('ders_kaydi_kaydet', { p_dersler: [...K.secim], p_gonder: gonder });
    K.mesgul = false;
    if (error) { toast(supabaseHata(error, 'Ders kaydı kaydedilemedi.'), 'hata'); dersKaydiGuncelle(); return false; }
    K.talep = { ...data, secimler: [...K.secim].map((ders_id) => ({ ders_id })) };
    K.kayitZaman = new Date();
    return true;
  }
  async function taslakKaydet() {
    await kayitRpc(false);
    if (!K.zamanlayici) dersKaydiGuncelle(); // bu arada yeni seçim yapıldıysa o kayıt bekleniyor
  }

  async function onayaGonder() {
    const secili = K.dersler.filter((x) => K.secim.has(x.id));
    const ok = await onayla({
      baslik: 'Danışman onayına gönder', ikon: 'fa-solid fa-paper-plane', evet: 'Gönder',
      mesaj: `<p style="margin-top:0"><b>${secili.length} ders · ${secili.reduce((a, x) => a + x.akts, 0)} AKTS</b> danışmanın <b>${esc(hocaAd(S.ogr.danisman))}</b> onayına gönderilecek.</p>
        <p class="soluk" style="margin-bottom:0">Danışmanın karar verene kadar seçimlerini değiştiremezsin; gerekirse onaydan geri çekebilirsin.</p>`,
    });
    if (!ok) return;
    if (!(await kayitRpc(true))) return;
    toast('Ders kaydın danışman onayına gönderildi.');
    await kayitYenile();
  }

  async function onaydanGeriCek() {
    const ok = await onayla({
      baslik: 'Onaydan geri çek', ikon: 'fa-solid fa-rotate-left', evet: 'Geri çek', tehlike: true,
      mesaj: '<p style="margin:0">Kaydın taslağa döner ve seçmeli derslerdeki kontenjan yerin bırakılır. Değişiklik yaptıktan sonra yeniden onaya göndermen gerekir.</p>',
    });
    if (!ok) return;
    K.mesgul = true; dersKaydiGuncelle();
    const { error } = await sb.rpc('ders_kaydi_geri_cek');
    K.mesgul = false;
    if (error) { toast(supabaseHata(error), 'hata'); dersKaydiGuncelle(); return; }
    K.kayitZaman = null;
    toast('Kaydın onaydan geri çekildi; artık düzenleyebilirsin.');
    await kayitYenile();
  }

  async function kayitYenile() {
    try { await dersKaydiYukle(); } catch (e) { console.error(e); }
    if (S.sekme === 'kayit') dersKaydiGuncelle();
  }

  // Danışman karar verince (Realtime) öğrenci ekranı yenilenir
  function kayitTalebiDegisti(p) {
    const eski = K.talep?.durum, yeni = p.new?.durum;
    if (!yeni || yeni === eski) return;
    if (yeni === 'Onaylandı') toast('Ders kaydın danışmanın tarafından onaylandı.');
    else if (yeni === 'Reddedildi') toast('Danışmanın ders kaydını düzeltme için geri gönderdi.', 'hata');
    else if (yeni === 'Onay Bekliyor' && eski === 'Onaylandı') toast('Danışmanın ders kaydının onayını kaldırdı.');
    else return; // öğrencinin kendi işlemi
    if (S.sekme === 'kayit') kayitYenile(); else K.yuklendi = false;
  }

  // Bir önceki (yürüyen) dönemin onaylı kaydı
  function gecmisKayitHtml() {
    const kayitlar = aktifKayitlar(AKTIF);
    if (!kayitlar.length) return '';
    const top = kayitlar.reduce((a, k) => a + k.ders.akts, 0);
    return `
      <section class="kart panel">
        <div class="panel-baslik"><h3><span class="ikon-kutu"><i class="fa-regular fa-square-check"></i></span> ${esc(AKTIF)} · Onaylı Kayıt</h3>
          <span class="rozet yesil"><i class="fa-solid fa-check"></i> Danışman onayı tamamlandı · 26.09.2026</span></div>
        <div class="tablo-sar"><table class="tablo">
          <thead><tr><th>Kod</th><th>Ders</th><th>Öğretim Elemanı</th><th>Tür</th><th>AKTS</th></tr></thead>
          <tbody>${kayitlar.map((k) => `<tr><td><b>${esc(k.ders.kod)}</b></td><td>${esc(k.ders.ad)}</td><td>${esc(hocaAd(k.ders.hoca))}</td>
            <td>${esc(k.ders.ogretim_turu)}</td><td>${k.ders.akts}</td></tr>`).join('')}</tbody>
          <tfoot><tr><td colspan="4">Toplam</td><td>${top}</td></tr></tfoot>
        </table></div>
      </section>`;
  }

  /* ---------------- SOHBET (Realtime) ---------------- */
  // Mesaj balonları (öğrenci ve öğretim üyesi ekranında ortak)
  function mesajlarHtml(liste) {
    let sonGun = '';
    return liste.map((m) => {
      const g = fmtTarih(m.tarih, { saat: false });
      const ayrac = g !== sonGun ? `<div class="gun-ayrac">${g === fmtTarih(new Date(), { saat: false }) ? 'Bugün' : g}</div>` : '';
      sonGun = g;
      const t = new Date(m.tarih);
      return `${ayrac}<div class="mesaj ${m.gonderen}">
        ${m.otomatik ? '<span class="oto"><i class="fa-solid fa-robot"></i> Otomatik yanıt</span>' : ''}
        ${esc(m.icerik)}<time>${pad(t.getHours())}:${pad(t.getMinutes())}</time></div>`;
    }).join('');
  }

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
            <input id="mesaj-girdi" maxlength="1000" placeholder="Danışmanına bir mesaj yaz…" autocomplete="off" aria-label="Mesaj">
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
    $('#mesaj-girdi')?.focus({ preventScroll: true });
  }

  function mesajlariCiz(yaziyor = false) {
    const kap = $('#mesajlar');
    if (!kap) return;
    kap.innerHTML = mesajlarHtml(S.mesajlar) + (yaziyor ? '<div class="yaziyor"><span></span><span></span><span></span></div>' : '');
    kap.scrollTop = kap.scrollHeight;
  }

  async function mesajGonder(metin) {
    metin = (metin || '').trim();
    if (!metin) return;
    const girdi = $('#mesaj-girdi');
    girdi.value = '';
    const { data, error } = await sb.from('mesajlar')
      .insert({ ogrenci_id: S.ogr.id, gonderen: 'ogrenci', icerik: metin }).select().single();
    if (error) { girdi.value = metin; return toast(supabaseHata(error, 'Mesaj gönderilemedi.'), 'hata'); }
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

  function ogrenciKanaliniAc() {
    if (S.kanal) sb.removeChannel(S.kanal);
    S.kanal = sb.channel('ogrenci-' + S.ogr.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mesajlar', filter: `ogrenci_id=eq.${S.ogr.id}` }, (p) => {
        const m = p.new;
        if (m.gonderen !== 'danisman') { mesajEkle(m); return; }
        if (S.sekme === 'sohbet') {
          setTimeout(() => { if (mesajEkle(m)) mesajlariCiz(); }, m.otomatik ? 1100 : 0); // otomatik yanıtta "yazıyor…" efekti
        } else {
          mesajEkle(m);
          $('#sohbet-rozet').hidden = false;
          toast(m.otomatik ? 'Danışmanından yeni bir mesaj var.' : `${hocaAd(S.ogr.danisman)} sana yazdı.`);
        }
      })
      // Öğretim üyesi not girince / değiştirince öğrenci ekranı kendiliğinden yenilenir
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notlar' }, notlarDegisti)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'notlar' }, notlarDegisti)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'bakiyeler', filter: `ogrenci_id=eq.${S.ogr.id}` }, bakiyeDegisti)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'ders_kayit_talepleri', filter: `ogrenci_id=eq.${S.ogr.id}` }, kayitTalebiDegisti)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'duyurular' }, duyuruDegisti)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'not_itirazlari', filter: `ogrenci_id=eq.${S.ogr.id}` }, (p) => {
        if (['Kabul', 'Ret'].includes(p.new.durum)) toast(`Not itirazın sonuçlandı: ${p.new.durum === 'Kabul' ? 'kabul edildi' : 'reddedildi'}.`);
        notlarDegisti();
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
          <label class="alan"><span>Cep Telefonu</span><div class="girdi"><i class="fa-solid fa-mobile-screen"></i><input name="tel" type="tel" inputmode="tel" value="${esc(o.telefon || '')}" placeholder="05XX XXX XX XX" required></div></label>
          <label class="alan"><span>İkamet Şehri</span><div class="girdi"><i class="fa-solid fa-city"></i><input name="sehir" value="${esc(o.sehir || '')}" maxlength="40"></div></label>
          <button class="btn birincil genis">Kaydet</button>
        </form>`);
      $('#f-iletisim', g).onsubmit = async (e) => {
        e.preventDefault();
        const f = e.target;
        const btn = $('button', f); btn.disabled = true;
        const { error } = await sb.rpc('iletisim_guncelle', { p_telefon: f.tel.value.trim(), p_sehir: f.sehir.value });
        btn.disabled = false;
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
        const sorun = parolaHatasi(p1.value, p2.value);
        if (sorun) return hata(sorun);
        const btn = $('button', e.target); btn.disabled = true;
        const { error } = await sb.auth.updateUser({ password: p1.value });
        btn.disabled = false;
        if (error) return hata(supabaseHata(error));
        modalKapat(); toast('Parolan başarıyla değiştirildi.');
      };
    },

    async itiraz(seciliNotId) {
      const secenekler = aktifKayitlar(AKTIF).flatMap((k) => k.ders.sinavlar.map((s) => ({ k, s, n: k.notlar.find((x) => x.sinav_id === s.id) })))
        .filter((x) => x.n);
      const g = modalAc('Not İtiraz', 'fa-regular fa-file-lines', `
        ${secenekler.length ? `<form id="f-itiraz">
          <label class="alan"><span>İtiraz edilecek sınav</span>
            <select class="girdi" name="not" required>${secenekler.map(({ k, s, n }) =>
              `<option value="${n.id}" ${n.id === seciliNotId ? 'selected' : ''}>${esc(k.ders.kod)} · ${esc(s.tur)} — ${n.girmedi ? 'GM' : fmtNot(n.puan)}</option>`).join('')}</select></label>
          <label class="alan"><span>Gerekçe</span><textarea class="girdi" name="gerekce" minlength="10" maxlength="1000" placeholder="Örn: 3. sorunun puanlamasının yeniden değerlendirilmesini talep ediyorum…" required></textarea></label>
          <button class="btn birincil genis">İtirazı Gönder</button>
        </form>` : '<p class="bos" style="padding:10px">Bu dönem itiraz edilebilecek ilan edilmiş notun yok.</p>'}
        <h4 style="margin:24px 0 8px">İtirazlarım</h4><div id="itirazlarim"><div class="skeleton" style="height:40px"></div></div>`);
      const listele = async () => {
        const { data } = await sb.from('not_itirazlari').select('*, not:notlar(puan, sinav:sinavlar(tur, ders:dersler(kod)))').order('tarih', { ascending: false });
        const el = $('#itirazlarim');
        if (!el) return;
        el.innerHTML = data?.length ? data.map((i) => `
          <div class="hareket"><span><b>${esc(i.not?.sinav?.ders?.kod)}</b> · ${esc(i.not?.sinav?.tur)}<br><small class="soluk">${fmtTarih(i.tarih)}</small>
            ${i.yanit ? `<br><small class="itiraz-yanit"><i class="fa-solid fa-reply"></i> ${esc(i.yanit)}</small>` : ''}</span>
            <span class="rozet ${i.durum === 'Kabul' ? 'yesil' : i.durum === 'Ret' ? 'kirmizi' : 'sari'}">${esc(i.durum)}</span></div>`).join('')
          : '<p class="soluk" style="margin:0">Henüz itirazın yok.</p>';
      };
      listele();
      const form = $('#f-itiraz', g);
      if (!form) return;
      form.onsubmit = async (e) => {
        e.preventDefault();
        const f = e.target;
        if (f.gerekce.value.trim().length < 10) return toast('Gerekçe en az 10 karakter olmalı.', 'hata');
        const btn = $('button', f); btn.disabled = true;
        const { error } = await sb.from('not_itirazlari').insert({ ogrenci_id: S.ogr.id, not_id: +f.not.value, gerekce: f.gerekce.value.trim() });
        btn.disabled = false;
        if (error) return toast(error.code === '23505' ? 'Bu sınav notu için zaten itiraz ettin.' : supabaseHata(error), 'hata');
        f.gerekce.value = '';
        toast('İtirazın alındı. Durumunu buradan takip edebilirsin.');
        listele();
      };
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
        if (!g.isConnected) return;
        g.innerHTML = `
          <div class="panel-baslik"><button class="btn kucuk cerceve" id="m-geri" aria-label="Önceki hafta"><i class="fa-solid fa-chevron-left"></i></button>
            <b>${fmtTarih(pzt, { saat: false })} – ${fmtTarih(cuma, { saat: false })}</b>
            <button class="btn kucuk cerceve" id="m-ileri" aria-label="Sonraki hafta"><i class="fa-solid fa-chevron-right"></i></button></div>
          <div class="menu-hafta kademeli">${Array.from({ length: 5 }, (_, i) => {
            const t = new Date(pzt); t.setDate(pzt.getDate() + i);
            const m = data.find((x) => x.tarih === isoGun(t));
            return `<div class="menu-gun ${isoGun(t) === isoGun(bugun) ? 'bugun' : ''}">
              <h5>${GUNLER[i]} <span class="soluk">${pad(t.getDate())}.${pad(t.getMonth() + 1)}</span></h5>
              ${m ? `${(m.yemekler || []).map((y, j) => `<span class="mg-yemek"><i class="fa-solid ${yemekIkon(y.ad, j)}"></i>${esc(y.ad)}<small>${y.kcal}</small></span>`).join('')}
                <span class="kal"><i class="fa-solid fa-fire"></i> ${m.kalori} kcal · ${fmtPara(m.ucret)}</span>`
                : '<span class="soluk">Menü yok</span>'}</div>`;
          }).join('')}</div>
          <div class="menu-not">
            <span><i class="fa-regular fa-clock"></i> I. öğretim (öğle) <b>11:30–14:00</b> · II. öğretim (akşam) <b>16:00–17:30</b></span>
            <span><i class="fa-solid fa-ticket"></i> Öğrenci öğün ücreti <b>${fmtPara(data[0]?.ucret ?? 55)}</b> · kampüs kartından düşülür</span>
            <span class="soluk"><i class="fa-solid fa-triangle-exclamation"></i> Yemekler alerjiye neden olan (gluten, laktoz vb.) maddeleri içerebilir. Kalori değerleri yaklaşıktır.</span>
          </div>`;
        animasyonlar(g);
        $('#m-geri').onclick = () => { S.menuHaftaKaydir--; ciz(); };
        $('#m-ileri').onclick = () => { S.menuHaftaKaydir++; ciz(); };
      };
      S.menuHaftaKaydir = 0;
      ciz();
    },

    async kart() {
      const g = modalAc('Kart Para Yükleme', 'fa-regular fa-credit-card', '<div class="skeleton" style="height:220px"></div>');
      let secili = 100, b;
      try { b = await bakiyeGetir(); } catch (err) { return toast(supabaseHata(err), 'hata'); }
      if (!g.isConnected) return;
      S.bakiye = b;
      g.innerHTML = `
        ${kampusKartHtml('Güncel bakiye')}
        <div class="tutar-sec">${[50, 100, 200, 500].map((t) => `<button type="button" data-tutar="${t}" class="${t === secili ? 'secili' : ''}">${t} ₺</button>`).join('')}</div>
        <button class="btn birincil genis" id="yukle"><i class="fa-solid fa-plus"></i> <span>${secili} ₺ Yükle</span></button>
        <p class="soluk" style="font-size:12px;text-align:center">Demo: gerçek ödeme alınmaz, yalnızca veritabanında bakiye artar.</p>
        <h4 style="margin:16px 0 0">Son hareketler</h4>
        <div class="hareketler" id="kart-hareketler"><div class="skeleton" style="height:120px"></div></div>`;
      bakiyeSay($('[data-bakiye]', g), b);
      kartHareketleriCiz();
      $$('[data-tutar]', g).forEach((bt) => bt.onclick = () => {
        secili = +bt.dataset.tutar;
        $$('[data-tutar]', g).forEach((x) => x.classList.toggle('secili', x === bt));
        $('#yukle span', g).textContent = `${secili} ₺ Yükle`;
      });
      $('#yukle', g).onclick = async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true; btn.classList.add('yukleniyor-btn');
        const { data, error } = await sb.rpc('bakiye_yukselt', { p_tutar: secili });
        btn.disabled = false; btn.classList.remove('yukleniyor-btn');
        if (error) return toast(supabaseHata(error), 'hata');
        bakiyeDegisti({ new: { bakiye: data } }); // Realtime gelmeden ekranı hemen güncelle
      };
    },

    kutuphane() {
      const s = new Date().getHours();
      const doluluk = Math.round(Math.min(95, Math.max(8, 20 + 60 * Math.sin(((s - 8) / 14) * Math.PI))));
      modalAc('Kütüphane', 'fa-solid fa-book', `
        <div class="ozet"><small>Merkez Kütüphane anlık doluluk (tahmini)</small><b>%${sayi(doluluk)}</b>
          <div class="doluluk"><span style="width:${doluluk}%"></span></div>
          <small>${doluluk > 75 ? 'Oldukça kalabalık — Denizcilik Fakültesi okuma salonunu deneyebilirsin.' : 'Rahatça yer bulabilirsin.'}</small></div>
        <ul class="bilgi-liste" style="margin-top:14px">
          <li><i class="fa-regular fa-clock"></i><div><b>Çalışma saatleri</b><br><span class="soluk">Hafta içi 08:00–23:00 · Hafta sonu 10:00–20:00 · Final döneminde 7/24</span></div></li>
          <li><i class="fa-solid fa-book-open-reader"></i><div><b>Ödünç alma</b><br><span class="soluk">${S.rol === 'hoca' ? 'Akademik personel 30 gün süreyle 10 kitap ödünç alabilir.' : 'Lisans öğrencileri 15 gün süreyle 5 kitap ödünç alabilir.'}</span></div></li>
          <li><i class="fa-solid fa-database"></i><div><b>E-kaynaklar</b><br><span class="soluk">Kampüs dışından erişim için kurumsal e-postan ile giriş yapabilirsin.</span></div></li>
        </ul>`);
      animasyonlar($('.modal'));
    },

    wifi() {
      const eposta = S.rol === 'hoca' ? HOCA.eposta() : S.ogr?.eposta;
      modalAc('Wi-Fi Bağlantı', 'fa-solid fa-wifi', `
        <ul class="bilgi-liste">
          <li><i class="fa-solid fa-tower-broadcast"></i><div><b>Ağ adı (SSID): eduroam</b><br><span class="soluk">Tüm kampüs binalarında ve yurtlarda geçerlidir.</span></div></li>
          <li><i class="fa-solid fa-user"></i><div><b>Kullanıcı adı</b><br><span class="soluk">${esc(eposta)}</span></div></li>
          <li><i class="fa-solid fa-key"></i><div><b>Parola</b><br><span class="soluk">Bilgi sistemi parolan</span></div></li>
          <li><i class="fa-solid fa-shield"></i><div><b>Güvenlik</b><br><span class="soluk">EAP yöntemi: PEAP · Aşama 2: MSCHAPv2 · Sertifika: Sistem sertifikalarını kullan</span></div></li>
        </ul>`);
    },

    kisayollar() {
      modalAc('Klavye Kısayolları', 'fa-regular fa-keyboard', `
        <ul class="bilgi-liste">${S.rol === 'hoca' ? HOCA.kisayollar : `
          <li><kbd>1</kbd>–<kbd>8</kbd><div>Sekmeler arasında geçiş</div></li>
          <li><kbd>M</kbd><div>Yemek menüsü</div></li>
          <li><kbd>?</kbd><div>Bu pencere</div></li>
          <li><kbd>Esc</kbd><div>Pencereyi kapat</div></li>`}
        </ul>`);
    },
  };

  /* =========================================================
     ROLLER
     ========================================================= */
  const OGRENCI = {
    SEKMELER: ['ana', 'sohbet', 'duyurular', 'notdurum', 'hedef', 'program', 'transkript', 'kayit'],
    sistemAdi: 'Öğrenci Bilgi Sistemi', sohbetSekmesi: 'sohbet',
    sayfalar: { ana: anaSayfa, sohbet: sohbetSayfa, duyurular: duyurularSayfa, notdurum: notDurumSayfa, hedef: hedefSayfa, program: programSayfa, transkript: transkriptSayfa, kayit: dersKaydiSayfa },
    yukle: verileriYukle, hero: heroCiz, kanalAc: ogrenciKanaliniAc,
  };

  // Öğretim üyesi modülüne ortak yardımcılar verilir (js/hoca.js)
  const HOCA = window.HocaModulu({
    sb, C, AKTIF, HARFLER, GUNLER, RENKLER, $, $$, esc, pad, trUp, harfNotu, harfRozet, fmtNot, fmtTarih, isoGun, hocaAd,
    toast, modalAc, modalKapat, onayla, supabaseHata, histogram, duyuruKarti, duyurularSayfa, programCiz, mesajlarHtml,
    animasyonlar, csvIndir, cip, sayi, sekme: () => S.sekme, sekmeAc,
    KAYIT_DURUM, GUN_KISA, oturumlar, oturumMetni, derslikMetni, cakismalar, donemAcik, donemBaslamadi, kayitBittiHtml, duyuruDegisti,
  });
  const rol = () => (S.rol === 'hoca' ? HOCA : OGRENCI);

  /* =========================================================
     OLAY BAĞLAMA
     ========================================================= */
  document.addEventListener('click', (e) => {
    if ($('#uygulama').hidden) return;
    const sekme = e.target.closest('[data-sekme]');
    if (sekme) {
      modalKapat();
      sekmeAc(sekme.dataset.sekme).then((ok) => { if (ok) icerigeKaydir(); });
      return;
    }
    const islem = e.target.closest('[data-islem]');
    if (islem) { yanMenu(false); (S.rol === 'hoca' && HOCA.islemler[islem.dataset.islem] || ISLEMLER[islem.dataset.islem])?.(); return; }
    if (S.rol === 'hoca' && HOCA.tikla(e)) return;
    const analiz = e.target.closest('tr.tikla[data-analiz], [data-analiz-kart]');
    if (analiz) { const [k, s] = (analiz.dataset.analiz || analiz.dataset.analizKart).split(':').map(Number); analizAc(k, s); return; }
    const devam = e.target.closest('[data-devam]');
    if (devam) { devamsizlikRaporu(+devam.dataset.devam); return; }
    const itiraz = e.target.closest('[data-itiraz-not]');
    if (itiraz) { ISLEMLER.itiraz(+itiraz.dataset.itirazNot); return; }
    const yayinla = e.target.closest('[data-duyuru-yayinla]');
    if (yayinla && S.rol === 'hoca') { duyuruYayinla(); return; }
    const sil = e.target.closest('[data-duyuru-sil]');
    if (sil) { duyuruSil(+sil.dataset.duyuruSil); return; }
    const duyuru = e.target.closest('[data-duyuru]');
    if (duyuru) { duyuru.classList.toggle('acik'); duyuru.setAttribute('aria-expanded', String(duyuru.classList.contains('acik'))); }
  });

  // Klavye ile erişim: Enter/Boşluk ile duyuru aç-kapa, analiz satırı aç
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[data-duyuru], tr.tikla[data-analiz], [data-analiz-kart]')) {
      e.preventDefault();
      e.target.click();
    }
  });

  // İçeriğin başına kaydırır (telefonda üst çubuk + yapışkan sekme şeridinin altına)
  function icerigeKaydir() {
    const nav = $('#sekmeler');
    const ust = $('.ust').offsetHeight;
    const yapiskan = getComputedStyle(nav).position === 'sticky';
    const hedef = yapiskan
      ? $('#icerik').getBoundingClientRect().top + scrollY - ust - nav.offsetHeight - 14
      : nav.getBoundingClientRect().top + scrollY - ust - 14;
    if (Math.abs(scrollY - hedef) < 4) return;
    window.scrollTo({ top: Math.max(0, hedef), behavior: AZ_HAREKET.matches ? 'auto' : 'smooth' });
  }

  // Telefonda yan menü soldan açılan çekmecedir
  function yanMenu(ac) {
    if (document.body.classList.contains('yan-acik') === ac) return;
    document.body.classList.toggle('yan-acik', ac);
    $('#menu-btn').setAttribute('aria-expanded', String(ac));
    if (ac) $('#yan-kapat').focus({ preventScroll: true });
  }
  $('#menu-btn').addEventListener('click', () => yanMenu(true));
  $('#yan-kapat').addEventListener('click', () => yanMenu(false));
  $('#yan-perde').addEventListener('click', () => yanMenu(false));
  matchMedia('(min-width: 721px)').addEventListener('change', (e) => { if (e.matches) yanMenu(false); });
  // çekmeceyi sola kaydırarak kapat
  (() => {
    let x0 = null, y0 = 0;
    const yan = $('#yan-menu');
    yan.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    yan.addEventListener('touchend', (e) => {
      if (x0 == null) return;
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      if (dx < -60 && Math.abs(dy) < 50) yanMenu(false);
      x0 = null;
    }, { passive: true });
  })();

  $('#daha-btn').addEventListener('click', () => {
    const d = $('#daha-fazla');
    d.hidden = !d.hidden;
    $('#daha-btn').classList.toggle('acik', !d.hidden);
    $('#daha-btn').setAttribute('aria-expanded', String(!d.hidden));
    $('#daha-btn span').textContent = d.hidden ? 'Daha Fazla' : 'Daha Az';
  });
  $('#cikis-btn').addEventListener('click', cikisYap);
  $('#ust-sohbet').addEventListener('click', () => sekmeAc(rol().sohbetSekmesi));

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('.modal-arka')) return modalKapat();
    if (e.key === 'Escape' && document.body.classList.contains('yan-acik')) return yanMenu(false);
    if ($('#uygulama').hidden) return;
    if (S.rol === 'hoca' && HOCA.tus(e)) return;
    if (e.ctrlKey || e.metaKey || e.altKey || $('.modal-arka')) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
    const sekmeler = rol().SEKMELER;
    if (/^[1-9]$/.test(e.key) && +e.key <= sekmeler.length) sekmeAc(sekmeler[+e.key - 1]);
    else if (e.key.toLowerCase() === 'm') ISLEMLER.yemek();
    else if (e.key === '?') ISLEMLER.kisayollar();
  });

  // Tarayıcının geri / ileri düğmeleri sekmeler arasında gezer
  window.addEventListener('popstate', async () => {
    if ($('#uygulama').hidden) return;
    const ok = await sekmeAc(location.hash.slice(1) || 'ana', { gecmis: false });
    if (!ok) history.pushState(null, '', '#' + S.sekme);
  });

  // Kaydedilmemiş not varken sayfa kapatılırsa uyar
  window.addEventListener('beforeunload', (e) => {
    if (S.rol === 'hoca' && HOCA.kaydedilmemis()) { e.preventDefault(); e.returnValue = ''; }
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
  girisRolSec(girisRol, false);
  havaDurumu();
  setInterval(havaDurumu, 15 * 60 * 1000);

  // Şifre yenileme bağlantısıyla mı gelindi? (adres Supabase tarafından temizlenmeden önce okunur)
  const adres = new URLSearchParams(location.search);
  const hashParam = new URLSearchParams(location.hash.slice(1));
  let kurtarma = adres.has(SIFRE_YENILE) || hashParam.get('type') === 'recovery';
  const baglantiHatasi = hashParam.get('error_code') || adres.get('error_code');

  sb.auth.onAuthStateChange((olay, session) => {
    if (olay === 'SIGNED_OUT' && !$('#uygulama').hidden) girisGoster();
    if (olay === 'PASSWORD_RECOVERY' && session) {
      kurtarma = true;
      setTimeout(() => { if (!$('#f-yeni-sifre') && $('#uygulama').hidden) yeniSifreGoster(session); }, 0);
    }
  });

  (async () => {
    const { data: { session } } = await sb.auth.getSession();
    if (kurtarma && session) { if (!$('#f-yeni-sifre')) yeniSifreGoster(session); return; }
    if (session) await paneliAc(session);
    else {
      girisGoster();
      if (kurtarma || baglantiHatasi) girisHata('Şifre yenileme bağlantısının süresi dolmuş ya da daha önce kullanılmış. "Şifremi unuttum" ile yenisini iste.');
    }
  })();
})();
