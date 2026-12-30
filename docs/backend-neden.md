# Backend: neyi neden yaptık?

## Yapı

```
content/roots/       Kök içerikleri (her kök bir JSON dosyası)
backend/src/
  YdsApp.Domain          Kurallar: kelime ailesi, öğrenme aşamaları. Hiçbir pakete bağlı değil.
  YdsApp.Infrastructure  PostgreSQL, içerik yükleme, ilerleme kaydetme
  YdsApp.Api             HTTP adresleri, giriş kontrolü
backend/tests/       Testler
```

Bağımlılık tek yönlü: `Api → Infrastructure → Domain`. Üç proje var ama sunucuda **tek uygulama** çalışıyor.

## Kararlar

| Ne yaptık? | Neden? | Yapmasaydık |
|---|---|---|
| Öğrenme kuralı `Domain` içinde | Veritabanı olmadan test edilir, FSRS'ye geçerken tek yer değişir | Kural sorguların arasına dağılırdı |
| MediatR, repository, mikroservis yok | EF Core zaten bu işi görüyor; bu boyutta sadece dosya sayısını artırırlar | Basit bir değişiklik için 5 dosya açardık |
| Her cevap ayrı satır, hiç değişmiyor | Kelimenin durumu bu geçmişten hesaplanıyor. Kural değişirse eski veriyle yeniden hesaplarız | Eski ilerlemeyi yeni kurala çeviremezdik |
| Cevap kimliğini telefon üretiyor | İnternet kopup cevap ikinci kez gelirse tanınır | Bir cevap iki kez sayılırdı |
| Durum her seferinde geçmişten hesaplanıyor | Çevrimdışı cevaplar geç ve karışık sırayla gelebilir | Sonuç, geliş sırasına göre değişirdi |
| Kayıtta kullanıcının satırı kilitleniyor | Aynı anda gelen iki paket sıraya girer | Kilidi kaldırıp denedik: istekler hata verdi |
| Doğru/yanlış kararını sunucu veriyor | Değiştirilmiş uygulama sahte sonuç gönderemez | İlerleme verisine güvenemezdik |
| Hatalı cevap reddedilir, kalanlar kaydedilir | Telefondaki kuyruk tıkanmaz | Tek bozuk kayıt tüm ilerlemeyi durdururdu |
| İlerideki tarih "şimdi"ye çekiliyor | Telefon saati yanlış olabilir | Kelime aylarca tekrara gelmeyebilirdi |
| JWT yerine rastgele token | Hesap silinince ya da telefon kaybolunca erişim hemen biter | JWT süresi dolana kadar çalışırdı |
| Token'ın yalnızca özeti saklanıyor | Veritabanı sızsa bile hesaplara girilemez | Sızan token doğrudan kullanılırdı |
| İçerik silinmiyor, gizleniyor | Kullanıcının o kelimede ilerlemesi olabilir | İlerleme kaybolurdu |
| Doğru şık metin olarak tutuluyor | Şıkların sırası değişse de cevap bozulmaz | Sıra değişince yanlış şık doğru sayılırdı |
| Onaysız içerik gizli | Production'da taslak gösterme ayarı açıksa uygulama hiç başlamaz | Yarım kalmış içerik yayına çıkabilirdi |
| Ders içeriği sıkıştırılarak gönderiliyor (`/v1/roots`) | Telefon bütün kökleri indiriyor, metin çok küçülüyor | Her yeni kökle ilk açılış yavaşlardı. Kişisel cevaplar bilerek sıkıştırılmıyor: HTTPS üzerinde gizli bilgi sızdırabilir |
| Gramer içeriği veritabanında değil, `content/grammar` dosyalarında | Herkese aynı içerik gider ve kullanıcı değiştirmez. Açılışta bir kez okunur, bozuk dosya varsa sunucu başlamaz | Tablolar ve aktarma komutu gerekirdi, kazancı olmazdı. Bedeli: düzeltme için sunucu yeniden başlatılır |
| Notlar ve öğrenildi işaretleri veritabanında | Telefon değişse de sunucuda durur, hesap silinince onlar da silinir | Kullanıcının yazdığı kaybolurdu |
| Notta son değişiklik geçerli (`updatedAt`) | İnternetsiz yazılan eski not, sonradan yazılanı ezmez | Geç gelen paket yeni notu silerdi |
| Silinen not boş metin olarak kalıyor | Silme de bir değişikliktir, diğer cihaz bunu öğrenmeli | Eski cihaz silinen notu geri getirirdi |
| Gramer cevapları ayrı tabloda (`grammar_attempts`) | Kelime cevapları kelime ve soru tablolarına bağlı, gramer soruları ise dosyada | Tek tabloda bu bağlar kaldırılırdı, kelime tarafının güvencesi kaybolurdu |
| Gramer sonucu saklanmıyor, cevaplardan hesaplanıyor | Kural değişirse eski cevaplar yeni kurala kendiliğinden uyar | Sonuç ile cevaplar birbirini tutmayabilirdi |
| Testler gerçek PostgreSQL ile | Kilit ve ilişkiler sahte veritabanında denenemez | Testler geçer, canlıda hata çıkardı |

## Tekrar aralıkları (başlangıç değerleri)

| Aşama | Sonraki tekrar |
|---|---|
| Öğreniliyor | yaklaşık 1 gün |
| Pekişiyor | yaklaşık 3 gün |
| Öğrenildi | yaklaşık 14 gün |

Yanlışta kelime bir aşama düşer ve ertesi gün gelir. Günü gelmeden verilen doğru cevap sayılır ama aşama atlatmaz.

## API

| Adres | İş |
|---|---|
| `POST /v1/auth/guest` | Misafir açar, token verir |
| `GET /v1/roots` | Kök listesi |
| `GET /v1/roots/{key}` | Kökün tüm ailesi |
| `POST /v1/me/answers` | Cevapları kaydeder (en fazla 200) |
| `GET /v1/me/progress` | Kelimelerin durumu ve tekrar zamanı |
| `GET /v1/me/goal`, `PUT /v1/me/goal` | Hedef sınav ve tarihi. Günlük süre yok: isteyen istediği kadar çalışır |
| `GET /v1/grammar` | Bütün gramer konuları, kartlar ve sorular |
| `GET /v1/me/grammar`, `POST /v1/me/grammar` | Öğrenilen konular, notlar ve gramer cevapları (bir seferde en fazla 100) |
| `DELETE /v1/me` | Hesabı ve tüm verisini siler |
| `GET /health` | Sunucu ve veritabanı ayakta mı |

## İçerik kontrol paneli

Adres: `http://localhost:5119/panel/`. Kontrol eden kişi her kelimeyi düzeltir, sorunlu işaretler veya onaylar. Kökün bütün kelimeleri onaylanınca kök yayınlanabilir.

Giriş anahtarı üretmek (`backend` klasöründe, anahtar yalnızca bir kez görünür):

```powershell
dotnet run --project src/YdsApp.Api -- add-reviewer "Ad Soyad"
```

Aynı kişinin girişini kapatmak için `disable-reviewer "Ad Soyad"`.

| Karar | Neden |
|---|---|
| Kontrol eden kişi ayrı tabloda, uygulama kullanıcısı değil | Bir öğrenci hatayla bile içerik değiştiremez. |
| Oturum `HttpOnly`, `SameSite=Strict` çerezde | Sayfadaki kod anahtarı okuyamaz, başka bir site panele istek attıramaz. |
| Her istekte "bu kişi hâlâ yetkili mi" sorusu | Yetkisi kapatılan kişi 12 saat beklemeden çıkar. |
| `Version` alanı | İki kişi aynı kelimeyi açarsa ikinci kaydeden, ilkinin işini fark etmeden silemez. |
| Değişiklikte kök satırı kilitlenir (`FOR UPDATE`) | Biri türeyen kelimeyi onaylarken diğeri ana kelimenin onayını kaldıramaz. |
| Düzeltmenin eski hâli `content_revisions` tablosunda | Kim, ne zaman, neyi değiştirdi bellidir. Eski metin geri alınabilir (panelde düğmesi yok). |
| Dosya kuralları ile panel kuralları aynı kod (`ContentValidator`) | Panel, içe aktarmanın reddedeceği bir kelimeyi kaydedemez. |
| İçe aktarma, panelde dokunulmuş kelimeyi atlar | Dosyayı yeniden yüklemek kontrol edilen metni ezmez. |

Paneldeki son hâli dosyalara yazmak için: `dotnet run --project src/YdsApp.Api -- export ../../../content/roots`. Bu komut dosyaların üzerine yazar.

## Çalıştırma

Docker Desktop açıkken `backend` klasöründe:

```powershell
docker compose up -d
dotnet run --project src/YdsApp.Api -- migrate
dotnet run --project src/YdsApp.Api -- import ../../../content/roots
dotnet run --project src/YdsApp.Api
```

Tarayıcıda http://localhost:5119 önizleme sayfasını açar (yalnızca geliştirme ortamında).

İçerik yolu `src/YdsApp.Api` klasörüne göre yazılır, çünkü `dotnet run` uygulamayı orada başlatır.

Testler: `dotnet test`. Başka bir PostgreSQL kullanmak için `YDSAPP_TEST_DB` ortam değişkenini ayarlayın.

## İçeriğin yayın durumu

30 kök ve 494 kelime (son 10 kök ve 134 kelime dahil) 23 Aralık 2026'da proje sahibinin isteğiyle topluca yayınlandı. Bir İngilizce öğretmeni henüz kontrol etmedi; gramer kartları için de aynısı geçerli. Kelimeler panelden sonradan da düzeltilebilir.

42 kök ve 408 kelime daha (pend, fin, lect, val, cur, sens, lev, pel, flu, voc, cis, solv, gen, sta, sum, ple, plic, spir, volv, jus, cred, equ, spond, min, viv, nov, fus, nat, pet, lat, tribut, fid, loc, mem, tect, put, log, clar, man, sci, pat, part) 30 Aralık 2026'da eklendi: toplam 72 kök, 902 kelime. Bunları da bir İngilizce öğretmeni henüz kontrol etmedi.

## İçeriği uygulamanın içine koymak

Kelime, gramer kartı ya da ses değişince `backend` klasöründe:

```powershell
dotnet run --project src/YdsApp.Api -- export-app ../../../mobile
```

`AppBundle` yalnızca yayınlanmış içeriği yazar ve API'nin cevap sınıflarını kullanır; uygulamanın içindeki ile sunucudan inen aynı biçimdedir. Komut unutulursa `mobile` testleri hata verir.

## Ses kayıtları

`AudioCatalog`, kelimenin ya da cümlenin kaydını `wwwroot/audio` içinde arar ve adresini derse ekler. Klasörü yalnızca açılışta okur, yeni kayıttan sonra API yeniden başlatılmalı. Dosya adı metinden hesaplandığı için ayrı bir tablo tutmaya gerek yok ve panelde değiştirilen cümle eski sesiyle çalınamaz.

## Yayından önce yapılacaklar

- .NET 10'a geçiş: 9'un desteği Kasım 2026'da bitti. `Directory.Build.props` ve `Directory.Packages.props` değişecek.
- Sunucu bir proxy arkasındaysa `ASPNETCORE_FORWARDEDHEADERS_ENABLED=true`. Yoksa misafir açma sınırı herkesi tek kişi sayar.
- Panel oturumlarının sunucu yeniden kurulunca düşmemesi için ASP.NET Data Protection anahtarları kalıcı bir yerde saklanmalı.
- Apple / Google girişi, seviye testi ve abonelik henüz yok.

Telefondan bağlanmak için API'yi `--launch-profile lan` ile başlat; `telefonda-ac.ps1` bunu kendisi yapar. Mobil taraf: `docs/mobil-neden.md`.
