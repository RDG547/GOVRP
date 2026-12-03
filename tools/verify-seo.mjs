// Confere o resultado do build de SEO: sitemap, robots, canonical, robots meta,
// rewrites do Vercel, verificação do Google e chave do IndexNow.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { origin, pages, fileForPath, metaForPath, publicUrls, indexNowKey } from '../src/seo-pages.mjs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

const sitemapUrls = [...read('dist/sitemap.xml').matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => m[1]).sort();
assert.deepEqual(sitemapUrls, publicUrls().sort(), 'O sitemap precisa listar exatamente as páginas públicas');

const robots = read('dist/robots.txt');
assert.match(robots, /Sitemap:\s*https:\/\/govrp\.vercel\.app\/sitemap\.xml/);
assert.doesNotMatch(robots, /Disallow:\s*\/\s*$/m, 'robots.txt não pode bloquear o site inteiro');

assert.equal(read('dist/' + indexNowKey + '.txt').trim(), indexNowKey, 'Arquivo de chave do IndexNow inválido');

const config = JSON.parse(read('vercel.json'));
const rewrites = config.rewrites || [];
const catchAll = rewrites.findIndex((r) => r.source === '/((?!api(?:/|$)).*)');
assert.ok(catchAll >= 0, 'Rewrite catch-all ausente');
assert.equal(rewrites[catchAll].destination, '/seo-private.html');

for (const path of Object.keys(pages)) {
  const file = fileForPath(path);
  const html = read('dist/' + file);
  const meta = metaForPath(path);
  assert.equal((html.match(/rel="canonical"/g) || []).length, 1, 'Canonical duplicada ou ausente: ' + path);
  assert.ok(html.includes('<link rel="canonical" href="' + meta.canonical + '"'), 'Canonical errada: ' + path);
  assert.match(html, /name="robots" content="index,follow/, 'Robots errado: ' + path);
  assert.match(html, /name="google-site-verification"/, 'Verificação do Google ausente: ' + path);
  assert.ok(html.includes('"@type":"WebPage"'), 'JSON-LD ausente: ' + path);
  assert.ok(html.includes('<h1'), 'H1 inicial ausente: ' + path);
  if (path !== '/') {
    const index = rewrites.findIndex((r) => r.source === path && r.destination === '/' + file);
    assert.ok(index >= 0 && index < catchAll, 'Rewrite ausente ou depois do catch-all: ' + path);
  }
}

// Conteúdo real embutido no HTML inicial (tools/snapshot-seo-content.mjs → src/seo-content.json).
const captured = JSON.parse(read('src/seo-content.json')).pages || {};
const shellWords = (html) => {
  const match = html.match(/<div id="seo-shell">([\s\S]*?)<!--seo-shell:end-->/);
  return match ? match[1].replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length : 0;
};
for (const path of Object.keys(pages)) {
  const words = shellWords(read('dist/' + fileForPath(path)));
  assert.ok(words > 0, 'Conteúdo inicial ausente: ' + path);
  if (!captured[path]) {
    console.warn('Aviso: ' + path + ' ainda não tem conteúdo capturado. Rode tools/snapshot-seo-content.mjs.');
    continue;
  }
  assert.ok(words >= captured[path].words, 'Conteúdo capturado não foi embutido: ' + path);
}
assert.ok(shellWords(read('dist/index.html')) >= 200, 'A home precisa de pelo menos 200 palavras no HTML inicial');

const privateHtml = read('dist/seo-private.html');
assert.match(privateHtml, /name="robots" content="noindex,follow"/);
assert.doesNotMatch(privateHtml, /rel="canonical"/);
assert.equal(metaForPath('/dashboard').canonical, null);
assert.equal(metaForPath('/about/').canonical, origin + '/about');

console.log('SEO verificado: sitemap, robots.txt, canonical, robots meta, rewrites, Google e IndexNow.');
