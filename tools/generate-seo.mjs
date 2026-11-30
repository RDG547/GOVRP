// Pós-build: gera um HTML por página pública com título, descrição, canonical,
// robots e dados estruturados próprios, além de conteúdo inicial rastreável.
// Também gera dist/sitemap.xml. Rotas privadas usam dist/seo-private.html (noindex).
import { readFileSync, writeFileSync } from 'node:fs';
import { origin, siteName, pages, navLinks, fileForPath, metaForPath, publicUrls } from '../src/seo-pages.mjs';

const dist = new URL('../dist/', import.meta.url);
const template = readFileSync(new URL('index.html', dist), 'utf8');

const escape = (value) => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('"', '&quot;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;');

const jsonLd = (data) => '<script type="application/ld+json">' + JSON.stringify(data).replaceAll('<', '\\u003c') + '</script>';

function shell(meta) {
  const links = navLinks
    .map(([href, label]) => '<a href="' + href + '" style="color:#93c5fd;text-decoration:none">' + escape(label) + '</a>')
    .join('');
  return '<div style="min-height:100vh;display:grid;place-items:center;background:#020919;color:#ffffff;font:500 16px system-ui,sans-serif;text-align:center;padding:24px">'
    + '<div style="max-width:680px">'
    + '<h1 style="font-size:26px;font-weight:700;margin:0 0 12px">' + escape(meta.h1) + '</h1>'
    + (meta.summary ? '<p style="margin:0 0 14px;color:#cbd5e1;line-height:1.5">' + escape(meta.summary) + '</p>' : '')
    + '<p style="margin:0 0 22px">Carregando a plataforma…</p>'
    + '<nav aria-label="Páginas do GOV.RP" style="display:flex;flex-wrap:wrap;gap:6px 16px;justify-content:center;font-size:14px">' + links + '</nav>'
    + '</div></div>';
}

function setMeta(html, attr, key, value) {
  const pattern = new RegExp('<meta\\s+' + attr + '="' + key + '"[^>]*>', 'i');
  if (!pattern.test(html)) throw new Error('Metadado ausente no index.html: ' + key);
  return html.replace(pattern, () => '<meta ' + attr + '="' + key + '" content="' + escape(value) + '" />');
}

function render(path) {
  const meta = metaForPath(path);
  let html = template.replace(/<title>[^<]*<\/title>/i, () => '<title>' + escape(meta.title) + '</title>');
  html = setMeta(html, 'name', 'description', meta.description);
  html = setMeta(html, 'name', 'robots', meta.robots);
  html = setMeta(html, 'property', 'og:title', meta.title);
  html = setMeta(html, 'property', 'og:description', meta.description);
  html = setMeta(html, 'property', 'og:url', meta.canonical || origin + '/');
  html = setMeta(html, 'name', 'twitter:title', meta.title);
  html = setMeta(html, 'name', 'twitter:description', meta.description);
  html = html.replace(/<link\s+rel="canonical"[^>]*>\s*/i, () => (meta.canonical ? '<link rel="canonical" href="' + escape(meta.canonical) + '" />\n    ' : ''));

  const shellPattern = /<!--seo-shell:start-->[\s\S]*?<!--seo-shell:end-->/;
  if (!shellPattern.test(html)) throw new Error('Marcadores seo-shell ausentes no index.html');
  html = html.replace(shellPattern, () => '<!--seo-shell:start-->' + shell(meta) + '<!--seo-shell:end-->');

  if (meta.canonical) {
    const blocks = [jsonLd({
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      url: meta.canonical,
      name: meta.title,
      description: meta.description,
      inLanguage: 'pt-BR',
      isPartOf: { '@type': 'WebSite', name: siteName, url: origin + '/' },
    })];
    if (path === '/') {
      blocks.push(jsonLd({
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: siteName,
        alternateName: ['GOVRP', 'GOV RP'],
        url: origin + '/',
        inLanguage: 'pt-BR',
      }));
      blocks.push(jsonLd({
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: siteName,
        alternateName: 'GOVRP',
        url: origin + '/',
        logo: origin + '/icon-512x512.png',
      }));
    }
    html = html.replace('</head>', () => '    ' + blocks.join('\n    ') + '\n  </head>');
  }
  return html;
}

for (const path of Object.keys(pages)) {
  writeFileSync(new URL(fileForPath(path), dist), render(path));
}
writeFileSync(new URL('seo-private.html', dist), render('/__private__'));

const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n'
  + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
  + publicUrls().map((url) => '  <url><loc>' + escape(url) + '</loc></url>').join('\n')
  + '\n</urlset>\n';
writeFileSync(new URL('sitemap.xml', dist), sitemap);

console.log('SEO: ' + Object.keys(pages).length + ' páginas públicas, seo-private.html e sitemap.xml gerados.');
