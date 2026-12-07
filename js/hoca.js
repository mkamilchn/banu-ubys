/* =========================================================
   BANÜ Bilgi Sistemi — öğretim üyesi paneli
   Not girişi, not itirazları, danışmanlık (canlı sohbet) ve ders programı.
   app.js bu modülü ortak yardımcılarla (U) başlatır.
   Yetkiler veritabanında RLS ve güvenli fonksiyonlarla denetlenir:
   - notlari_kaydet(p_notlar)  → yalnızca kendi dersinin notlarını yazabilir
   - itiraz_sonuclandir(...)    → yalnızca kendi dersine gelen itirazı sonuçlandırabilir
   - ders_kaydi_karar(...)      → yalnızca danışmanı olduğu öğrencinin ders kaydını onaylar / geri gönderir
   ========================================================= */
window.HocaModulu = function (U) {
  'use strict';
  const { sb, $, $$, esc, pad, trUp, fmtNot, fmtTarih, harfNotu, harfRozet, toast, modalAc, onayla, supabaseHata, AKTIF } = U;

  const SEKMELER = ['ana', 'notgiris', 'itirazlar', 'danismanlik', 'kayitonay', 'duyurular', 'program'];
  const HAZIR_YANITLAR = [
    'Ofis saatimde görüşebiliriz: Salı 14:00–16:00.',
    'Notunu kontrol edip sana döneceğim.',
    'Ders kaydın onaylandı, kolay gelsin.',
    'Bu konuyu bir sonraki görüşmemizde konuşalım.',
  ];

  const H = {
    hoca: null, dersler: [], danisanlar: [], itirazlar: [], mesajlar: [],
    kayitDonemi: null, talepler: [], mufredat: new Map(), kayitFiltre: 'Bekleyen', hatirlatilan: new Set(),
    seciliDers: null, seciliDanisan: null, itirazFiltre: 'Bekleyen', arama: '', danisanArama: '',
    degisiklik: new Map(), sonKaydedilen: new Set(), kanal: null, kaydediliyor: false,
  };

  /* ---------------- yardımcılar ---------------- */
  const adSoyad = (o) => `${o.ad} ${trUp(o.soyad)}`;
  const basHarf = (o) => (o?.ad?.[0] || '') + (o?.soyad?.[0] || '');
  const bekliyor = (i) => i.durum === 'Beklemede' || i.durum === 'İnceleniyor';
  const bekleyenler = () => H.itirazlar.filter(bekliyor);
  const bekleyenKayitlar = () => H.talepler.filter((t) => t.durum === 'Onay Bekliyor')
    .sort((a, b) => new Date(a.gonderim_tarihi) - new Date(b.gonderim_tarihi));
  const talepOf = (ogrenciId) => H.talepler.find((t) => t.ogrenci_id === ogrenciId);
  const seciliDers = () => H.dersler.find((d) => d.id === H.seciliDers) || H.dersler[0] || null;
  const danisan = (id) => H.danisanlar.find((o) => o.id === id);
  const anahtar = (kayitId, sinavId) => kayitId + ':' + sinavId;
  const ayni = (a, b) => a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 0.005);
  const kisalt = (s, n = 46) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
  const medyan = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  // Hücre metni → değer: null (boş = not yok), 'GM' (girmedi), sayı (0–100) ya da NaN (geçersiz)
  function coz(ham) {
    const t = String(ham ?? '').trim().toLocaleUpperCase('tr-TR');
    if (t === '') return null;
    if (t === 'GM' || t === 'G' || t === '-') return 'GM'; // telefonun sayı klavyesinde "-" de GM sayılır
    if (!/^\d{1,3}([.,]\d{1,2})?$/.test(t)) return NaN;
    const n = Number(t.replace(',', '.'));
    return n >= 0 && n <= 100 ? n : NaN;
  }
  const degerMetin = (v) => (v == null || Number.isNaN(v) ? '' : v === 'GM' ? 'GM' : fmtNot(v));

  function kayitliDeger(k, sinavId) {
    const n = k.notlar.find((x) => x.sinav_id === sinavId);
    return !n ? null : n.girmedi ? 'GM' : Number(n.puan);
  }
  function guncelDeger(k, sinavId) {
    const a = anahtar(k.id, sinavId);
    return H.degisiklik.has(a) ? H.degisiklik.get(a).deger : kayitliDeger(k, sinavId);
  }
  // Bir sınavın istatistikleri (guncel=true → kaydedilmemiş değişiklikler dahil)
  function istatistik(d, sinavId, guncel = false) {
    const al = guncel ? guncelDeger : kayitliDeger;
    const p = []; let gm = 0, girilen = 0;
    d.kayitlar.forEach((k) => {
      const v = al(k, sinavId);
      if (v == null || Number.isNaN(v)) return;
      girilen++;
      if (v === 'GM') gm++; else p.push(v);
    });
    const dagilim = Array(10).fill(0);
    p.forEach((x) => dagilim[Math.min(9, Math.floor(x / 10))]++);
    return {
      girilen, gm, n: p.length, dagilim,
      ort: p.length ? p.reduce((a, b) => a + b, 0) / p.length : null,
      min: p.length ? Math.min(...p) : null, max: p.length ? Math.max(...p) : null, med: p.length ? medyan(p) : null,
    };
  }
  // Bir öğrencinin dersteki ağırlıklı ortalaması (yalnızca girilen sınavlar)
  function ogrenciOrtalama(d, k, guncel = false) {
    const al = guncel ? guncelDeger : kayitliDeger;
    let top = 0, ag = 0;
    d.sinavlar.forEach((s) => {
      const v = al(k, s.id);
      if (v == null || Number.isNaN(v)) return;
      top += (v === 'GM' ? 0 : v) * s.agirlik; ag += s.agirlik;
    });
    return { ort: ag ? top / ag : null, tamam: ag === 100, ag };
  }

  /* ---------------- veri yükleme ---------------- */
  async function yukle(session) {
    const { data, error } = await sb.from('ogretim_uyeleri').select('*, bolum:bolumler(*)').eq('auth_id', session.user.id).maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('Bu hesap bir öğretim üyesi kaydıyla eşleşmiyor.');
    H.hoca = data;
    await Promise.all([dersleriYukle(), danisanlariYukle().then(kayitTalepleriYukle), itirazlariYukle(), mesajlariYukle()]);
    if (!H.dersler.some((d) => d.id === H.seciliDers)) H.seciliDers = H.dersler[0]?.id ?? null;
  }

  async function dersleriYukle() {
    const { data, error } = await sb.from('dersler')
      .select('*, saatler:ders_saatleri(*), sinavlar(*), kayitlar(id, devamsizlik, ogrenci:ogrenciler(id, ogrenci_no, ad, soyad, eposta), notlar(*))')
      .eq('ogretim_uyesi_id', H.hoca.id).eq('donem', AKTIF).order('kod');
    if (error) throw error;
    data.forEach((d) => {
      d.sinavlar.sort((a, b) => a.sira - b.sira);
      d.kayitlar = d.kayitlar.filter((k) => k.ogrenci).sort((a, b) => a.ogrenci.ogrenci_no.localeCompare(b.ogrenci.ogrenci_no));
    });
    H.dersler = data;
  }

  async function danisanlariYukle() {
    const { data, error } = await sb.from('ogrenciler')
      .select('id, ogrenci_no, ad, soyad, eposta, telefon, sehir, sinif, kayit_yili, bolum_id, bolum:bolumler(ad), kayitlar(id, devamsizlik, ders:dersler(kod, ad, akts, donem, sinavlar(id, agirlik)), notlar(sinav_id, puan, girmedi))')
      .eq('danisman_id', H.hoca.id).order('ogrenci_no');
    if (error) throw error;
    H.danisanlar = data;
  }

  async function itirazlariYukle() {
    const { data, error } = await sb.from('not_itirazlari')
      .select('*, ogrenci:ogrenciler(id, ogrenci_no, ad, soyad), not:notlar(id, puan, girmedi, sinav:sinavlar(id, tur, agirlik, ders:dersler(id, kod, ad)))')
      .order('tarih', { ascending: false });
    if (error) throw error;
    H.itirazlar = data.filter((i) => i.ogrenci && i.not?.sinav?.ders);
  }

  // Danışanların bu kayıt dönemindeki ders kayıt talepleri
  async function kayitTalepleriYukle() {
    const d = await sb.from('kayit_donemleri').select('*').order('baslangic', { ascending: false }).limit(1).maybeSingle();
    if (d.error) throw d.error;
    H.kayitDonemi = d.data;
    // Kayıt dönemi başlamadıysa (önceki dönemin kaydı bitti) onaylanacak talep yoktur
    if (!d.data || !H.danisanlar.length || U.donemBaslamadi(d.data)) { H.talepler = []; return; }
    const [t, m] = await Promise.all([
      sb.from('ders_kayit_talepleri')
        .select('*, secimler:ders_kayit_secimleri(ders:dersler(id, kod, ad, akts, kredi, ogretim_turu, gun, baslangic, bitis, derslik, saatler:ders_saatleri(gun, baslangic, bitis, derslik)))')
        .eq('donem', d.data.donem),
      sb.from('mufredat').select('bolum_id, ders_id, secmeli'),
    ]);
    if (t.error) throw t.error;
    if (m.error) throw m.error;
    H.mufredat = new Map(m.data.map((r) => [`${r.bolum_id}:${r.ders_id}`, r.secmeli]));
    H.talepler = t.data.filter((x) => danisan(x.ogrenci_id)).map((x) => {
      const o = danisan(x.ogrenci_id);
      const dersler = x.secimler.map((s) => s.ders).filter(Boolean)
        .map((ders) => ({ ...ders, secmeli: !!H.mufredat.get(`${o.bolum_id}:${ders.id}`) }))
        .sort((a, b) => a.secmeli - b.secmeli || a.kod.localeCompare(b.kod, 'tr'));
      return { ...x, ogrenci: o, dersler, akts: dersler.reduce((a, y) => a + y.akts, 0), kredi: dersler.reduce((a, y) => a + y.kredi, 0) };
    });
  }

  async function mesajlariYukle() {
    const { data, error } = await sb.from('mesajlar').select('*').order('tarih');
    if (error) throw error;
    H.mesajlar = data;
  }

  /* ---------------- okunmamış mesajlar (tarayıcıda tutulur) ---------------- */
  const okunduAnahtar = (id) => `ubys-okundu-${H.hoca.id}-${id}`;
  function okunmamis(id) {
    const son = +localStorage.getItem(okunduAnahtar(id)) || 0;
    return H.mesajlar.filter((m) => m.ogrenci_id === id && m.gonderen === 'ogrenci' && m.id > son).length;
  }
  const toplamOkunmamis = () => H.danisanlar.reduce((a, o) => a + okunmamis(o.id), 0);
  function okunduIsaretle(id) {
    const ids = H.mesajlar.filter((m) => m.ogrenci_id === id).map((m) => m.id);
    if (ids.length) localStorage.setItem(okunduAnahtar(id), Math.max(...ids));
    rozetleriGuncelle();
  }
  function rozetleriGuncelle() {
    const m = toplamOkunmamis(), i = bekleyenler().length;
    const k = bekleyenKayitlar().length;
    const ms = $('#mesaj-sayi'), is = $('#itiraz-sayi'), ks = $('#kayit-sayi');
    if (ms) { ms.textContent = m; ms.hidden = !m; }
    if (is) { is.textContent = i; is.hidden = !i; }
    if (ks) { ks.textContent = k; ks.hidden = !k; }
    $('#sohbet-rozet').hidden = !m;
  }

  /* =========================================================
     HERO
     ========================================================= */
  function hero() {
    const h = H.hoca;
    const ogrSay = new Set(H.dersler.flatMap((d) => d.kayitlar.map((k) => k.ogrenci.id))).size;
    const bek = bekleyenler().length;
    $('#h-ad').innerHTML = `<span class="h-unvan">${esc(h.unvan)}</span>${esc(h.ad)}<br>${esc(trUp(h.soyad))}`;
    $('#h-alt').innerHTML = 'Bandırma Onyedi Eylül Üniversitesi<br>Akademik Bilgi Sistemi';
    $('#cipler').innerHTML =
      U.cip('fa-solid fa-building-columns', 'mavi', 'Bölüm', esc(h.bolum?.ad || 'Ortak Zorunlu Dersler')) +
      U.cip('fa-solid fa-chalkboard-user', 'mor', 'Verdiğim Dersler', `${U.sayi(H.dersler.length)} ders · ${U.sayi(ogrSay)} öğrenci`) +
      U.cip('fa-solid fa-user-graduate', 'yesil', 'Danışmanlık', `${U.sayi(H.danisanlar.length)} öğrenci`,
        H.danisanlar.length ? '<button class="sohbet-mini" data-sekme="danismanlik"><i class="fa-solid fa-comments"></i> Mesajlar</button>' : '') +
      U.cip('fa-solid fa-scale-balanced', 'turuncu', 'Bekleyen İtiraz', U.sayi(bek),
        bek ? '<button class="sohbet-mini" data-sekme="itirazlar">İncele</button>' : '');
    U.animasyonlar($('#hero'));
    rozetleriGuncelle();
  }

  /* =========================================================
     ANA SAYFA
     ========================================================= */
  function anaSayfa() {
    $('#icerik').innerHTML = `
      <div class="izgara-ana">
        <section class="kart panel">
          <div class="panel-baslik">
            <h2><span class="ikon-kutu"><i class="fa-solid fa-chalkboard-user"></i></span> Verdiğim Dersler</h2>
            <span class="soluk">${esc(trUp(AKTIF))} DÖNEMİ</span>
          </div>
          <div class="ders-izgara kademeli">${H.dersler.map(dersKarti).join('') || '<p class="bos">Bu dönem verdiğiniz ders bulunmuyor.</p>'}</div>
        </section>
        <div class="sag-kolon kademeli">
          ${kayitMini()}
          ${itirazMini()}
          ${bugunMini()}
          ${U.duyuruKarti(4)}
        </div>
      </div>`;
  }

  function dersKarti(d) {
    const n = d.kayitlar.length;
    const satirlar = d.sinavlar.map((s) => {
      const st = istatistik(d, s.id);
      const oran = n ? st.girilen / n : 0;
      return `<tr>
        <td>${esc(s.tur)} <span class="soluk">%${s.agirlik}</span><br><small class="soluk">${fmtTarih(s.sinav_tarihi, { saat: false })}</small></td>
        <td>${s.ilan_tarihi ? `<span class="rozet yesil">İlan edildi</span><br><small class="soluk">${fmtTarih(s.ilan_tarihi, { saat: false })}</small>` : '<span class="rozet sari">Not girilmedi</span>'}</td>
        <td><b>${st.ort != null ? st.ort.toFixed(1) : '—'}</b></td>
        <td><span class="ilerleme" title="${st.girilen}/${n} öğrencinin notu girildi"><span style="width:${oran * 100}%"></span></span><small class="soluk">${st.girilen}/${n}</small></td></tr>`;
    }).join('');
    const oturumlar = (d.saatler || []).slice().sort((a, b) => a.gun - b.gun || a.baslangic.localeCompare(b.baslangic));
    const program = oturumlar.map((s) => `${GUNLER_KISA[s.gun - 1]} ${s.baslangic.slice(0, 5)}`).join(' · ');
    const derslik = [...new Set(oturumlar.map((s) => s.derslik).filter(Boolean))].join(', ');
    const ortlar = d.kayitlar.map((k) => ogrenciOrtalama(d, k).ort).filter((x) => x != null);
    const genel = ortlar.length ? ortlar.reduce((a, b) => a + b, 0) / ortlar.length : null;
    return `
      <article class="ders-kart">
        <div class="dk-ust">
          <div class="dk-satir">
            <span class="dk-kod">${esc(d.kod)}</span>
            <span class="rozet ${d.ogretim_turu === 'Uzaktan' ? 'yesil' : 'mavi'}">${esc(d.ogretim_turu)}</span>
            <span class="dk-harf rozet mor"><i class="fa-solid fa-users"></i> ${n} öğrenci</span>
          </div>
          <div class="dk-ad">${esc(d.ad)} · ${d.kredi} kredi · ${d.akts} AKTS</div>
          <div class="dk-hoca"><i class="fa-regular fa-clock"></i> ${esc(program || 'Program bilgisi yok')}${derslik ? ` · ${esc(derslik)}` : ''}</div>
        </div>
        <div class="tablo-sar"><table class="not-tablo hoca-tablo">
          <thead><tr><th>Sınav</th><th>Durum</th><th>Ort.</th><th>Girilen</th></tr></thead>
          <tbody>${satirlar}</tbody></table></div>
        <div class="dk-alt">
          <span>Sınıfın anlık ortalaması <b>${genel != null ? genel.toFixed(2) : '—'}</b></span>
          <button class="btn birincil kucuk" data-not-gir="${d.id}"><i class="fa-solid fa-pen-to-square"></i> Not Gir</button>
        </div>
      </article>`;
  }
  const GUNLER_KISA = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum'];

  function itirazMini() {
    const b = bekleyenler();
    return `
      <section class="kart panel">
        <div class="panel-baslik"><h3><span class="ikon-kutu"><i class="fa-solid fa-scale-balanced"></i></span> Bekleyen İtirazlar</h3>
          <button class="link-btn" data-sekme="itirazlar">Tümü →</button></div>
        ${b.length ? `<div class="mini-liste">${b.slice(0, 4).map((i) => `
          <button class="mini-satir" data-sekme="itirazlar">
            <span class="avatar kucuk">${esc(basHarf(i.ogrenci))}</span>
            <span class="ms-metin"><b>${esc(adSoyad(i.ogrenci))}</b><small>${esc(i.not.sinav.ders.kod)} · ${esc(i.not.sinav.tur)} · Not: ${i.not.girmedi ? 'GM' : fmtNot(i.not.puan)}</small></span>
            <time>${fmtTarih(i.tarih, { saat: false })}</time>
          </button>`).join('')}</div>`
        : '<p class="bos kucuk"><i class="fa-regular fa-circle-check"></i> Bekleyen itiraz yok.</p>'}
      </section>`;
  }

  function bugunMini() {
    const simdi = new Date();
    const bugun = simdi.getDay(); // 1 = Pazartesi
    const saat = `${pad(simdi.getHours())}:${pad(simdi.getMinutes())}`;
    const oturumlar = H.dersler.flatMap((d) => (d.saatler || []).filter((s) => s.gun === bugun).map((s) => ({ d, s })))
      .sort((a, b) => a.s.baslangic.localeCompare(b.s.baslangic));
    return `
      <section class="kart panel">
        <div class="panel-baslik"><h3><span class="ikon-kutu"><i class="fa-regular fa-calendar"></i></span> Bugünkü Derslerim</h3>
          <button class="link-btn" data-sekme="program">Program →</button></div>
        ${oturumlar.length ? `<div class="mini-liste">${oturumlar.map(({ d, s }) => {
          const bitti = s.bitis.slice(0, 5) <= saat;
          const suan = !bitti && s.baslangic.slice(0, 5) <= saat;
          return `<div class="mini-satir ${bitti ? 'bitti' : ''}">
            <span class="saat-kutu">${s.baslangic.slice(0, 5)}</span>
            <span class="ms-metin"><b>${esc(d.kod)} ${suan ? '<span class="rozet yesil">Şu an</span>' : ''}</b><small>${esc(d.ad)} · ${esc(s.derslik || d.ogretim_turu)}</small></span>
          </div>`;
        }).join('')}</div>`
        : `<p class="bos kucuk">${bugun === 0 || bugun === 6 ? 'Hafta sonu, iyi dinlenmeler.' : 'Bugün dersiniz yok.'}</p>`}
      </section>`;
  }

  /* =========================================================
     NOT GİRİŞİ
     ========================================================= */
  function notGirisSayfa() {
    const d = seciliDers();
    if (!d) {
      $('#icerik').innerHTML = '<section class="kart panel"><p class="bos">Not girebileceğiniz bir ders bulunmuyor.</p></section>';
      return;
    }
    H.seciliDers = d.id;
    const ilanSayisi = d.sinavlar.filter((s) => s.ilan_tarihi).length;
    $('#icerik').innerHTML = `
      <section class="kart panel ng-panel">
        <div class="panel-baslik">
          <h2><span class="ikon-kutu"><i class="fa-solid fa-pen-to-square"></i></span> Not Girişi</h2>
          <div class="filtreler" role="tablist" aria-label="Ders seç">${H.dersler.map((x) => `
            <button data-ders-sec="${x.id}" class="${x.id === d.id ? 'aktif' : ''}" role="tab" aria-selected="${x.id === d.id}">${esc(x.kod)} <small>${x.kayitlar.length}</small></button>`).join('')}</div>
        </div>
        <div class="ng-baslik">
          <div>
            <h3>${esc(d.kod)} · ${esc(d.ad)}</h3>
            <span class="soluk">${d.kayitlar.length} öğrenci · ${d.akts} AKTS · ${esc(d.ogretim_turu)} · ${ilanSayisi}/${d.sinavlar.length} sınav ilan edildi</span>
          </div>
          <div class="ng-arac yazdirma-gizle">
            <div class="girdi ara"><i class="fa-solid fa-magnifying-glass"></i><input id="ng-ara" placeholder="Öğrenci ara…" value="${esc(H.arama)}" aria-label="Öğrenci ara"></div>
            <button class="btn cerceve kucuk" id="ng-csv" title="Kayıtlı notları CSV olarak indir"><i class="fa-solid fa-file-csv"></i> CSV</button>
            <button class="btn cerceve kucuk" id="ng-yazdir"><i class="fa-solid fa-print"></i> Yazdır</button>
            <button class="btn cerceve kucuk" id="ng-geri" disabled><i class="fa-solid fa-rotate-left"></i> Geri Al</button>
            <button class="btn cerceve kucuk dokunmatik" id="ng-gm" type="button" title="Seçili hücreye GM (girmedi) yaz"><i class="fa-solid fa-user-slash"></i> GM</button>
            <button class="btn birincil kucuk" id="ng-kaydet" disabled><i class="fa-solid fa-floppy-disk"></i> Kaydet <span class="sayi" id="ng-sayi"></span></button>
          </div>
        </div>
        <div class="ng-bilgi yazdirma-gizle">
          <span class="ng-durum ok" id="ng-durum"></span>
          <span class="soluk klavyeli"><kbd>Enter</kbd> / <kbd>↑</kbd><kbd>↓</kbd> hücreler arası · <b>GM</b> = girmedi · kutuyu boşaltmak notu siler · <kbd>Ctrl</kbd>+<kbd>S</kbd> kaydet</span>
          <span class="soluk dokunmatik">Nota dokunup yaz, klavyedeki <b>İleri</b> ile sonrakine geç · <b>GM</b> düğmesi ya da <b>-</b> = girmedi · kutuyu boşaltmak notu siler</span>
        </div>
        <div class="tablo-sar"><table class="tablo ng-tablo">
          <thead><tr><th class="ng-dar-gizle">#</th><th class="ng-dar-gizle">Öğrenci No</th><th class="ng-ad">Ad Soyad</th>
            ${d.sinavlar.map((s) => `<th class="ng-sinav">${esc(s.tur)} <small>%${s.agirlik}</small>
              ${s.ilan_tarihi ? `<span class="ilan ok"><i class="fa-solid fa-check"></i> ${fmtTarih(s.ilan_tarihi, { saat: false })}</span>` : '<span class="ilan">ilan edilmedi</span>'}</th>`).join('')}
            <th>Ortalama</th><th>Harf</th><th>Devamsızlık</th></tr></thead>
          <tbody>${d.kayitlar.map((k, i) => `
            <tr data-satir="${k.id}" data-ara="${esc(`${k.ogrenci.ogrenci_no} ${k.ogrenci.ad} ${k.ogrenci.soyad}`.toLocaleLowerCase('tr-TR'))}">
              <td class="soluk ng-dar-gizle">${i + 1}</td>
              <td class="ng-dar-gizle">${esc(k.ogrenci.ogrenci_no)}</td>
              <td class="ng-ad"><b>${esc(adSoyad(k.ogrenci))}</b><small class="ng-no">${esc(k.ogrenci.ogrenci_no)}</small></td>
              ${d.sinavlar.map((s) => {
                const a = anahtar(k.id, s.id);
                const deg = H.degisiklik.get(a);
                const v = deg ? deg.ham : degerMetin(kayitliDeger(k, s.id));
                return `<td><input class="not-girdi" data-k="${k.id}" data-s="${s.id}" value="${esc(v)}" inputmode="decimal" enterkeyhint="next" maxlength="6" autocomplete="off" spellcheck="false" aria-label="${esc(adSoyad(k.ogrenci))} · ${esc(s.tur)}"></td>`;
              }).join('')}
              <td data-ort></td><td data-harf></td>
              <td><span class="${k.devamsizlik >= 10 ? 'dusuk' : ''}">${k.devamsizlik} saat</span></td>
            </tr>`).join('')}</tbody>
          <tfoot><tr><td class="ng-dar-gizle" colspan="2"></td><td class="ng-ad">Sınıf ortalaması</td>${d.sinavlar.map((s) => `<td data-sinav-ort="${s.id}"></td>`).join('')}<td data-genel-ort></td><td colspan="2"></td></tr></tfoot>
        </table></div>
        <p class="ng-bos" id="ng-bos" hidden>Aramanızla eşleşen öğrenci yok.</p>
      </section>
      <section class="kart panel yazdirma-gizle">
        <div class="panel-baslik"><h2><span class="ikon-kutu"><i class="fa-solid fa-chart-simple"></i></span> Sınav İstatistikleri</h2>
          <span class="soluk">Siz not girdikçe canlı güncellenir</span></div>
        <div class="analiz-izgara canli" id="ng-istatistik"></div>
      </section>`;

    // mevcut (kaydedilmemiş) değişikliklerin görünümü ve az önce kaydedilenlerin vurgusu
    $$('.not-girdi').forEach((inp) => {
      const a = anahtar(+inp.dataset.k, +inp.dataset.s);
      if (H.degisiklik.has(a)) hucreSinif(inp, H.degisiklik.get(a).deger, false);
      if (H.sonKaydedilen.has(a)) inp.classList.add('kaydedildi');
    });
    H.sonKaydedilen.clear();
    bagla(d);
    aramaUygula();
    guncelle(d);
  }

  function bagla(d) {
    const tablo = $('.ng-tablo');
    // dokunmatik "GM" düğmesi: odaktaki (ya da en son dokunulan) hücreye GM yazar; basarken odak kaybolmaz
    let sonHucre = null;
    tablo.addEventListener('focusin', (e) => { if (e.target.closest('.not-girdi')) sonHucre = e.target; });
    const gmBtn = $('#ng-gm');
    gmBtn.addEventListener('pointerdown', (e) => e.preventDefault());
    tablo.addEventListener('pointerdown', (e) => { const inp = e.target.closest('.not-girdi'); if (inp) sonHucre = inp; });
    gmBtn.addEventListener('click', () => {
      const aktif = document.activeElement;
      if (aktif?.matches?.('.not-girdi')) sonHucre = aktif;
      if (!sonHucre || !sonHucre.isConnected) { toast('Önce bir not hücresine dokunun.'); return; }
      sonHucre.value = 'GM';
      sonHucre.dispatchEvent(new Event('input', { bubbles: true }));
      sonHucre.focus();
    });
    tablo.addEventListener('input', (e) => { const inp = e.target.closest('.not-girdi'); if (inp) hucreDegisti(d, inp); });
    tablo.addEventListener('focusin', (e) => {
      const inp = e.target.closest('.not-girdi');
      if (!inp) return;
      inp.select();
      inp.closest('tr').classList.add('odak');
    });
    tablo.addEventListener('focusout', (e) => {
      e.target.closest('tr')?.classList.remove('odak');
      // hücreden çıkınca yazımı düzelt: "gm" → "GM", "67,5" → "67.5"
      const inp = e.target.closest('.not-girdi');
      if (!inp) return;
      const v = coz(inp.value);
      if (v != null && !Number.isNaN(v) && degerMetin(v) !== inp.value) {
        inp.value = degerMetin(v);
        const a = anahtar(+inp.dataset.k, +inp.dataset.s);
        if (H.degisiklik.has(a)) H.degisiklik.get(a).ham = inp.value;
      }
    });
    tablo.addEventListener('keydown', (e) => hucreTus(e, d));
    $('#ng-ara').addEventListener('input', (e) => { H.arama = e.target.value; aramaUygula(); });
    $('#ng-kaydet').onclick = kaydet;
    $('#ng-geri').onclick = geriAl;
    $('#ng-csv').onclick = () => csv(d);
    $('#ng-yazdir').onclick = () => window.print();
  }

  function aramaUygula() {
    const q = H.arama.trim().toLocaleLowerCase('tr-TR');
    let gorunen = 0;
    $$('.ng-tablo tbody tr').forEach((tr) => {
      const g = !q || tr.dataset.ara.includes(q);
      tr.hidden = !g;
      if (g) gorunen++;
    });
    $('#ng-bos').hidden = gorunen > 0;
  }

  function hucreDegisti(d, inp) {
    const k = d.kayitlar.find((x) => x.id === +inp.dataset.k);
    const sinavId = +inp.dataset.s;
    const deger = coz(inp.value);
    const degismedi = ayni(deger, kayitliDeger(k, sinavId));
    const a = anahtar(k.id, sinavId);
    if (degismedi) H.degisiklik.delete(a); else H.degisiklik.set(a, { ham: inp.value, deger });
    hucreSinif(inp, deger, degismedi);
    guncelle(d);
  }

  function hucreSinif(inp, deger, degismedi) {
    inp.classList.remove('kaydedildi');
    inp.classList.toggle('gecersiz', Number.isNaN(deger));
    inp.classList.toggle('degisti', !degismedi && !Number.isNaN(deger));
    inp.classList.toggle('gm', deger === 'GM');
    inp.title = Number.isNaN(deger) ? '0–100 arası bir sayı ya da GM yazın' : degismedi ? '' : 'Kaydedilmedi';
  }

  function hucreTus(e, d) {
    const inp = e.target.closest('.not-girdi');
    if (!inp) return;
    let dy = 0, dx = 0;
    if (e.key === 'Enter') dy = e.shiftKey ? -1 : 1;
    else if (e.key === 'ArrowDown') dy = 1;
    else if (e.key === 'ArrowUp') dy = -1;
    else if (e.key === 'ArrowRight' && inp.selectionEnd === inp.value.length) dx = 1;
    else if (e.key === 'ArrowLeft' && inp.selectionStart === 0) dx = -1;
    else if (e.key === 'Escape') {
      // hücreyi kayıtlı değerine döndür
      const k = d.kayitlar.find((x) => x.id === +inp.dataset.k);
      inp.value = degerMetin(kayitliDeger(k, +inp.dataset.s));
      hucreDegisti(d, inp);
      inp.select();
      return;
    } else return;
    e.preventDefault();
    const satirlar = $$('.ng-tablo tbody tr').filter((tr) => !tr.hidden);
    const tr = inp.closest('tr');
    const hucreler = $$('.not-girdi', tr);
    const r = Math.max(0, Math.min(satirlar.length - 1, satirlar.indexOf(tr) + dy));
    const hedefler = $$('.not-girdi', satirlar[r]);
    hedefler[Math.max(0, Math.min(hedefler.length - 1, hucreler.indexOf(inp) + dx))]?.focus();
  }

  // Satır ortalamaları, alt toplam, istatistik kartları ve düğmeler
  function guncelle(d) {
    d.kayitlar.forEach((k) => {
      const tr = $(`tr[data-satir="${k.id}"]`);
      if (!tr) return;
      const r = ogrenciOrtalama(d, k, true);
      $('[data-ort]', tr).innerHTML = r.ort == null ? '<span class="soluk">—</span>'
        : `<b class="${r.ort < 50 ? 'dusuk' : ''}">${r.ort.toFixed(2)}</b>${r.tamam ? '' : ` <small class="soluk">(%${r.ag})</small>`}`;
      $('[data-harf]', tr).innerHTML = r.ort == null ? '' : harfRozet(harfNotu(r.ort), r.tamam ? '' : ' ?');
    });
    d.sinavlar.forEach((s) => {
      const st = istatistik(d, s.id, true);
      $(`[data-sinav-ort="${s.id}"]`).innerHTML = st.ort == null ? '—' : `${st.ort.toFixed(2)} <small class="soluk">(${st.girilen}/${d.kayitlar.length})</small>`;
    });
    const ortlar = d.kayitlar.map((k) => ogrenciOrtalama(d, k, true).ort).filter((x) => x != null);
    $('[data-genel-ort]').textContent = ortlar.length ? (ortlar.reduce((a, b) => a + b, 0) / ortlar.length).toFixed(2) : '—';
    $('#ng-istatistik').innerHTML = d.sinavlar.map((s) => istatistikKarti(d, s)).join('');

    const say = H.degisiklik.size;
    const gecersiz = [...H.degisiklik.values()].filter((v) => Number.isNaN(v.deger)).length;
    $('#ng-kaydet').disabled = !say || H.kaydediliyor;
    $('#ng-geri').disabled = !say;
    $('#ng-sayi').textContent = say || '';
    const durum = $('#ng-durum');
    durum.className = 'ng-durum ' + (!say ? 'ok' : gecersiz ? 'hata' : 'bekliyor');
    durum.innerHTML = !say ? '<i class="fa-solid fa-circle-check"></i> Tüm notlar kayıtlı'
      : gecersiz ? `<i class="fa-solid fa-triangle-exclamation"></i> ${gecersiz} hücrede geçersiz değer`
      : `<i class="fa-solid fa-pen"></i> ${say} kaydedilmemiş değişiklik`;
  }

  function istatistikKarti(d, s) {
    const st = istatistik(d, s.id, true);
    return `
      <div class="analiz-kart">
        <h4>${esc(s.tur)} <span class="soluk" style="font-weight:600">· %${s.agirlik}</span></h4>
        <div class="soluk" style="font-size:13px">${st.n
          ? `Ort. <b style="color:var(--yazi)">${st.ort.toFixed(1)}</b> · Medyan ${fmtNot(st.med)} · En düşük ${fmtNot(st.min)} · En yüksek ${fmtNot(st.max)}`
          : 'Henüz not girilmedi'}${st.gm ? ` · GM: ${st.gm}` : ''}</div>
        <div style="margin-top:22px">${U.histogram(st.dagilim, null)}</div>
      </div>`;
  }

  async function kaydet() {
    if (H.kaydediliyor) return;
    const d = seciliDers();
    if (!d) return;
    const liste = [...H.degisiklik.entries()];
    if (!liste.length) return toast('Kaydedilecek değişiklik yok.');
    const gecersiz = liste.filter(([, v]) => Number.isNaN(v.deger));
    if (gecersiz.length) {
      toast(`${gecersiz.length} hücrede geçersiz değer var. Not 0–100 arası bir sayı ya da GM olmalı.`, 'hata');
      $('.not-girdi.gecersiz')?.focus();
      return;
    }
    let yeni = 0, guncel = 0, silinen = 0;
    liste.forEach(([a, v]) => {
      const [kId, sId] = a.split(':').map(Number);
      const eski = kayitliDeger(d.kayitlar.find((x) => x.id === kId), sId);
      if (v.deger == null) silinen++; else if (eski == null) yeni++; else guncel++;
    });
    const sinavIdleri = new Set(liste.map(([a]) => +a.split(':')[1]));
    const ilanEdilecek = d.sinavlar.filter((s) => sinavIdleri.has(s.id) && !s.ilan_tarihi);
    const ok = await onayla({
      baslik: 'Notları kaydet', ikon: 'fa-solid fa-floppy-disk', evet: ilanEdilecek.length ? 'Kaydet ve ilan et' : 'Kaydet',
      mesaj: `<p style="margin-top:0"><b>${esc(d.kod)}</b> dersi için <b>${liste.length}</b> değişiklik kaydedilecek:</p>
        <ul class="ozet-liste">
          ${yeni ? `<li><i class="fa-solid fa-plus"></i> ${yeni} yeni not</li>` : ''}
          ${guncel ? `<li><i class="fa-solid fa-pen"></i> ${guncel} not güncellenecek</li>` : ''}
          ${silinen ? `<li><i class="fa-solid fa-eraser"></i> ${silinen} not silinecek</li>` : ''}
        </ul>
        ${ilanEdilecek.length
          ? `<div class="uyari-kutu"><i class="fa-solid fa-bullhorn"></i> <span><b>${ilanEdilecek.map((s) => esc(s.tur)).join(', ')}</b> için ilk kez not giriliyor; kaydedince sınav ilan edilir ve öğrenciler notlarını hemen görür.</span></div>`
          : '<p class="soluk" style="margin-bottom:0">Öğrenciler güncel notlarını hemen görecek.</p>'}`,
    });
    if (!ok) return;

    H.kaydediliyor = true;
    const btn = $('#ng-kaydet');
    if (btn) { btn.disabled = true; btn.classList.add('yukleniyor-btn'); }
    const p_notlar = liste.map(([a, v]) => {
      const [kayit_id, sinav_id] = a.split(':').map(Number);
      return { kayit_id, sinav_id, puan: typeof v.deger === 'number' ? v.deger : null, girmedi: v.deger === 'GM' };
    });
    const { data, error } = await sb.rpc('notlari_kaydet', { p_notlar });
    H.kaydediliyor = false;
    if (error) {
      if (btn) { btn.disabled = false; btn.classList.remove('yukleniyor-btn'); }
      return toast(supabaseHata(error, 'Notlar kaydedilemedi.'), 'hata');
    }
    H.sonKaydedilen = new Set(liste.map(([a]) => a));
    H.degisiklik.clear();
    try { await Promise.all([dersleriYukle(), itirazlariYukle(), danisanlariYukle()]); } catch (err) { console.error(err); }
    hero();
    if (U.sekme() === 'notgiris') notGirisSayfa();
    toast(`${data} not kaydedildi${ilanEdilecek.length ? ' ve sınav ilan edildi' : ''}.`);
  }

  async function geriAl() {
    if (!H.degisiklik.size) return;
    const ok = await onayla({ baslik: 'Değişiklikleri geri al', ikon: 'fa-solid fa-rotate-left', evet: 'Geri al', tehlike: true,
      mesaj: `<p style="margin:0">Kaydedilmemiş <b>${H.degisiklik.size}</b> değişiklik silinecek ve notlar kayıtlı hâline dönecek.</p>` });
    if (!ok) return;
    H.degisiklik.clear();
    notGirisSayfa();
    toast('Değişiklikler geri alındı.');
  }

  async function degisiklikVarsaSor() {
    if (!H.degisiklik.size) return true;
    const ok = await onayla({
      baslik: 'Kaydedilmemiş notlar var', ikon: 'fa-solid fa-triangle-exclamation', evet: 'Değişiklikleri at', hayir: 'Geri dön', tehlike: true,
      mesaj: `<p style="margin:0">Not girişinde kaydetmediğiniz <b>${H.degisiklik.size}</b> değişiklik var. Devam ederseniz bu değişiklikler kaybolacak.</p>`,
    });
    if (ok) H.degisiklik.clear();
    return ok;
  }

  async function dersSec(id, sekmeyeGit = false) {
    if (id !== H.seciliDers && !(await degisiklikVarsaSor())) return;
    if (id !== H.seciliDers) H.arama = '';
    H.seciliDers = id;
    if (sekmeyeGit && U.sekme() !== 'notgiris') return U.sekmeAc('notgiris');
    notGirisSayfa();
  }

  function csv(d) {
    const bas = ['Öğrenci No', 'Ad', 'Soyad', ...d.sinavlar.map((s) => `${s.tur} (%${s.agirlik})`), 'Ortalama', 'Harf', 'Devamsızlık (saat)'];
    const satirlar = d.kayitlar.map((k) => {
      const r = ogrenciOrtalama(d, k);
      return [
        k.ogrenci.ogrenci_no, k.ogrenci.ad, trUp(k.ogrenci.soyad),
        ...d.sinavlar.map((s) => degerMetin(kayitliDeger(k, s.id)).replace('.', ',')),
        r.ort == null ? '' : r.ort.toFixed(2).replace('.', ','),
        r.ort == null ? '' : harfNotu(r.ort) + (r.tamam ? '' : ' (tahmini)'),
        k.devamsizlik,
      ];
    });
    U.csvIndir(`${d.kod}_not_listesi.csv`, [bas, ...satirlar]);
    toast(H.degisiklik.size ? 'CSV indirildi (kaydedilmemiş değişiklikler dahil değil).' : 'CSV indirildi.');
  }

  /* =========================================================
     NOT İTİRAZLARI
     ========================================================= */
  function itirazlarSayfa() {
    const say = { Bekleyen: bekleyenler().length, Sonuçlanan: H.itirazlar.filter((i) => !bekliyor(i)).length, Tümü: H.itirazlar.length };
    const liste = H.itirazlar.filter((i) => H.itirazFiltre === 'Tümü' || (H.itirazFiltre === 'Bekleyen') === bekliyor(i));
    $('#icerik').innerHTML = `
      <section class="kart panel">
        <div class="panel-baslik">
          <h2><span class="ikon-kutu"><i class="fa-solid fa-scale-balanced"></i></span> Not İtirazları</h2>
          <div class="filtreler">${Object.keys(say).map((f) => `<button data-itiraz-filtre="${f}" class="${f === H.itirazFiltre ? 'aktif' : ''}">${f} <small>${say[f]}</small></button>`).join('')}</div>
        </div>
        <p class="soluk" style="margin:-6px 0 16px;font-size:13.5px"><i class="fa-solid fa-circle-info"></i> Kabul ederken yeni notu yazarsanız öğrencinin notu da güncellenir. Yanıtınız öğrencinin "Not İtiraz" ekranında görünür.</p>
        <div class="itiraz-liste kademeli">${liste.map(itirazKarti).join('')
          || `<p class="bos"><i class="fa-regular fa-circle-check fa-2x"></i><br>${H.itirazFiltre === 'Bekleyen' ? 'Bekleyen itiraz yok.' : 'Bu filtrede itiraz yok.'}</p>`}</div>
      </section>`;
  }

  function itirazKarti(i) {
    const n = i.not, s = n.sinav, o = i.ogrenci;
    const bek = bekliyor(i);
    const renk = i.durum === 'Kabul' ? 'yesil' : i.durum === 'Ret' ? 'kirmizi' : 'sari';
    return `
      <article class="itiraz-kart ${bek ? 'bekliyor' : ''}">
        <div class="ik-ust">
          <span class="avatar kucuk">${esc(basHarf(o))}</span>
          <div class="ik-kim"><b>${esc(adSoyad(o))}</b> <span class="soluk">· ${esc(o.ogrenci_no)}</span><br>
            <span class="soluk">${esc(s.ders.kod)} ${esc(s.ders.ad)} · ${esc(s.tur)} (%${s.agirlik})</span></div>
          <div class="ik-not"><small>Mevcut not</small><b class="${!n.girmedi && n.puan < 50 ? 'dusuk' : ''}">${n.girmedi ? 'GM' : fmtNot(n.puan)}</b></div>
          <span class="rozet ${renk}">${esc(i.durum)}</span>
        </div>
        <blockquote class="ik-gerekce">${esc(i.gerekce)}<small>${fmtTarih(i.tarih)}</small></blockquote>
        ${bek ? `
          <form class="ik-form" data-itiraz-form="${i.id}">
            <textarea class="girdi" name="yanit" maxlength="1000" placeholder="Öğrenciye yanıtınız (isteğe bağlı)"></textarea>
            <div class="ik-alt">
              <label class="girdi ik-puan" title="Kabul ederken notu değiştirmek için yeni notu yazın"><i class="fa-solid fa-pen"></i>
                <input name="puan" inputmode="decimal" maxlength="6" placeholder="Yeni not" value="${n.girmedi ? '' : esc(fmtNot(n.puan))}" aria-label="Yeni not"></label>
              <button type="button" class="btn cerceve kucuk" data-karar="ret"><i class="fa-solid fa-xmark"></i> Reddet</button>
              <button type="button" class="btn birincil kucuk" data-karar="kabul"><i class="fa-solid fa-check"></i> Kabul Et</button>
            </div>
          </form>`
        : `<div class="ik-sonuc ${renk}"><i class="fa-solid ${i.durum === 'Kabul' ? 'fa-circle-check' : 'fa-circle-xmark'}"></i>
            <span>${i.durum === 'Kabul' ? 'Kabul edildi' : 'Reddedildi'}${i.sonuc_tarihi ? ' · ' + fmtTarih(i.sonuc_tarihi) : ''}${i.yanit ? `<br><span class="soluk">Yanıtınız: ${esc(i.yanit)}</span>` : ''}</span></div>`}
      </article>`;
  }

  async function karar(btn) {
    const form = btn.closest('[data-itiraz-form]');
    const id = +form.dataset.itirazForm;
    const i = H.itirazlar.find((x) => x.id === id);
    if (!i) return;
    const kabul = btn.dataset.karar === 'kabul';
    const yanit = form.yanit.value.trim();
    const mevcut = i.not.girmedi ? 'GM' : Number(i.not.puan);
    let puan = null;
    if (kabul && form.puan.value.trim()) {
      puan = coz(form.puan.value);
      if (typeof puan !== 'number') {
        const g = form.puan.closest('.girdi');
        g.classList.remove('salla'); void g.offsetWidth; g.classList.add('salla');
        return toast('Yeni not 0–100 arasında bir sayı olmalı.', 'hata');
      }
    }
    const degisecek = kabul && puan != null && !ayni(puan, mevcut);
    const ok = await onayla({
      baslik: kabul ? 'İtirazı kabul et' : 'İtirazı reddet', ikon: kabul ? 'fa-solid fa-check' : 'fa-solid fa-xmark',
      evet: kabul ? 'Kabul et' : 'Reddet', tehlike: !kabul,
      mesaj: `<p style="margin-top:0"><b>${esc(adSoyad(i.ogrenci))}</b> · ${esc(i.not.sinav.ders.kod)} ${esc(i.not.sinav.tur)}</p>
        ${degisecek ? `<p>Not <b>${degerMetin(mevcut)}</b> → <b class="yuksek">${fmtNot(puan)}</b> olarak güncellenecek.</p>` : '<p>Not değişmeyecek.</p>'}
        ${yanit ? '<p class="soluk" style="margin-bottom:0">Yanıtınız öğrenciye iletilecek.</p>' : ''}`,
    });
    if (!ok) return;
    $$('button', form).forEach((b) => (b.disabled = true));
    const { error } = await sb.rpc('itiraz_sonuclandir', { p_itiraz_id: id, p_kabul: kabul, p_yanit: yanit || null, p_yeni_puan: degisecek ? puan : null });
    if (error) {
      $$('button', form).forEach((b) => (b.disabled = false));
      return toast(supabaseHata(error), 'hata');
    }
    try { await Promise.all([itirazlariYukle(), degisecek ? dersleriYukle() : null, degisecek ? danisanlariYukle() : null]); } catch (err) { console.error(err); }
    hero();
    if (U.sekme() === 'itirazlar') itirazlarSayfa();
    toast(kabul ? `İtiraz kabul edildi${degisecek ? ', not güncellendi' : ''}.` : 'İtiraz reddedildi.');
  }

  /* =========================================================
     KAYIT ONAY (danışman)
     ========================================================= */
  const KAYIT_FILTRELER = {
    Bekleyen: (o, t) => t?.durum === 'Onay Bekliyor',
    Onaylanan: (o, t) => t?.durum === 'Onaylandı',
    'Geri Gönderilen': (o, t) => t?.durum === 'Reddedildi',
    Göndermeyen: (o, t) => !t || t.durum === 'Taslak',
  };

  function kayitMini() {
    if (!H.danisanlar.length || !H.kayitDonemi || U.donemBaslamadi(H.kayitDonemi)) return '';
    const b = bekleyenKayitlar();
    const onayli = H.talepler.filter((t) => t.durum === 'Onaylandı').length;
    return `
      <section class="kart panel">
        <div class="panel-baslik"><h3><span class="ikon-kutu"><i class="fa-solid fa-list-check"></i></span> Kayıt Onayı Bekleyenler</h3>
          <button class="link-btn" data-sekme="kayitonay">Tümü →</button></div>
        ${b.length ? `<div class="mini-liste">${b.slice(0, 4).map((t) => `
          <button class="mini-satir" data-sekme="kayitonay">
            <span class="avatar kucuk">${esc(basHarf(t.ogrenci))}</span>
            <span class="ms-metin"><b>${esc(adSoyad(t.ogrenci))}</b><small>${t.dersler.length} ders · ${t.akts} AKTS</small></span>
            <time>${fmtTarih(t.gonderim_tarihi, { saat: false })}</time>
          </button>`).join('')}</div>`
        : `<p class="bos kucuk"><i class="fa-regular fa-circle-check"></i> Onay bekleyen ders kaydı yok · ${onayli}/${H.danisanlar.length} danışanın kaydı onaylı.</p>`}
      </section>`;
  }

  function kayitOnaySayfa() {
    const d = H.kayitDonemi;
    if (H.danisanlar.length && U.donemBaslamadi(d)) { $('#icerik').innerHTML = U.kayitBittiHtml(d, { hoca: true }); return; }
    if (!H.danisanlar.length || !d) {
      $('#icerik').innerHTML = `<section class="kart panel"><p class="bos"><i class="fa-solid fa-list-check fa-2x"></i><br>${!d ? 'Şu an açık bir ders kayıt dönemi yok.'
        : 'Danışmanı olduğunuz öğrenci bulunmuyor.<br><small>Ders kayıtlarını öğrencinin danışmanı onaylar.</small>'}</p></section>`;
      return;
    }
    // yeniden çizimde yazılmakta olan notlar kaybolmasın
    const notlar = Object.fromEntries($$('[data-kayit-form]').map((f) => [f.dataset.kayitForm, f.not.value]));
    const say = Object.fromEntries(Object.entries(KAYIT_FILTRELER).map(([f, fn]) => [f, H.danisanlar.filter((o) => fn(o, talepOf(o.id))).length]));
    const liste = H.danisanlar.filter((o) => KAYIT_FILTRELER[H.kayitFiltre](o, talepOf(o.id)));
    const onayli = H.talepler.filter((t) => t.durum === 'Onaylandı').length;
    let govde;
    if (H.kayitFiltre === 'Göndermeyen') {
      govde = liste.length ? `<div class="mini-liste kayit-gondermeyen">${liste.map((o) => {
        const t = talepOf(o.id);
        const gitti = H.hatirlatilan.has(o.id);
        return `<div class="mini-satir">
          <span class="avatar kucuk">${esc(basHarf(o))}</span>
          <span class="ms-metin"><b>${esc(adSoyad(o))}</b><small>${esc(o.ogrenci_no)} · ${t ? `Taslakta ${t.dersler.length} ders, ${t.akts} AKTS` : 'Henüz ders seçmedi'}</small></span>
          <button class="btn cerceve kucuk" data-hatirlat="${o.id}" ${gitti ? 'disabled' : ''}><i class="fa-regular ${gitti ? 'fa-circle-check' : 'fa-bell'}"></i> ${gitti ? 'Hatırlatıldı' : 'Hatırlat'}</button>
        </div>`;
      }).join('')}</div>` : '<p class="bos"><i class="fa-regular fa-circle-check fa-2x"></i><br>Tüm danışanlarınız ders kaydını gönderdi.</p>';
    } else {
      const siraliTalepler = liste.map((o) => talepOf(o.id))
        .sort((a, b) => new Date(a.gonderim_tarihi || 0) - new Date(b.gonderim_tarihi || 0));
      govde = `<div class="itiraz-liste kademeli">${siraliTalepler.map(kayitKarti).join('')
        || `<p class="bos"><i class="fa-regular fa-circle-check fa-2x"></i><br>${H.kayitFiltre === 'Bekleyen' ? 'Onay bekleyen ders kaydı yok.' : 'Bu filtrede kayıt yok.'}</p>`}</div>`;
    }
    $('#icerik').innerHTML = `
      <section class="kart panel">
        <div class="panel-baslik">
          <h2><span class="ikon-kutu"><i class="fa-solid fa-list-check"></i></span> Ders Kaydı Onayı</h2>
          <div class="filtreler">${Object.keys(KAYIT_FILTRELER).map((f) => `<button data-kayit-filtre="${f}" class="${f === H.kayitFiltre ? 'aktif' : ''}">${f} <small>${say[f]}</small></button>`).join('')}</div>
        </div>
        <div class="dkr-bilgi">
          <span><i class="fa-regular fa-calendar"></i> <b>${esc(d.donem)}</b></span>
          <span><i class="fa-regular fa-clock"></i> Kayıt: ${fmtTarih(d.baslangic, { saat: false })} – ${fmtTarih(d.bitis, { saat: false })}</span>
          <span><i class="fa-solid fa-scale-balanced"></i> Dönem yükü: ${d.min_akts}–${d.max_akts} AKTS</span>
          <span><i class="fa-solid fa-user-check"></i> ${onayli}/${H.danisanlar.length} danışan onaylı</span>
        </div>
        <p class="soluk" style="margin:0 0 16px;font-size:13.5px"><i class="fa-solid fa-circle-info"></i> Onayladığınızda ya da düzeltmeye gönderdiğinizde öğrenciye danışmanlık sohbetinden otomatik bilgi mesajı gider. Geri gönderirken ne düzeltmesi gerektiğini yazın.</p>
        ${govde}
      </section>`;
    Object.entries(notlar).forEach(([id, v]) => { const f = $(`[data-kayit-form="${id}"]`); if (f && v) f.not.value = v; });
  }

  function kayitKarti(t) {
    const o = t.ogrenci, d = H.kayitDonemi;
    const ds = U.KAYIT_DURUM[t.durum];
    const bek = t.durum === 'Onay Bekliyor';
    const cak = U.cakismalar(t.dersler);
    const cakisan = new Set(cak.flatMap(({ a, b }) => [a.id, b.id]));
    const aktsIyi = t.akts >= d.min_akts && t.akts <= d.max_akts;
    const secmeliSay = t.dersler.filter((x) => x.secmeli).length;
    return `
      <article class="itiraz-kart kayit-kart ${bek ? 'bekliyor' : ''}">
        <div class="ik-ust">
          <span class="avatar kucuk">${esc(basHarf(o))}</span>
          <div class="ik-kim"><b>${esc(adSoyad(o))}</b> <span class="soluk">· ${esc(o.ogrenci_no)}</span><br>
            <span class="soluk">${esc(o.bolum?.ad || '')} · Gönderim: ${fmtTarih(t.gonderim_tarihi)}</span></div>
          <div class="ik-not"><small>Toplam</small><b class="${aktsIyi ? '' : 'dusuk'}">${t.akts}</b><small>AKTS</small></div>
          <span class="rozet ${ds.renk}"><i class="${ds.ikon}"></i> ${ds.metin}</span>
        </div>
        <div class="tablo-sar"><table class="tablo kayit-tablo">
          <thead><tr><th>Ders</th><th>Gün / Saat</th><th>AKTS</th></tr></thead>
          <tbody>${t.dersler.map((x) => `<tr class="${cakisan.has(x.id) ? 'cakisiyor' : ''}">
            <td><b>${esc(x.kod)}</b> ${esc(x.ad)} ${x.secmeli ? '<span class="rozet mor">Seçmeli</span>' : ''}<small class="kk-saat">${esc(U.oturumMetni(x))}</small></td>
            <td class="soluk">${esc(U.oturumMetni(x))}</td><td>${x.akts}</td></tr>`).join('')}</tbody>
        </table></div>
        <div class="kk-kontrol">
          <span class="${aktsIyi ? 'iyi' : 'kotu'}"><i class="fa-solid ${aktsIyi ? 'fa-circle-check' : 'fa-circle-exclamation'}"></i> ${t.akts} AKTS (${d.min_akts}–${d.max_akts})</span>
          <span class="${cak.length ? 'kotu' : 'iyi'}"><i class="fa-solid ${cak.length ? 'fa-triangle-exclamation' : 'fa-circle-check'}"></i> ${cak.length ? `Çakışma: ${cak.map(({ a, b }) => `${esc(a.kod)}–${esc(b.kod)}`).join(', ')}` : 'Saat çakışması yok'}</span>
          <span><i class="fa-solid fa-layer-group"></i> ${t.dersler.length} ders · ${secmeliSay} seçmeli · ${t.kredi} kredi</span>
        </div>
        ${bek ? `
          <form class="ik-form" data-kayit-form="${t.id}">
            <textarea class="girdi" name="not" maxlength="1000" placeholder="Öğrenciye not (onaylarken isteğe bağlı, geri gönderirken zorunlu)" aria-label="Öğrenciye not"></textarea>
            <div class="ik-alt">
              <button type="button" class="btn cerceve kucuk" data-kayit-karar="ret"><i class="fa-solid fa-rotate-left"></i> Düzeltmeye Gönder</button>
              <button type="button" class="btn birincil kucuk" data-kayit-karar="onay"><i class="fa-solid fa-check"></i> Onayla</button>
            </div>
          </form>`
        : `<div class="ik-sonuc ${t.durum === 'Onaylandı' ? 'yesil' : 'kirmizi'}"><i class="fa-solid ${t.durum === 'Onaylandı' ? 'fa-circle-check' : 'fa-rotate-left'}"></i>
            <span>${t.durum === 'Onaylandı' ? 'Onaylandı' : 'Düzeltme için geri gönderildi'}${t.karar_tarihi ? ' · ' + fmtTarih(t.karar_tarihi) : ''}${t.danisman_notu ? `<br><span class="soluk">Notunuz: ${esc(t.danisman_notu)}</span>` : ''}</span>
            ${t.durum === 'Onaylandı' ? `<button type="button" class="link-btn kk-geri-al" data-kayit-geri-al="${t.id}">Onayı geri al</button>` : ''}</div>`}
      </article>`;
  }

  async function kayitKarar(btn) {
    const form = btn.closest('[data-kayit-form]');
    const id = +form.dataset.kayitForm;
    const t = H.talepler.find((x) => x.id === id);
    if (!t) return;
    const onay = btn.dataset.kayitKarar === 'onay';
    const not = form.not.value.trim();
    if (!onay && !not) {
      const g = form.not;
      g.classList.remove('salla'); void g.offsetWidth; g.classList.add('salla'); g.focus();
      return toast('Geri gönderirken öğrenciye ne düzeltmesi gerektiğini yazın.', 'hata');
    }
    const ok = await onayla({
      baslik: onay ? 'Ders kaydını onayla' : 'Düzeltmeye gönder', ikon: onay ? 'fa-solid fa-check' : 'fa-solid fa-rotate-left',
      evet: onay ? 'Onayla' : 'Geri gönder', tehlike: !onay,
      mesaj: `<p style="margin-top:0"><b>${esc(adSoyad(t.ogrenci))}</b> · ${t.dersler.length} ders, ${t.akts} AKTS</p>
        <p class="soluk" style="margin-bottom:0">${onay ? 'Kayıt kesinleşir ve' : 'Kayıt öğrenciye geri döner,'} öğrenciye danışmanlık sohbetinden bilgi mesajı gider.</p>`,
    });
    if (!ok) return;
    $$('button, textarea', form).forEach((b) => (b.disabled = true));
    const { error } = await sb.rpc('ders_kaydi_karar', { p_talep_id: id, p_onay: onay, p_not: not || null });
    if (error) {
      $$('button, textarea', form).forEach((b) => (b.disabled = false));
      return toast(supabaseHata(error), 'hata');
    }
    form.not.value = '';
    await kayitlariTazele();
    toast(onay ? `${t.ogrenci.ad} adlı öğrencinin ders kaydı onaylandı.` : 'Ders kaydı düzeltme için öğrenciye geri gönderildi.');
  }

  async function kayitOnayKaldir(id) {
    const t = H.talepler.find((x) => x.id === id);
    if (!t) return;
    const ok = await onayla({
      baslik: 'Onayı geri al', ikon: 'fa-solid fa-rotate-left', evet: 'Onayı geri al', tehlike: true,
      mesaj: `<p style="margin:0"><b>${esc(adSoyad(t.ogrenci))}</b> adlı öğrencinin kaydı yeniden "onay bekliyor" durumuna döner.</p>`,
    });
    if (!ok) return;
    const { error } = await sb.rpc('ders_kaydi_onay_kaldir', { p_talep_id: id });
    if (error) return toast(supabaseHata(error), 'hata');
    H.kayitFiltre = 'Bekleyen';
    await kayitlariTazele();
    toast('Onay geri alındı; kayıt yeniden onay bekliyor.');
  }

  async function hatirlat(btn) {
    const o = danisan(+btn.dataset.hatirlat);
    const d = H.kayitDonemi;
    if (!o || !d) return;
    btn.disabled = true;
    const metin = `Merhaba ${o.ad}, ${d.donem} ders kaydını henüz onayıma göndermedin. Son gün ${fmtTarih(d.bitis, { saat: false })}. "Ders Kaydı" sekmesinden seçmeli derslerini ekleyip gönderebilirsin.`;
    const { data, error } = await sb.from('mesajlar').insert({ ogrenci_id: o.id, gonderen: 'danisman', icerik: metin }).select().single();
    if (error) { btn.disabled = false; return toast(supabaseHata(error, 'Hatırlatma gönderilemedi.'), 'hata'); }
    mesajEkle(data);
    H.hatirlatilan.add(o.id);
    btn.innerHTML = '<i class="fa-regular fa-circle-check"></i> Hatırlatıldı';
    toast(`${o.ad} ${trUp(o.soyad)} adlı öğrenciye hatırlatma mesajı gönderildi.`);
  }

  async function kayitlariTazele() {
    try { await kayitTalepleriYukle(); } catch (e) { console.error(e); }
    rozetleriGuncelle();
    if (U.sekme() === 'kayitonay') kayitOnaySayfa();
  }

  // Öğrenci kaydını gönderince / geri çekince (Realtime) liste yenilenir
  let kayitZamanlayici = null;
  const kayitImzasi = () => H.talepler.map((t) => `${t.id}:${t.durum}:${t.akts}`).sort().join('|');
  function kayitTalebiDegisti() {
    clearTimeout(kayitZamanlayici);
    kayitZamanlayici = setTimeout(async () => {
      if (!H.hoca) return;
      const once = kayitImzasi();
      const oncekiBekleyen = new Set(bekleyenKayitlar().map((t) => t.id));
      try { await kayitTalepleriYukle(); } catch { return; }
      if (kayitImzasi() === once) return;
      bekleyenKayitlar().filter((t) => !oncekiBekleyen.has(t.id))
        .forEach((t) => toast(`${t.ogrenci.ad} ${trUp(t.ogrenci.soyad)} ders kaydını onayınıza gönderdi.`));
      rozetleriGuncelle();
      if (U.sekme() === 'kayitonay') kayitOnaySayfa();
      else if (U.sekme() === 'ana') anaSayfa();
    }, 400);
  }

  /* =========================================================
     DANIŞMANLIK (Realtime sohbet)
     ========================================================= */
  const sonMesaj = (id) => { for (let i = H.mesajlar.length - 1; i >= 0; i--) if (H.mesajlar[i].ogrenci_id === id) return H.mesajlar[i]; return null; };

  function danismanlikSayfa() {
    if (!H.danisanlar.length) {
      $('#icerik').innerHTML = `<section class="kart panel"><p class="bos"><i class="fa-solid fa-user-graduate fa-2x"></i><br>Danışmanı olduğunuz öğrenci bulunmuyor.<br><small>Ortak zorunlu dersleri veren öğretim elemanlarına danışman ataması yapılmaz.</small></p></section>`;
      return;
    }
    if (!danisan(H.seciliDanisan)) {
      // en son mesajlaşılan (tercihen okunmamış mesajı olan) öğrenciyi aç
      const sirali = H.danisanlar.slice().sort((a, b) => (sonMesaj(b.id)?.id || 0) - (sonMesaj(a.id)?.id || 0));
      H.seciliDanisan = (sirali.find((o) => okunmamis(o.id)) || sirali[0]).id;
    }
    $('#icerik').innerHTML = `
      <section class="kart danisman-duzen" id="dn-duzen">
        <aside class="dn-liste">
          <div class="dn-liste-ust">
            <b>Danışan Öğrencilerim <span class="soluk">(${H.danisanlar.length})</span></b>
            <div class="girdi ara"><i class="fa-solid fa-magnifying-glass"></i><input id="dn-ara" placeholder="Öğrenci ara…" value="${esc(H.danisanArama)}" aria-label="Danışan ara"></div>
          </div>
          <div class="dn-ogrenciler" id="dn-ogrenciler"></div>
        </aside>
        <div class="dn-sohbet" id="dn-sohbet"></div>
      </section>`;
    $('#dn-ara').addEventListener('input', (e) => { H.danisanArama = e.target.value; listeyiCiz(); });
    listeyiCiz();
    sohbetCiz();
  }

  function listeyiCiz() {
    const kap = $('#dn-ogrenciler');
    if (!kap) return;
    const q = H.danisanArama.trim().toLocaleLowerCase('tr-TR');
    const liste = H.danisanlar
      .filter((o) => !q || `${o.ogrenci_no} ${o.ad} ${o.soyad}`.toLocaleLowerCase('tr-TR').includes(q))
      .sort((a, b) => (sonMesaj(b.id)?.id || 0) - (sonMesaj(a.id)?.id || 0));
    kap.innerHTML = liste.map((o) => {
      const m = sonMesaj(o.id);
      const ok = okunmamis(o.id);
      const t = m ? new Date(m.tarih) : null;
      return `<button class="dn-ogr ${o.id === H.seciliDanisan ? 'aktif' : ''} ${ok ? 'yeni' : ''}" data-danisan="${o.id}">
        <span class="avatar kucuk">${esc(basHarf(o))}</span>
        <span class="dn-bilgi"><b>${esc(adSoyad(o))}</b><small>${m ? (m.gonderen === 'danisman' ? 'Siz: ' : '') + esc(kisalt(m.icerik)) : esc(o.ogrenci_no)}</small></span>
        <span class="dn-sag">${t ? `<time>${t.toDateString() === new Date().toDateString() ? `${pad(t.getHours())}:${pad(t.getMinutes())}` : fmtTarih(m.tarih, { saat: false }).slice(0, 5)}</time>` : ''}
          ${ok ? `<span class="dn-rozet">${ok}</span>` : ''}</span>
      </button>`;
    }).join('') || '<p class="bos kucuk">Eşleşen öğrenci yok.</p>';
  }

  function sohbetCiz() {
    const o = danisan(H.seciliDanisan);
    const kap = $('#dn-sohbet');
    if (!kap || !o) return;
    kap.innerHTML = `
      <div class="sohbet-ust">
        <button class="ikon-btn dn-geri" data-dn-geri aria-label="Öğrenci listesine dön"><i class="fa-solid fa-arrow-left"></i></button>
        <div class="avatar mavi-av">${esc(basHarf(o))}</div>
        <div class="dn-kim"><b>${esc(adSoyad(o))}</b><div class="soluk" style="font-size:13px">${esc(o.ogrenci_no)} · ${esc(o.bolum?.ad || '')} · ${o.sinif}. sınıf</div></div>
        <button class="btn cerceve kucuk" data-danisan-bilgi="${o.id}" style="margin-left:auto"><i class="fa-regular fa-id-card"></i> <span class="dar-gizle">Öğrenci Bilgileri</span></button>
      </div>
      <div class="mesajlar hoca-gorunum" id="dn-mesajlar"></div>
      <div class="sohbet-alt">
        <div class="oneriler">${HAZIR_YANITLAR.map((t) => `<button type="button" data-hazir="${esc(t)}">${esc(t)}</button>`).join('')}</div>
        <form class="gonder-form" id="dn-gonder">
          <input id="dn-girdi" maxlength="1000" placeholder="${esc(o.ad)} adlı öğrenciye yaz…" autocomplete="off" aria-label="Mesaj">
          <button class="btn birincil" type="submit" aria-label="Gönder"><i class="fa-solid fa-paper-plane"></i></button>
        </form>
      </div>`;
    $('#dn-gonder').onsubmit = (e) => { e.preventDefault(); mesajGonder($('#dn-girdi').value); };
    mesajlariCiz();
    okunduIsaretle(o.id);
    listeyiCiz();
  }

  function mesajlariCiz() {
    const kap = $('#dn-mesajlar');
    if (!kap) return;
    const liste = H.mesajlar.filter((m) => m.ogrenci_id === H.seciliDanisan);
    kap.innerHTML = U.mesajlarHtml(liste) || '<p class="bos">Henüz mesaj yok. İlk mesajı siz yazın.</p>';
    kap.scrollTop = kap.scrollHeight;
  }

  function mesajEkle(m) {
    if (H.mesajlar.some((x) => x.id === m.id)) return false;
    H.mesajlar.push(m);
    H.mesajlar.sort((a, b) => new Date(a.tarih) - new Date(b.tarih) || a.id - b.id);
    return true;
  }

  async function mesajGonder(metin) {
    metin = (metin || '').trim();
    if (!metin || !H.seciliDanisan) return;
    const girdi = $('#dn-girdi');
    girdi.value = '';
    const { data, error } = await sb.from('mesajlar')
      .insert({ ogrenci_id: H.seciliDanisan, gonderen: 'danisman', icerik: metin }).select().single();
    if (error) { girdi.value = metin; return toast(supabaseHata(error, 'Mesaj gönderilemedi.'), 'hata'); }
    mesajEkle(data);
    mesajlariCiz();
    okunduIsaretle(H.seciliDanisan);
    listeyiCiz();
    girdi.focus();
  }

  function danisanSec(id) {
    H.seciliDanisan = id;
    $('#dn-duzen')?.classList.add('sohbet-acik');
    sohbetCiz();
    $('#dn-girdi')?.focus({ preventScroll: true });
  }

  function danisanBilgi(id) {
    const o = danisan(id);
    if (!o) return;
    const kayitlar = (o.kayitlar || []).filter((k) => k.ders && k.ders.donem === AKTIF).sort((a, b) => a.ders.kod.localeCompare(b.ders.kod, 'tr'));
    const satirlar = kayitlar.map((k) => {
      let top = 0, ag = 0;
      k.ders.sinavlar.forEach((s) => {
        const n = k.notlar.find((x) => x.sinav_id === s.id);
        if (n) { top += (n.girmedi ? 0 : Number(n.puan)) * s.agirlik; ag += s.agirlik; }
      });
      const ort = ag ? top / ag : null;
      return `<tr><td><b>${esc(k.ders.kod)}</b> <span class="soluk">${esc(k.ders.ad)}</span></td><td>${k.ders.akts}</td>
        <td>${ort == null ? '<span class="soluk">—</span>' : `<b class="${ort < 50 ? 'dusuk' : ''}">${ort.toFixed(2)}</b> <small class="soluk">(%${ag})</small>`}</td>
        <td>${ort == null ? '' : harfRozet(harfNotu(ort), ag === 100 ? '' : ' ?')}</td>
        <td class="${k.devamsizlik >= 10 ? 'dusuk' : ''}">${k.devamsizlik} saat</td></tr>`;
    }).join('');
    const riskli = kayitlar.filter((k) => k.devamsizlik >= 10).length;
    modalAc(`${adSoyad(o)} · ${o.ogrenci_no}`, 'fa-regular fa-id-card', `
      <div class="stat-satir" style="grid-template-columns:repeat(4,1fr)">
        <div class="stat"><small>Sınıf</small><b>${o.sinif}</b></div>
        <div class="stat"><small>Kayıt yılı</small><b>${o.kayit_yili}</b></div>
        <div class="stat"><small>Dönem AKTS</small><b>${kayitlar.reduce((a, k) => a + k.ders.akts, 0)}</b></div>
        <div class="stat"><small>Devamsızlık riski</small><b class="${riskli ? 'dusuk' : 'yuksek'}">${riskli ? riskli + ' ders' : 'Yok'}</b></div>
      </div>
      <ul class="bilgi-liste iki-sutun">
        <li><i class="fa-solid fa-building-columns"></i><div><b>Bölüm</b><br><span class="soluk">${esc(o.bolum?.ad || '—')}</span></div></li>
        <li><i class="fa-regular fa-envelope"></i><div><b>E-posta</b><br><span class="soluk">${esc(o.eposta)}</span></div></li>
        <li><i class="fa-solid fa-mobile-screen"></i><div><b>Telefon</b><br><span class="soluk">${esc(o.telefon || '—')}</span></div></li>
        <li><i class="fa-solid fa-city"></i><div><b>Şehir</b><br><span class="soluk">${esc(o.sehir || '—')}</span></div></li>
      </ul>
      <h4 style="margin:20px 0 6px">${esc(AKTIF)} dersleri</h4>
      <div class="tablo-sar"><table class="tablo">
        <thead><tr><th>Ders</th><th>AKTS</th><th>Anlık Ort.</th><th>Harf</th><th>Devamsızlık</th></tr></thead>
        <tbody>${satirlar || '<tr><td colspan="5" class="soluk">Kayıtlı ders yok.</td></tr>'}</tbody></table></div>
      <p class="soluk" style="font-size:12.5px;margin-bottom:0">"?" işaretli harfler yalnızca ilan edilen sınavlara göre tahminidir.</p>`, { genis: true });
  }

  /* ---------------- ders programı ---------------- */
  function programSayfa() {
    U.programCiz({ dersler: H.dersler, baslik: 'Ders Programım', simdiMetin: 'Şu an dersiniz var:', siradakiMetin: 'Sıradaki dersiniz:' });
  }

  /* =========================================================
     CANLI GÜNCELLEMELER (Supabase Realtime)
     ========================================================= */
  function kanalAc() {
    kanalKapat();
    H.kanal = sb.channel('hoca-' + H.hoca.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mesajlar' }, (p) => {
        const m = p.new;
        const o = danisan(m.ogrenci_id);
        if (!o || !mesajEkle(m)) return;
        const acik = U.sekme() === 'danismanlik' && H.seciliDanisan === m.ogrenci_id;
        if (acik) { mesajlariCiz(); okunduIsaretle(m.ogrenci_id); } else if (m.gonderen === 'ogrenci') toast(`${o.ad} ${trUp(o.soyad)}: yeni mesaj`);
        if (U.sekme() === 'danismanlik') listeyiCiz();
        rozetleriGuncelle();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ders_kayit_talepleri' }, kayitTalebiDegisti)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'duyurular' }, U.duyuruDegisti)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'not_itirazlari' }, async () => {
        try { await itirazlariYukle(); } catch { return; }
        hero();
        if (U.sekme() === 'itirazlar') itirazlarSayfa();
        else if (U.sekme() === 'ana') anaSayfa();
        toast('Derslerinizden birine yeni bir not itirazı geldi.');
      })
      .subscribe();
  }
  function kanalKapat() {
    if (H.kanal) { sb.removeChannel(H.kanal); H.kanal = null; }
  }

  function temizle() {
    kanalKapat();
    clearTimeout(kayitZamanlayici);
    Object.assign(H, { hoca: null, dersler: [], danisanlar: [], itirazlar: [], mesajlar: [], seciliDers: null, seciliDanisan: null, arama: '', danisanArama: '', itirazFiltre: 'Bekleyen',
      kayitDonemi: null, talepler: [], mufredat: new Map(), kayitFiltre: 'Bekleyen' });
    H.hatirlatilan.clear();
    H.degisiklik.clear();
    H.sonKaydedilen.clear();
  }

  /* ---------------- olaylar ---------------- */
  function tikla(e) {
    const t = e.target;
    const ds = t.closest('[data-ders-sec]');
    if (ds) { dersSec(+ds.dataset.dersSec); return true; }
    const ng = t.closest('[data-not-gir]');
    if (ng) { dersSec(+ng.dataset.notGir, true); return true; }
    const f = t.closest('[data-itiraz-filtre]');
    if (f) { H.itirazFiltre = f.dataset.itirazFiltre; itirazlarSayfa(); U.animasyonlar($('#icerik')); return true; }
    const kr = t.closest('[data-karar]');
    if (kr) { karar(kr); return true; }
    const kf = t.closest('[data-kayit-filtre]');
    if (kf) { H.kayitFiltre = kf.dataset.kayitFiltre; kayitOnaySayfa(); U.animasyonlar($('#icerik')); return true; }
    const kk = t.closest('[data-kayit-karar]');
    if (kk) { kayitKarar(kk); return true; }
    const kg = t.closest('[data-kayit-geri-al]');
    if (kg) { kayitOnayKaldir(+kg.dataset.kayitGeriAl); return true; }
    const ht = t.closest('[data-hatirlat]');
    if (ht) { hatirlat(ht); return true; }
    const dn = t.closest('[data-danisan]');
    if (dn) { danisanSec(+dn.dataset.danisan); return true; }
    if (t.closest('[data-dn-geri]')) { $('#dn-duzen')?.classList.remove('sohbet-acik'); return true; }
    const bilgi = t.closest('[data-danisan-bilgi]');
    if (bilgi) { danisanBilgi(+bilgi.dataset.danisanBilgi); return true; }
    const hz = t.closest('[data-hazir]');
    if (hz) { const g = $('#dn-girdi'); if (g) { g.value = hz.dataset.hazir; g.focus(); } return true; }
    const sl = t.closest('[data-sinif-listesi]');
    if (sl) { const d = H.dersler.find((x) => x.id === +sl.dataset.sinifListesi); if (d) csv(d); return true; }
    return false;
  }

  function tus(e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && U.sekme() === 'notgiris') {
      e.preventDefault();
      kaydet();
      return true;
    }
    return false;
  }

  const islemler = {
    ofis() {
      const h = H.hoca;
      modalAc('Ofis ve İletişim', 'fa-regular fa-id-badge', `
        <ul class="bilgi-liste">
          <li><i class="fa-solid fa-user-tie"></i><div><b>${esc(h.unvan)} ${esc(h.ad)} ${esc(trUp(h.soyad))}</b><br><span class="soluk">${esc(h.bolum?.ad || 'Ortak Zorunlu Dersler')}${h.bolum?.fakulte ? ' · ' + esc(h.bolum.fakulte) : ''}</span></div></li>
          <li><i class="fa-solid fa-door-open"></i><div><b>Ofis</b><br><span class="soluk">${esc(h.ofis || '—')}</span></div></li>
          <li><i class="fa-regular fa-envelope"></i><div><b>Kurumsal e-posta</b><br><span class="soluk">${esc(h.eposta)}</span></div></li>
          <li><i class="fa-regular fa-clock"></i><div><b>Ofis saatleri</b><br><span class="soluk">Salı 14:00–16:00 (öğrencilere otomatik yanıtta bildirilir)</span></div></li>
        </ul>`);
    },
    sinifListesi() {
      modalAc('Sınıf Listesi', 'fa-solid fa-list-ol', `
        <p class="soluk" style="margin-top:0">Ders seçin; öğrenci listesi ve kayıtlı notlar Excel'de açılabilen CSV dosyası olarak iner.</p>
        <div class="mini-liste">${H.dersler.map((d) => `
          <button class="mini-satir" data-sinif-listesi="${d.id}">
            <span class="saat-kutu">${esc(d.kod)}</span>
            <span class="ms-metin"><b>${esc(d.ad)}</b><small>${d.kayitlar.length} öğrenci</small></span>
            <i class="fa-solid fa-download soluk"></i>
          </button>`).join('')}</div>`);
    },
  };

  const kisayollar = `
    <li><kbd>1</kbd>–<kbd>7</kbd><div>Sekmeler arasında geçiş</div></li>
    <li><kbd>Enter</kbd> <kbd>↑</kbd> <kbd>↓</kbd><div>Not girişinde hücreler arası geçiş</div></li>
    <li><kbd>Esc</kbd><div>Hücreyi kayıtlı notuna döndür / pencereyi kapat</div></li>
    <li><kbd>Ctrl</kbd>+<kbd>S</kbd><div>Notları kaydet</div></li>
    <li><kbd>M</kbd><div>Yemek menüsü</div></li>
    <li><kbd>?</kbd><div>Bu pencere</div></li>`;

  return {
    SEKMELER, sistemAdi: 'Akademik Bilgi Sistemi', sohbetSekmesi: 'danismanlik',
    sayfalar: { ana: anaSayfa, notgiris: notGirisSayfa, itirazlar: itirazlarSayfa, danismanlik: danismanlikSayfa, kayitonay: kayitOnaySayfa, duyurular: () => U.duyurularSayfa(), program: programSayfa },
    yukle, hero, kanalAc, temizle, tikla, tus, islemler, kisayollar,
    kaydedilmemis: () => H.degisiklik.size > 0,
    degisiklikVarsaSor,
    eposta: () => H.hoca?.eposta || '',
    hocaId: () => H.hoca?.id ?? null,
    duyuruDersleri: () => H.dersler.map((d) => ({ id: d.id, kod: d.kod, ad: d.ad })),
  };
};
