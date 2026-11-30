// Avisa o Bing (e os demais buscadores do IndexNow) sobre as páginas públicas do GOV.RP.
// Uso: npm run seo:indexnow  (depois que o deploy com a chave estiver no ar)
// Opções: --wait  espera até 10 min o arquivo de chave aparecer no site.
import { origin, indexNowKey, publicUrls } from '../src/seo-pages.mjs';

const keyLocation = origin + '/' + indexNowKey + '.txt';
const wait = process.argv.includes('--wait');

async function keyIsLive() {
  try {
    const response = await fetch(keyLocation, { headers: { 'Cache-Control': 'no-cache' } });
    return response.ok && (await response.text()).trim() === indexNowKey;
  } catch {
    return false;
  }
}

const deadline = Date.now() + (wait ? 10 * 60_000 : 0);
while (!(await keyIsLive())) {
  if (Date.now() >= deadline) {
    console.error('Chave do IndexNow ainda não está no ar em ' + keyLocation);
    process.exit(1);
  }
  await new Promise((resolve) => setTimeout(resolve, 20_000));
}

const urlList = publicUrls();
const response = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: new URL(origin).host, key: indexNowKey, keyLocation, urlList }),
});

// 200 = recebido; 202 = recebido, chave ainda em validação.
if (response.status !== 200 && response.status !== 202) {
  console.error('IndexNow respondeu ' + response.status + ': ' + (await response.text()).slice(0, 300));
  process.exit(1);
}
console.log('IndexNow: ' + urlList.length + ' URLs enviadas (HTTP ' + response.status + ').');
