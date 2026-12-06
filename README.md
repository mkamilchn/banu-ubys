# BANÜ Öğrenci Bilgi Sistemi (UBYS benzeri) — Supabase

Bandırma Onyedi Eylül Üniversitesi temalı, **50 hayali öğrencinin** ders, sınav notu, ders programı ve danışman sohbetini gösteren öğrenci bilgi sistemi.
Veritabanı, kimlik doğrulama, API ve canlı sohbet tamamen **Supabase** üzerinde çalışır.

> Ödev / demo projesidir. Gerçek BANÜ sistemi değildir; tüm kişiler ve notlar hayalidir.

---

## Çalıştırma

İnternet bağlantısı gerekir (Supabase, ikonlar ve yazı tipleri CDN'den gelir).

- **En kolay yol:** `index.html` dosyasına çift tıkla.
- **Yerel sunucu ile:** klasörde şunu çalıştır, sonra tarayıcıda `http://localhost:5173` adresini aç:

```powershell
python -m http.server 5173
```

## Giriş bilgileri (demo)

| Alan | Değer |
|---|---|
| E-posta | `<öğrenci no>@ogr.bandirma.edu.tr` (sadece öğrenci numarası da yazılabilir) |
| Şifre | `Banu.2026` (50 hesabın hepsinde aynı) |

Örnek öğrenci numaraları:

| Bölüm | Numaralar |
|---|---|
| Bilgisayar Mühendisliği | 202601001 – 202601010 |
| Deniz Ulaştırma İşletme Müh. | 202602001 – 202602010 |
| Sosyal Hizmet | 202603001 – 202603010 |
| İşletme | 202604001 – 202604010 |
| Yönetim Bilişim Sistemleri | 202605001 – 202605010 |

Öğrencilerin hepsi 2026-2027 Güz döneminde başlamış **1. sınıf** öğrencileridir (kayıt yılı 2026).

Yönetim Bilişim Sistemleri (Ömer Seyfettin Uygulamalı Bilimler Fakültesi) 1. sınıf güz dersleri, gerçek ders planındaki kod, kredi ve AKTS değerleriyle girilmiştir (toplam 30 AKTS): YBS1101 Bilgisayar Programlamaya Giriş, YBS1102 Matematik I, YBS1103 Yönetim Bilişim Sistemlerine Giriş, YBS1104 Davranış Bilimleri, YBS1105 Genel İşletme, YBS1111 Bilgisayar Donanımı, TDI1101 Türk Dili I, YDI1101 Yabancı Dil I (İngilizce), KAR1101 Kariyer Planlama, AIT1101 Atatürk İlkeleri ve İnkılap Tarihi I. Ders saatleri de gerçek programa göre girilmiştir; öğretim üyesi adları ise hayalidir.

Bir öğrenci "Parola Değiştir" ekranından şifresini değiştirirse, o hesapta artık yeni şifre geçerli olur.

---

## Özellikler

**Tasarım (verilen şablonun BANÜ uyarlaması)**
- Giriş ekranında ve hoş geldin alanında **BANÜ kampüsü illüstrasyonu** (`img/kampus.webp`).
- Bandırma için **canlı hava durumu** (Open-Meteo, 15 dakikada bir yenilenir). Kampüs görseli havaya göre değişir: karda gökyüzü griler, yer beyazlar ve kar yağar; yağmurda renkler solar ve yağmur yağar; siste kampüs puslanır. Akşam olunca görsel kararmaz, sadece hava rozetindeki ikon aya döner.
- Hava rozetine tıklayınca **önizleme** modları sırayla gelir (canlı → kar → yağmur → açık); sunumda kar efektini göstermek için kar yağmasını beklemene gerek yok.
- Üniversitenin logosu `img/banu-logo.png` dosyasından yüklenir. Dosya yoksa yerine basit bir SVG amblem çizilir.

**Öğrenci işlemleri**
| Ekran | Açıklama |
|---|---|
| Ana Sayfa / Derslerim | Dönem seçimi, ders kartları: sınav türü ve ağırlığı, not, sınıf ortalaması, ilan ve sınav tarihi, devamsızlık çubuğu, anlık ortalama |
| Sınav analizi | Nota tıklayınca: sınıf dağılımı (histogram, "Sen" işaretli), en düşük ve en yüksek not, "senden düşük alanların oranı" |
| Not Durum | Dönemin tüm notları, tahmini harf, durum (İyi gidiyor / Sınırda / Riskli), tüm sınav analizleri |
| **Hedef Hesaplayıcı** | "Finalden kaç almalıyım?" Her harf notu için gereken puan; kaydırıcılarla dönem ortalaması ve **GNO tahmini** |
| Ders Programı | Haftalık takvim, "şu an derstesin" ve "sıradaki ders" kutusu, şimdiki saat çizgisi |
| Transkript | Dönem dönem harf notları, DNO, GNO, kazanılan AKTS, bölüm sıralaması; yazdır / PDF |
| Sohbet | Danışmanla **Supabase Realtime** üzerinden canlı sohbet; anahtar kelimeye göre otomatik danışman yanıtı (veritabanı tetikleyicisi) |
| Duyurular | Kategori filtresi, açılır içerik |
| Kayıt Onay / Ders Seçme | Onaylı ders listesi, toplam AKTS |
| Not İtiraz | Nota itiraz gönderme ve itiraz durumunu takip |
| İletişim Güncelle, Parola Değiştir | Veritabanı fonksiyonu ve Supabase Auth ile |
| Yemek Menüsü | Haftalık menü (Aralık 2026), kalori bilgisi |
| Kart Para Yükleme | Bakiye, hareket geçmişi, demo yükleme (gerçek ödeme alınmaz) |
| Kütüphane, Wi-Fi, Öğrenci Belgesi | Bilgi ekranları ve yazdırılabilir öğrenci belgesi |
| Klavye kısayolları | `1`–`8` sekmeler, `M` menü, `?` yardım |

---

## Supabase yapısı

Proje: **banu-ubys** (`https://xuksvjqcnofgbmvqtfrr.supabase.co`). Migration'lar Supabase panelinde **Database → Migrations** altında görülebilir.

### Tablolar (`public`)
| Tablo | İçerik | Kayıt sayısı |
|---|---|---|
| `bolumler` | 5 bölüm ve fakülteleri (YBS dahil) | 5 |
| `ogretim_uyeleri` | Öğretim üyeleri ve danışmanlar | 19 |
| `ogrenciler` | Öğrenciler (`auth_id` ile Supabase Auth'a bağlı) | 50 |
| `dersler` | 1. sınıf güz dersleri: kredi, AKTS, öğretim türü (uzaktan / yüz yüze) | 28 |
| `ders_saatleri` | Derslerin haftalık oturumları (bir ders haftada birden fazla saatte olabilir): gün, saat, derslik | 32 |
| `kayitlar` | Öğrenci–ders kaydı ve devamsızlık | 300 |
| `sinavlar` | Ara sınav, kısa sınav, final: ağırlık, sınav ve ilan tarihi | 66 |
| `notlar` | Sınav notları (GM = girmedi) | 520 |
| `duyurular`, `yemek_menusu` | Duyurular, Aralık menüsü | 8 / 23 |
| `mesajlar` | Danışman sohbeti (Realtime açık) | – |
| `not_itirazlari`, `kart_hareketleri` | İtirazlar, kampüs kart hareketleri | – |

Öğrenciler ilk dönemlerinde olduğu için henüz tamamlanmış dersleri ve GNO'ları yoktur. 2026-2027 Güz döneminde ara sınavlar ilan edilmiş, kısa sınavların bir kısmı ilan edilmiş, finaller ise Ocak 2027'de yapılacaktır.

Önceki veriler (2. sınıf, 2025 girişli 50 öğrenci) API'ye kapalı `yedek_2025_giris` şemasında yedek olarak durur.

### API (RPC fonksiyonları)
Hepsi giriş yapmış öğrencinin **yalnızca kendi verisini** döndürür:
- `transkriptim()`: ders ders ortalama, harf ve katsayı
- `benim_siralamam()`: GNO, kazanılan AKTS, bölüm sıralaması
- `ders_istatistikleri()`: sınıf ortalaması, en düşük / en yüksek not, yüzdelik dilim, 10'luk dağılım
- `kart_bakiyem()`, `kart_yukle(p_tutar)`: kampüs kart işlemleri
- `iletisim_guncelle(p_telefon, p_sehir)`

Tablolara ayrıca `supabase-js` ile doğrudan REST üzerinden erişilir (ör. `from('kayitlar').select('..., ders:dersler(..., sinavlar(*)), notlar(*)')`).

### Güvenlik
- Tüm tablolarda **RLS (Row Level Security)** açıktır. Bir öğrenci yalnızca kendi kaydını, notlarını, mesajlarını ve kart hareketlerini görür.
- Öğrenci, danışman adına ya da başka bir öğrenci adına mesaj yazamaz; not değiştiremez.
- Sınıf ortalamaları, başkalarının notları gösterilmeden yalnızca toplu istatistik olarak döner.
- Tarayıcıdaki `publishable` anahtar herkese açık olacak şekilde tasarlanmıştır; verileri koruyan şey RLS kurallarıdır.
- Not: Supabase güvenlik danışmanı "Leaked Password Protection" özelliğinin kapalı olduğunu bildiriyor. İstenirse panelde **Authentication → Settings** altından açılabilir (bu özellik ücretli planlarda bulunabilir).

### Harf notu tablosu
AA 90+ · BA 85+ · BB 80+ · CB 75+ · CC 65+ · DC 58+ · DD 50+ · FD 40+ · FF 0+
Yeni dönem ağırlıkları: Ara Sınav %30, Kısa Sınav %20, Final %50 (geçmiş dönemler: Ara %40, Final %60).

---

## Dosyalar
```
index.html        giriş ekranı + panel iskeleti
js/config.js      Supabase adresi ve publishable anahtar
js/art.js         Kampüs çizimi (SVG) ve logo yükleyici
img/banu-logo.png Üniversite logosu (isteğe bağlı)
img/kampus.webp   Kampüs illüstrasyonu
js/app.js         uygulama mantığı (Auth, sorgular, RPC, Realtime)
```
