# Mobil uygulama: ne, neden

## Çalıştırma

- **Telefonda:** telefona Expo Go kur, bilgisayarla aynı Wi-Fi'a bağlan, proje klasöründe `./telefonda-ac.ps1` çalıştır, çıkan kare kodu okut. Windows güvenlik duvarı sorarsa yalnızca **özel ağ** için izin ver.
- **Bilgisayarda:** veritabanı açıkken API'yi (`dotnet run --project backend/src/YdsApp.Api`) ve `mobile` içinde `npm run web` komutunu çalıştır, `http://localhost:8081` adresini aç.
- **Kontroller** (`mobile` içinde): `npm test`, `npm run typecheck`, `npm run lint`, `npx expo-doctor`.
- **Sunuculu yayın sürümü:** `EXPO_PUBLIC_API_URL` sunucunun `https://` adresi olmalı.
- **Sunucusuz sürüm (TestFlight):** `eas.json` içindeki `testflight` ayarı `EXPO_PUBLIC_OFFLINE=1` verir. Uygulama hiç sunucu aramaz.

## Klasörler

| Klasör | İçinde ne var |
|---|---|
| `src/core` | Öğrenme kuralı, ders sırası, seri hesabı, eşitleme. Ekran ve telefon bilmez, bu yüzden saniyeler içinde test edilir. |
| `src/data` | Telefon hafızası, oturum anahtarı, API istekleri, uygulamanın ortak durumu. |
| `src/ui` | Renkler, düğmeler, ders adımlarının görünümü. |
| `src/app` | Ekranlar. Dosya adı ekranın adresidir (Expo Router). |

## Kararlar

- **Dersler ve sesler uygulamanın içinde.** İlk açılış da internetsiz çalışır. Sunucu varsa daha yeni içerik iner. Bedeli yaklaşık 27 MB. Dosyaları sunucudaki `export-app` komutu yazar, elle değiştirilmez.
- **Sunucusuz sürümde cevaplar telefonda bekler.** İnternet yokken nasıl bekliyorsa öyle. Aynı uygulama sunuculu sürüme güncellenince birikenlerin hepsi gönderilir.
- **Ana sayfa sıradaki dersin gerçek kelimelerini gösterir.** Altında hafta özeti, günün kelimesi, kök rafı, sıradaki gramer konusu ve sınava kadarki tempo var. Yeni kökün anlamı derste sorulduğu için burada söylenmez.
- **Kelime kartında geri dönülür, soruda dönülmez.** Hızlı basan kartı kaçırmasın; ama verilen cevap değişmesin.
- **Cevap önce telefona, sonra sunucuya yazılır.** İnternet yokken de ders biter. Cevap, sunucu "aldım" diyene kadar telefonda kalır. Her cevabın kendi kimliği olduğu için iki kez gönderilse bile bir kez sayılır.
- **Öğrenme kuralı iki yerde var:** sunucudaki (.NET) asıl kural, telefondaki ise internet yokken gösterilen tahmin. İkisi de `shared/progress-cases.json` içindeki aynı örneklerle test edilir. Kuralı değiştiren önce o dosyayı değiştirmeli.
- **Yarım kalan ders ve test ayrı ayrı saklanır.** Uygulama kapansa da aynı adımdan devam eder; test açmak dersi silmez.
- **Ders öğretir, test ölçer.** Her test tek bir soruya cevap verir (`TestKind`, `src/core/session.ts`): `exam` "Ne kadarı aklımda?" (doğrular en sonda, kaçan soru tekrar sorulmaz), `mistakes` "Yanlışlarımı düzelttim mi?", `root` "Benzer kelimeleri ayırabiliyor muyum?". Hangisinin önerileceğini `suggestedTest` seçer.
- **Bir yanlış, sonraki tekrar gününde bilinince kapanır** (`isOpenMistake`). Cevabı gördükten hemen sonra bilmek sayılmaz.
- **Uygulama kendi soru penceresini kullanır** (`src/ui/dialog.tsx`). Tarayıcınınki bazı yerlerde hiç açılmıyor ve düğme çalışmıyor gibi görünüyordu.
- **Günlük süre sınırı yok.** Bir ders en fazla 20 tekrar ve 6 yeni kelimedir (`LESSON`). Bitince "Bir ders daha yap" çıkar; kısa ders bırakmayı kolaylaştırır, sınır koymaz.
- **Kökler sayfası doğrudan kökleri listeler.** Öğrenilen kelime yeşil tik alır, ailesinin hepsi öğrenilen kök de alır (`rootProgress`).
- **Gramer kartları telefona iner, internetsiz okunur.** Not her harfte telefona yazılır, yazmayı bırakınca sunucuya gider. Sunucuya ulaşmayan not `unsent` işaretiyle bekler (`src/core/grammar.ts`).
- **"Öğrendim" tikini kullanıcı koyar.** İki üç soru konunun bilindiğini kanıtlamaz; yanlış varsa sayfa yalnızca uyarır.
- **Gramer cevaplarının hepsi sunucuda saklanır.** Bilinemeyen soru Test sayfasında birikir ve kelimelerdeki gibi en az 20 saat sonra bilinince çıkar. Kural sunucuda ve telefonda aynıdır, `shared/grammar-cases.json` ile test edilir.
- **Hesap zorunlu değil.** Hedef seçilince sunucuda isimsiz bir kullanıcı açılır. Oturum anahtarı telefonun güvenli alanında durur. Hesap açma eklenene kadar uygulamayı silen kişi ilerlemesini geri alamaz.
- **Kök anlamı önce tahmin ettirilir.** Tahmin, ilerlemeye yazılmaz.
- **Yanlış yapılan soru dersin sonunda bir kez daha sorulur.** Hatanın düzeltilmesi aynı derste görülür.
- **İngilizce, hazır ses kayıtlarından okunur.** Cihazda İngilizce ses yoksa bazı cihazlar kelimeyi Türkçe gibi okuyor; bu yüzden cihazın sesine güvenmiyoruz. Kayıt telefona bir kez iner, sonra internetsiz de çalar. Kayıt yoksa ve cihazda İngilizce ses de yoksa yanlış okumak yerine uyarı çıkar (`src/ui/sound.ts`).
- **Yeni kelime ya da cümlenin sesi** `tools/record_audio.py` ile üretilir. Dosyanın adı metnin özetidir: cümle değişirse eski kayıt kendiliğinden kullanılmaz olur.
- **Her kökün bir rengi ve ağacı var.** Ağaçta her dal kökten doğrudan türeyen bir kelime, her yaprak ailedeki bir kelimedir. Öğrendikçe yapraklar renklenir (`src/core/tree.ts`, `src/ui/tree.tsx`).
- **Açık ve koyu görünüm** telefonun ayarını izler. Bütün renkler `src/ui/theme.ts` dosyasında.

## Widget: kelimeler telefonun ekranında

**Ne var?** iPhone'da kilit ekranı (kelime), ana ekran küçük/orta (kelime) ve büyük (kök + aile). Android'de ana ekranda
"Kelime" ve "Kelime ailesi". Android kilit ekranı doğrulanmadı, söz verilmez.

**Hangi kelimeler?** `src/core/widget.ts` seçer: bugün çalışılanlar ve tekrar zamanı gelenler sırayla, sonra zamanı en yakın
olanlar. Hiç başlamamış kişiye ilk dersin kelimeleri. Rastgele kelime çıkmaz: widget, derslerin tekrarıdır.

**Neden iki ayrı dosya (`words.ios.tsx`, `words.android.tsx`)?** Widget uygulamanın dışında çalışır ve iki sistemin parçaları
farklıdır. `'widget'` satırının altındaki kod kendi başına çalışır; dosyadaki başka bir sabiti ya da işlevi kullanamaz.
Bu yüzden renkler orada tekrar yazılıdır. Saydam renk iki sistemde de `#RRGGBBAA` yazılır (saydamlık sonda).

**Kelime nasıl değişir?** iPhone'a yaklaşık üç günlük saatlik plan verilir (gece hariç); plan bitince son kelime kalır, uygulama
açılınca yenilenir. Android plan kabul etmez; telefon widget'ı saatte bir yeniden çizer, widget saate bakıp kelimeyi bulur.
Paket bunu kapalı bırakıyor; `plugins/with-hourly-widgets.js` açar. app.json'da `expo-widgets`'tan ÖNCE durmalı.

**Neden Expo Go'da yok?** Expo Go içinde widget parçası bulunmaz. `src/widgets/show.*.ts` önce bunu yoklar; yoksa hiçbir şey
yapmaz, uygulama normal çalışır.

**Telefonda denemek için**
- Kendi derlememiz gerekir: Android'de `npx expo run:android`. iPhone için Mac ya da Expo'nun bulut derlemesi ve ücretli Apple geliştirici hesabı.
- Klasör yolunda "ö" gibi harf olursa Android hazırlığı `MainApplication does not exist` hatası verir (`yds-yökdil-app` böyle).
  Proje harfsiz bir yola alınınca aynı kodla sorunsuz çalışır.
- Uygulama kimliği `com.ydskok.app` geçicidir. Mağazaya çıktıktan sonra değiştirilemez; önce kesinleştirin.
