# BANÜ Bilgi Sistemi (UBYS benzeri) — Supabase

Bandırma Onyedi Eylül Üniversitesi temalı öğrenci ve öğretim üyesi bilgi sistemi.
**50 hayali öğrenci** derslerini, notlarını, ders programını görür ve danışmanıyla yazışır; **19 hayali öğretim üyesi** not girer, itirazları sonuçlandırır ve danışmanı olduğu öğrencilerle mesajlaşır.
Veritabanı, kimlik doğrulama, API ve canlı güncellemeler tamamen **Supabase** üzerinde çalışır.

> Ödev / demo projesidir. Gerçek BANÜ sistemi değildir; tüm kişiler ve notlar hayalidir.

Canlı adres: https://banu-ubys.vercel.app

---

## Çalıştırma

İnternet bağlantısı gerekir (Supabase, ikonlar ve yazı tipleri CDN'den gelir).

- **En kolay yol:** `index.html` dosyasına çift tıkla.
- **Yerel sunucu ile:** klasörde şunu çalıştır, sonra tarayıcıda `http://localhost:5173` adresini aç:

```powershell
python -m http.server 5173
```

## Giriş bilgileri (demo)

Giriş ekranının üstündeki düğmeyle **Öğrenci** ya da **Öğretim Üyesi** girişi seçilir.

### Öğrenci

| Alan | Değer |
|---|---|
| E-posta | `<öğrenci no>@ogr.bandirma.edu.tr` (sadece öğrenci numarası da yazılabilir) |
| Şifre | `Banu.2026` (50 hesabın hepsinde aynı) |

| Bölüm | Numaralar |
|---|---|
| Bilgisayar Mühendisliği | 202601001 – 202601010 |
| Deniz Ulaştırma İşletme Müh. | 202602001 – 202602010 |
| Sosyal Hizmet | 202603001 – 202603010 |
| İşletme | 202604001 – 202604010 |
| Yönetim Bilişim Sistemleri | 202605001 – 202605010 |

Öğrencilerin hepsi 2026-2027 Güz döneminde başlamış **1. sınıf** öğrencileridir (kayıt yılı 2026).

### Öğretim üyesi

| Alan | Değer |
|---|---|
| E-posta | `ad.soyad@bandirma.edu.tr` (sadece `ad.soyad` da yazılabilir; Türkçe harfler otomatik çevrilir) |
| Şifre | `Hoca.2026` (19 hesabın hepsinde aynı) |

| Öğretim üyesi | Kullanıcı adı | Bu dönemki dersleri | Danışmanı olduğu öğrenci |
|---|---|---|---|
| Prof. Dr. Selim KARAKAYA | `selim.karakaya` | BIL101, BIL103 | 3 |
| Doç. Dr. Elif ÖZTÜRK | `elif.ozturk` | MAT101 | 3 |
| Dr. Öğr. Üyesi Murat AKSOY | `murat.aksoy` | FIZ101 | 3 |
| Doç. Dr. Levent YALÇIN | `levent.yalcin` | DUI101, DUI107 | 4 |
| Dr. Öğr. Üyesi Burcu ERDEM | `burcu.erdem` | DUI103 | 3 |
| Öğr. Gör. Kaan ÇAKIR | `kaan.cakir` | DUI105 | 3 |
| Prof. Dr. Ayşe GÜNDOĞDU | `ayse.gundogdu` | SHB101, SHB107 | 4 |
| Dr. Öğr. Üyesi Zeynep ARSLAN | `zeynep.arslan` | SHB103 | 3 |
| Dr. Öğr. Üyesi Emre TÜRKMEN | `emre.turkmen` | SHB105 | 3 |
| Doç. Dr. Serkan POLAT | `serkan.polat` | ISL101, ISL107, YBS1105 | 4 |
| Dr. Öğr. Üyesi Gizem KORKMAZ | `gizem.korkmaz` | ISL103 | 3 |
| Dr. Öğr. Üyesi Onur ŞİMŞEK | `onur.simsek` | ISL105 | 3 |
| Öğr. Gör. Dr. Mehmet KAYA | `mehmet.kaya` | AIT1101, ATA101 | – |
| Öğr. Gör. Selin DEMİRCİ | `selin.demirci` | TDI1101, TDİ101 | – |
| Doç. Dr. Deniz AYDEMİR | `deniz.aydemir` | KAR1101, YBS1103 | 4 |
| Dr. Öğr. Üyesi Cem YAVUZ | `cem.yavuz` | YBS1101, YBS1111 | 3 |
| Dr. Öğr. Üyesi Ebru KILIÇ | `ebru.kilic` | YBS1102 | 3 |
| Prof. Dr. Nilgün SEZER | `nilgun.sezer` | YBS1104 | – |
| Öğr. Gör. Merve ACAR | `merve.acar` | YDI1101 | – |

Sunum için iyi bir örnek: `deniz.aydemir` (YBS, bekleyen itiraz ve okunmamış öğrenci mesajı var) ya da `selim.karakaya`.

Yönetim Bilişim Sistemleri (Ömer Seyfettin Uygulamalı Bilimler Fakültesi) 1. sınıf güz dersleri, gerçek ders planındaki kod, kredi ve AKTS değerleriyle girilmiştir (toplam 30 AKTS): YBS1101 Bilgisayar Programlamaya Giriş, YBS1102 Matematik I, YBS1103 Yönetim Bilişim Sistemlerine Giriş, YBS1104 Davranış Bilimleri, YBS1105 Genel İşletme, YBS1111 Bilgisayar Donanımı, TDI1101 Türk Dili I, YDI1101 Yabancı Dil I (İngilizce), KAR1101 Kariyer Planlama (uzaktan), AIT1101 Atatürk İlkeleri ve İnkılap Tarihi I. Ders saatleri de gerçek programa göre girilmiştir; öğretim üyesi adları ise hayalidir.

Bir kullanıcı "Parola Değiştir" ekranından şifresini değiştirirse, o hesapta artık yeni şifre geçerli olur.

**Şifremi unuttum:** Giriş ekranındaki bağlantı önce yöntemi sorar: **E-posta** ya da **SMS**. SMS'te öğrenci kayıtlı cep telefonunu yazar, gelen 6 haneli kodu girer ve ardından yeni şifresini belirler. Kod 60 saniye sonra yeniden istenebilir. Öğrenci telefonları Supabase Auth'taki telefon alanıyla eşlenmiştir. Öğrenci "İletişim Güncelle" ile numarasını değiştirirse bu alan da otomatik güncellenir. Öğretim üyesi hesaplarında telefon kaydı yoktur, bu yüzden onlara yalnızca e-posta seçeneği açıktır. SMS'in gerçekten gönderilmesi için Supabase panelinde **Authentication → Sign In / Providers → Phone** açılmalı ve bir SMS sağlayıcısı (Twilio, MessageBird, Vonage veya Textlocal; ücretli) bağlanmalıdır. Sağlayıcı bağlı değilse ekranda "SMS servisi şu an kullanılamıyor" uyarısı çıkar.

E-posta yönteminde yazılan adrese Supabase Auth üzerinden şifre yenileme e-postası gönderilir. Hesabın var olup olmadığı belli edilmez. E-postadaki bağlantıyla siteye dönülünce "Yeni Şifre Belirle" penceresi açılır, şifre kaydedilince panel açılır. Süresi dolmuş bağlantıda uyarı gösterilir. Demo hesapların e-posta adresleri hayali olduğu için onlara posta gitmez. Akışı denemek için gerçek bir adresle hesap gerekir. Ayrıca Supabase panelinde **Authentication → URL Configuration** altında *Site URL* `https://banu-ubys.vercel.app` olmalı ve *Redirect URLs* listesine `https://banu-ubys.vercel.app/**` eklenmelidir. Supabase'in yerleşik e-posta servisi saatte yalnızca birkaç e-posta gönderir.

---

## Özellikler

**Tasarım**
- Giriş ekranında ve hoş geldin alanında **BANÜ kampüsü görseli** (`img/kampus.webp`).
- Bandırma için **canlı hava durumu** (Open-Meteo, 15 dakikada bir yenilenir). Kampüs görseli havaya göre değişir: karda kar yağar, yağmurda yağmur yağar, siste kampüs puslanır.
- Hava rozetine tıklayınca **önizleme** modları sırayla gelir (canlı → kar → yağmur → açık).
- Animasyonlar: kartların sırayla belirmesi, sayıların sayarak artması, çubuk ve histogram dolumu, yumuşak sekme / pencere / bildirim geçişleri. İşletim sisteminde "hareketi azalt" açıksa animasyonlar kapanır.
- Tarayıcının geri / ileri düğmeleri sekmeler arasında gezer; sekme adresi URL'de tutulur (`#notdurum` gibi).
- Mobil uyumlu; yazdırma görünümü vardır.

**Öğrenci ekranları**
| Ekran | Açıklama |
|---|---|
| Ana Sayfa / Derslerim | Ders kartları: sınav türü ve ağırlığı, not, sınıf ortalaması, ilan ve sınav tarihi, devamsızlık çubuğu, anlık ortalama |
| Sınav analizi | Nota tıklayınca: sınıf dağılımı (histogram, "Sen" işaretli), en düşük ve en yüksek not, "senden düşük alanların oranı" |
| Not Durum | Dönemin tüm notları, tahmini harf, durum (İyi gidiyor / Sınırda / Riskli), tüm sınav analizleri |
| **Hedef Hesaplayıcı** | "Finalden kaç almalıyım?" Her harf notu için gereken puan; kaydırıcılarla dönem ortalaması ve GNO tahmini |
| Ders Programı | Haftalık takvim, "şu an derstesin" ve "sıradaki ders" kutusu, şimdiki saat çizgisi |
| Transkript | Dönem dönem harf notları, DNO, GNO, kazanılan AKTS; yazdır / PDF |
| Sohbet | Danışmanla **Supabase Realtime** üzerinden canlı sohbet |
| Not İtiraz | Nota itiraz gönderme, durumunu ve öğretim üyesinin yanıtını takip |
| Canlı not güncellemesi | Öğretim üyesi not girince öğrencinin ekranı kendiliğinden yenilenir ve bildirim çıkar |
| **Ders Kaydı** | Güz dönemi kaydı bittiği için şu an **"Ders kaydı sona erdi"** kartı görünür: Bahar kayıtlarının tarihi (1–12 Şubat 2027) ve kaç gün kaldığı yazar, altında Güz döneminin onaylı kaydı durur. Kayıt dönemi açılınca 2026-2027 Bahar dönemi ders seçimi yapılır. Zorunlu dersler kilitli gelir, seçmeliler eklenir. Canlı AKTS çubuğu (30–35 AKTS), saat çakışması ve kontenjan uyarıları, haftalık görünüm. Seçimler taslak olarak otomatik kaydedilir; hazır olunca **danışman onayına gönderilir**, gerekirse onaydan geri çekilir. Danışman onaylayınca ya da düzeltme isteyince ekran canlı güncellenir. Altında yürüyen dönemin onaylı kaydı durur |
| Diğer | Duyurular, İletişim Güncelle, Parola Değiştir, Yemek Menüsü, Kart Para Yükleme (demo), Kütüphane, Wi-Fi, Öğrenci Belgesi |

**Öğretim üyesi ekranları**
| Ekran | Açıklama |
|---|---|
| Ana Sayfa | Verdiği dersler: her sınavın ilan durumu, ortalaması ve kaç öğrencinin notunun girildiği; bekleyen itirazlar; bugünkü dersleri |
| **Not Girişi** | Öğrenci × sınav tablosu. Notu yazınca satır ortalaması, harf notu, sınıf ortalaması ve not dağılımı anında güncellenir. `GM` = girmedi, kutuyu boşaltmak notu siler. `Enter` / ok tuşlarıyla hücreler arası gezinme, `Esc` hücreyi geri alır, `Ctrl+S` kaydeder. Kaydetmeden önce özet onayı; kaydedilmemiş değişiklik varken sekme değiştirme ya da sayfadan çıkma uyarısı. Öğrenci arama, CSV indirme, yazdırma |
| **İtirazlar** | Bekleyen / sonuçlanan itirazlar. Kabul ederken yeni not yazılırsa öğrencinin notu da güncellenir; yanıt öğrenciye gösterilir |
| **Danışmanlık** | Danışmanı olduğu öğrencilerle canlı sohbet, okunmamış mesaj sayacı, hazır yanıtlar, öğrencinin iletişim bilgileri ve ders bazında anlık ortalama / devamsızlık özeti |
| **Kayıt Onay** | Danışanların ders kayıtları: Bekleyen / Onaylanan / Geri Gönderilen / Göndermeyen. Her kayıtta dersler, AKTS ve saat çakışması kontrolü. **Onayla** ya da notla **Düzeltmeye Gönder**; onayı geri alma. Karar öğrenciye sohbetten otomatik bildirilir. Kaydını göndermeyen öğrenciye tek tıkla hatırlatma. Yeni gönderimler canlı bildirim ve sekme rozetiyle gelir |
| **Duyurular** | Öğretim üyesi **Duyuru Yayınla** ile tüm öğrencilere ya da yalnızca kendi dersinin öğrencilerine duyuru yazar (kategori, başlık, içerik). Kendi duyurularını silebilir. Yeni duyuru öğrencilere sayfa yenilemeden, bildirimle gelir |
| Ders Programı | Haftalık ders programı |
| Sınıf Listesi | Dersin öğrenci listesini ve notlarını CSV olarak indirme |

---

## Supabase yapısı

Proje: **banu-ubys** (`https://xuksvjqcnofgbmvqtfrr.supabase.co`). Migration'lar Supabase panelinde **Database → Migrations** altında görülebilir.

### Tablolar (`public`)
| Tablo | İçerik | Kayıt sayısı |
|---|---|---|
| `bolumler` | 5 bölüm ve fakülteleri (YBS dahil) | 5 |
| `ogretim_uyeleri` | Öğretim üyeleri ve danışmanlar (`auth_id` ile Supabase Auth'a bağlı) | 19 |
| `ogrenciler` | Öğrenciler (`auth_id` ile Supabase Auth'a bağlı) | 50 |
| `dersler` | 1. sınıf güz dersleri ve bahar dönemi açılan dersler: kredi, AKTS, öğretim türü (uzaktan / yüz yüze), seçmeliler için kontenjan | 28 + 45 |
| `ders_saatleri` | Derslerin haftalık oturumları (bir ders haftada birden fazla saatte olabilir) | 79 |
| `kayitlar` | Öğrenci–ders kaydı ve devamsızlık | 300 |
| `sinavlar` | Ara sınav, kısa sınav, final: ağırlık, sınav ve ilan tarihi | 66 |
| `notlar` | Sınav notları (GM = girmedi) | 520 |
| `not_itirazlari` | İtirazlar; öğretim üyesinin yanıtı ve sonuç tarihi | – |
| `mesajlar` | Danışman sohbeti | – |
| `bakiyeler` | Her öğrencinin güncel kampüs kart bakiyesi | 50 |
| `kart_hareketleri` | Kart hareket geçmişi (tutar, açıklama, işlem sonrası kalan bakiye) | – |
| `yemek_menusu` | BANÜ'nün gerçek Aralık 2026 menüsü: günde 6 kalem ve kalorileri (`yemekler` jsonb), toplam kalori, öğün ücreti (55 ₺) | 23 |
| `duyurular` | Duyurular | 9 |
| `kayit_donemleri` | Ders kayıt dönemi: tarih aralığı, en az / en çok AKTS (2026-2027 Bahar: 1–12 Şubat 2027, 30–35 AKTS) | 1 |
| `mufredat` | Bölüm müfredatı: hangi bölüm hangi dersi zorunlu / seçmeli alır | 51 |
| `ders_kayit_talepleri` | Öğrencinin dönemlik ders kaydı: Taslak → Onay Bekliyor → Onaylandı / Reddedildi, danışman notu, tarihler | – |
| `ders_kayit_secimleri` | Kayıt talebindeki dersler | – |

Kullanıcının rolü Supabase Auth'ta `app_metadata.rol` alanında tutulur (`ogrenci` / `hoca`). Bu alanı kullanıcı kendisi değiştiremez.

Öğrenciler ilk dönemlerinde olduğu için henüz tamamlanmış dersleri ve GNO'ları yoktur. Ara sınavlar ilan edilmiş, kısa sınavların bir kısmı ilan edilmiş, finaller Ocak 2027'de yapılacaktır.

Önceki veriler (2. sınıf, 2025 girişli 50 öğrenci) API'ye kapalı `yedek_2025_giris` şemasında yedek olarak durur.

### API (RPC fonksiyonları)
Öğrenci için (yalnızca kendi verisini döndürür):
- `transkriptim()`: ders ders ortalama, harf ve katsayı
- `benim_siralamam()`: GNO, kazanılan AKTS, bölüm sıralaması
- `ders_istatistikleri()`: sınıf ortalaması, en düşük / en yüksek not, yüzdelik dilim, 10'luk dağılım
- `iletisim_guncelle(p_telefon, p_sehir)`
- `ders_kaydi_kaydet(p_dersler smallint[], p_gonder boolean)`: ders seçimini taslak kaydeder ya da danışman onayına gönderir. Kayıt döneminin açık olduğunu, derslerin öğrencinin bölüm müfredatında olduğunu ve zorunlu derslerin bırakılmadığını; gönderirken ayrıca AKTS aralığını, saat çakışmasını ve kontenjanı kontrol eder
- `ders_kaydi_geri_cek()`: onay bekleyen kaydı taslağa döndürür
- `ders_dolulugu(p_donem)`: derslerin dolu kontenjanı (onay bekleyen + onaylı kayıtlar yer tutar)

Öğretim üyesi için:
- `notlari_kaydet(p_notlar jsonb)`: toplu not girişi / düzeltme / silme. Her not için dersin o öğretim üyesine ait olduğunu ve notun 0–100 arasında olduğunu kontrol eder. Bir sınava ilk not girildiğinde sınav **ilan edilmiş** sayılır.
- `itiraz_sonuclandir(p_itiraz_id, p_kabul, p_yanit, p_yeni_puan)`: itirazı kabul / ret eder, istenirse notu günceller.
- `ders_kaydi_karar(p_talep_id, p_onay, p_not)`: danışmanı olduğu öğrencinin onay bekleyen kaydını onaylar ya da (not yazmak zorunlu) düzeltmeye gönderir; öğrenciye sohbetten bilgi mesajı düşer.
- `ders_kaydi_onay_kaldir(p_talep_id)`: onaylı kaydı yeniden "onay bekliyor" durumuna alır.

Tablolara ayrıca `supabase-js` ile doğrudan REST üzerinden erişilir (ör. `from('kayitlar').select('..., ders:dersler(..., sinavlar(*)), notlar(*)')`).

### Kampüs kart bakiyesi

Herkesin bakiyesini görmek için Supabase panelinde **Table Editor → `bakiye_tablosu`** görünümünü aç: öğrenci no, ad soyad, bölüm, bakiye, son işlem. (Ham veriler `bakiyeler` tablosundadır.)

Bakiye değiştirmek için **SQL Editor**'de:

```sql
select bakiye_yukselt(250, '202601001');                       -- 250 ₺ yükle
select bakiye_eksilt(55, '202601001', 'Yemekhane - Öğle yemeği'); -- 55 ₺ düş (açıklama isteğe bağlı)
```

- İki fonksiyon da yeni bakiyeyi döndürür ve işlemi `kart_hareketleri` tablosuna kaydeder.
- Yetersiz bakiyede `bakiye_eksilt` hata verir; bakiye hiçbir zaman eksiye düşmez.
- `bakiyeler` tablosunda bakiyeyi elle düzenlersen fark otomatik olarak "Yönetici düzeltmesi" diye geçmişe yazılır.
- Öğrenci uygulamadan yalnızca kendi kartına 10–1000 ₺ yükleyebilir (`bakiye_yukselt(p_tutar)`), başkasının bakiyesini göremez ve değiştiremez.
- Bakiye değişince öğrencinin ekranı canlı güncellenir.

Realtime: `bakiyeler`, `mesajlar`, `notlar`, `not_itirazlari` ve `ders_kayit_talepleri` tablolarındaki değişiklikler ekranlara canlı yansır.

### Ders kaydı (demo verisi)
- Bahar kayıt dönemi 1–12 Şubat 2027'dir; o tarihe kadar öğrenci ve danışman ekranlarında "Ders kaydı sona erdi" yazar ve kayıt yapılamaz. Akışı bugün denemek için SQL Editor'de dönemi açın: `update kayit_donemleri set baslangic = now() where donem = '2026-2027 Bahar';` (geri almak için: `update kayit_donemleri set baslangic = '2027-02-01 09:00+03' where donem = '2026-2027 Bahar';`).
- Her bölümün bahar müfredatında zorunlu dersler toplam 26 AKTS, 4 seçmeli ders (4'er AKTS) vardır; dönem yükü 30–35 AKTS olmalıdır.
- Seçmelilerden birinin kontenjanı doludur, birinde son 1 yer kalmıştır, biri de zorunlu bir dersle aynı saattedir (çakışma kontrolünü denemek için).
- Her bölümün 002–007 numaralı öğrencileri kaydını göndermiş (bir kısmı onaylı), 008 taslakta, 010'un kaydı danışmanı tarafından düzeltmeye gönderilmiştir. **001 ve 009 numaralı öğrencilerin kaydı boştur**; akışı baştan denemek için örneğin `202601001` (danışmanı Prof. Dr. Selim KARAKAYA) ile girilebilir.
- Bir öğrencinin kaydını sıfırlamak için SQL Editor'de: `delete from ders_kayit_talepleri where ogrenci_id = (select id from ogrenciler where ogrenci_no = '202601001');`

### Güvenlik
- Tüm tablolarda **RLS (Row Level Security)** açıktır.
- Öğrenci yalnızca kendi kaydını, notlarını, mesajlarını ve kart hareketlerini görür; not değiştiremez, başkası adına mesaj yazamaz.
- Öğretim üyesi yalnızca **kendi derslerindeki** ve **danışmanı olduğu** öğrencileri görür. Notları tabloya doğrudan yazamaz; yalnızca `notlari_kaydet` fonksiyonuyla ve sadece kendi derslerinin sınavlarına not girebilir. Yalnızca kendi derslerine gelen itirazları sonuçlandırabilir, yalnızca danışmanı olduğu öğrencilere mesaj yazabilir.
- Ders kayıt tablolarına kimse doğrudan yazamaz. Öğrenci yalnızca kendi kaydını görür ve fonksiyonlarla değiştirir; danışman yalnızca kendi danışanlarının kayıtlarını görür ve onaylar. Kontenjan, aynı anda gönderen öğrenciler için satır kilidiyle korunur.
- Duyuruyu yalnızca öğretim üyeleri yayınlar. Yazar, tarih ve renk sunucuda belirlenir. Bir hoca yalnızca kendi dersine duyuru yazabilir ve yalnızca kendi duyurusunu silebilir. Derse özel duyuruyu yalnızca o dersin öğrencileri ve hocası görür. Düzenleme yetkisi yoktur.
- Sınıf ortalamaları öğrenciye başkalarının notları gösterilmeden yalnızca toplu istatistik olarak döner.
- Tarayıcıdaki `publishable` anahtar herkese açık olacak şekilde tasarlanmıştır; verileri koruyan şey RLS kurallarıdır.
- Not: Supabase güvenlik danışmanı "Leaked Password Protection" özelliğinin kapalı olduğunu bildiriyor. İstenirse panelde **Authentication → Settings** altından açılabilir (bu özellik ücretli planlarda bulunabilir).

### Harf notu tablosu
AA 90+ · BA 85+ · BB 80+ · CB 75+ · CC 65+ · DC 58+ · DD 50+ · FD 40+ · FF 0+
Ağırlıklar: Ara Sınav %30, Kısa Sınav %20, Final %50.

---

## Dosyalar
```
index.html          giriş ekranı + panel iskeleti (öğrenci ve öğretim üyesi aynı iskeleti kullanır)
css/style.css       tüm stiller ve animasyonlar
js/config.js        Supabase adresi ve publishable anahtar
js/art.js           logo ve kampüs görseli yardımcıları
js/app.js           ortak uygulama mantığı ve öğrenci paneli (Auth, sorgular, RPC, Realtime)
js/hoca.js          öğretim üyesi paneli (not girişi, itirazlar, danışmanlık)
img/banu-logo.webp  üniversite logosu (10 KB)
img/favicon.png     sekme ikonu
img/kampus.webp     kampüs görseli
```
