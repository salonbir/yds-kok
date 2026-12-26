// Makes the web pages the App Store asks for from the texts inside the app.
// Run it after changing mobile/src/content/legal.ts: node tools/legal-site.mjs
import { mkdirSync, writeFileSync } from 'node:fs';

import { PRIVACY, SUPPORT_EMAIL, TERMS } from '../mobile/src/content/legal.ts';

const out = new URL('../docs/site/', import.meta.url);
const safe = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const page = (title, body) => `<!doctype html>
<html lang="tr">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safe(title)} | Kök: YDS Kelime</title>
<style>
  :root { color-scheme: light dark; }
  body { max-width: 640px; margin: 0 auto; padding: 32px 20px 64px; font: 17px/1.6 system-ui, sans-serif; color: light-dark(#13211a, #e8f0eb); background: light-dark(#f1f5f2, #0e1512); }
  h1 { font-size: 30px; line-height: 1.2; } h2 { font-size: 19px; margin: 28px 0 4px; } p { margin: 0; overflow-wrap: anywhere; }
  a { color: light-dark(#0b6b4f, #5cc8a0); } nav { display: flex; gap: 20px; flex-wrap: wrap; margin-bottom: 24px; }
</style>
<nav><a href="index.html">Destek</a><a href="gizlilik.html">Gizlilik</a><a href="kosullar.html">Kullanım koşulları</a></nav>
<h1>${safe(title)}</h1>
${body}
</html>
`;
const legal = ({ updated, parts }) => `<p>Son güncelleme: ${updated}</p>\n${parts.map((part) => `<h2>${safe(part.title)}</h2>\n<p>${safe(part.text)}</p>`).join('\n')}`;
const contact = SUPPORT_EMAIL ? `<p>Soruların ve bulduğun hatalar için: <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></p>` : '';

if (!SUPPORT_EMAIL) console.warn('SUPPORT_EMAIL is empty: the support page has no address yet.');
mkdirSync(out, { recursive: true });
writeFileSync(new URL('gizlilik.html', out), page(PRIVACY.title, legal(PRIVACY)));
writeFileSync(new URL('kosullar.html', out), page(TERMS.title, legal(TERMS)));
writeFileSync(new URL('index.html', out), page('Kök destek', `${contact}
<h2>Aboneliğimi nasıl iptal ederim?</h2><p>Telefonunda Ayarlar, adın, Abonelikler yolunu izle ve Kök’ü seç.</p>
<h2>Yeni telefonumda aboneliğim görünmüyor</h2><p>Aynı Apple hesabıyla giriş yap. Uygulamada Profil, Abonelik sayfasında “Satın alımı geri yükle”ye dokun.</p>
<h2>İlerlemem yeni telefonuma geçer mi?</h2><p>Çalışmaların hesapta değil telefonunda durur. Yeni telefonunu eski telefonunun yedeğinden kurarsan ilerlemen de gelir.</p>`));
