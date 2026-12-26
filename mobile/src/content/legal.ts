// The texts shown in the app and, made by tools/legal-site.mjs, on the web pages the App Store asks for.

/** Shown in the app and in the store. The contact lines stay hidden while it is empty. */
export const SUPPORT_EMAIL: string = 'kadromcepte@gmail.com';
export const APPLE_TERMS = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';

export type LegalPage = { title: string; updated: string; parts: { title: string; text: string }[] };

export const PRIVACY: LegalPage = {
  title: 'Gizlilik',
  updated: '26 Aralık 2026',
  parts: [
    { title: 'Kısaca', text: 'Kök senden isim, e-posta, telefon numarası ya da şifre istemez. Hesap açmazsın. Çalışmaların telefonunda kalır; bize gönderilmez.' },
    { title: 'Telefonunda saklananlar', text: 'Seçtiğin sınav, verdiğin cevaplar, ilerlemen, seviye testinin sonucu, gramer notların ve hatırlatma saatin yalnızca telefonunda saklanır. Telefonunun yedeğini alıyorsan (örneğin iCloud), bu bilgiler senin yedeğinde de bulunabilir. O yedeğe biz erişemeyiz.' },
    { title: 'Abonelik', text: 'Ödemeyi Apple alır. Kart bilgilerin, adın ve Apple hesabın bize gelmez. Uygulama Apple’a yalnızca aboneliğinin açık olup olmadığını sorar. Apple bize kaç abonelik satıldığı gibi, seni tanıtmayan satış raporları verir.' },
    { title: 'Reklam ve takip', text: 'Uygulamada reklam, takip ya da kullanım ölçümü yoktur. Telefonunun ayarlarında izin verdiysen Apple, uygulama çökmelerini bize kimliğin belli olmadan bildirir.' },
    { title: 'Bildirimler', text: 'Hatırlatma istersen bildirim izni sorulur. Hatırlatmaları telefonun kendisi gösterir, bir sunucudan gelmez. Profil sayfasından istediğin an kapatabilirsin.' },
    { title: 'Verilerini silmek', text: 'Profil sayfasındaki “Verilerimi sil” düğmesi telefondaki bütün çalışma verilerini kalıcı olarak siler. Uygulamayı silmek de aynı işi görür. Bu işlemler aboneliğini iptal etmez.' },
    { title: 'Değişiklikler', text: 'Bu metin değişirse yeni hali bu sayfada, tarihiyle birlikte yayımlanır.' },
  ],
};

export const TERMS: LegalPage = {
  title: 'Kullanım koşulları',
  updated: '26 Aralık 2026',
  parts: [
    { title: 'Uygulama ne sunar?', text: 'Kök, YDS ve YÖKDİL’e hazırlananlar için kelime ve gramer çalışma uygulamasıdır. ÖSYM ile bir bağlantısı yoktur. Sınavda belirli bir puan alacağını vaat etmez.' },
    { title: 'Ücretsiz kısım ve abonelik', text: 'Bazı kökler ve gramer konuları ücretsizdir. Abonelik, sürdüğü sürece bütün içeriği açar. Fiyatı ve süreyi satın almadan önce ekranda görürsün.' },
    { title: 'Ödeme ve yenileme', text: 'Ücret Apple hesabından alınır. Abonelik, dönem bitmeden en az 24 saat önce iptal etmezsen aynı süreyle kendiliğinden yenilenir. Yenileme ücreti dönemin son 24 saati içinde alınır.' },
    { title: 'Ücretsiz deneme', text: 'Deneme sunuluyorsa süresi satın alma ekranında yazar. Deneme bitmeden en az 24 saat önce iptal etmezsen abonelik ücretli olarak başlar.' },
    { title: 'İptal ve iade', text: 'Aboneliğini telefonunda Ayarlar, adın, Abonelikler yolundan iptal edebilirsin. İptal edince dönem sonuna kadar kullanmaya devam edersin. İade isteklerini Apple değerlendirir: reportaproblem.apple.com' },
    { title: 'İçerik', text: 'Dersler, sorular ve ses kayıtları kendi çalışman içindir. Kopyalanıp dağıtılamaz ya da satılamaz. İçeriği özenle hazırlıyoruz ama hata kalmış olabilir; sınavla ilgili resmî bilgi için ÖSYM’ye bak.' },
    { title: 'Apple’ın koşulları', text: `Uygulama için Apple’ın standart lisans sözleşmesi de geçerlidir: ${APPLE_TERMS}` },
  ],
};
