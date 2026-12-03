// Pós-build: gera um HTML por página pública com título, descrição, canonical,
// robots e dados estruturados próprios, além de conteúdo inicial rastreável.
// Também gera dist/sitemap.xml. Rotas privadas usam dist/seo-private.html (noindex).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { origin, siteName, pages, navLinks, fileForPath, metaForPath, publicUrls } from '../src/seo-pages.mjs';

const dist = new URL('../dist/', import.meta.url);
const template = readFileSync(new URL('index.html', dist), 'utf8');

// Conteúdo real de cada página pública, capturado por tools/snapshot-seo-content.mjs.
const contentFile = new URL('../src/seo-content.json', import.meta.url);
const captured = existsSync(contentFile) ? JSON.parse(readFileSync(contentFile, 'utf8')).pages || {} : {};

// A tela de carregamento cobre o conteúdo enquanto o JavaScript carrega; quem não executa
// JavaScript (robôs, leitores sem JS) lê o texto completo. O React substitui tudo ao montar.
const shellStyle = '<style>'
  + '#seo-shell{min-height:100vh;background:#020919;color:#e2e8f0;font:400 16px/1.6 system-ui,sans-serif;padding:40px 20px}'
  + '#seo-shell main,#seo-shell nav{max-width:760px;margin:0 auto}'
  + '#seo-shell h1{font-size:28px;font-weight:700;line-height:1.25;margin:0 0 16px;color:#fff}'
  + '#seo-shell h2{font-size:22px;font-weight:700;line-height:1.3;margin:32px 0 12px;color:#fff}'
  + '#seo-shell h3{font-size:18px;font-weight:600;margin:24px 0 8px;color:#fff}'
  + '#seo-shell h4{font-size:16px;font-weight:600;margin:16px 0 6px;color:#fff}'
  + '#seo-shell p,#seo-shell li{margin:0 0 12px}'
  + '#seo-shell ul,#seo-shell ol{padding-left:22px}'
  + '#seo-shell a{color:#93c5fd}'
  + '#seo-shell table{border-collapse:collapse;width:100%;margin:0 0 16px}'
  + '#seo-shell th,#seo-shell td{border:1px solid #334155;padding:6px 8px;text-align:left}'
  + '#seo-shell nav{display:flex;flex-wrap:wrap;gap:6px 16px;margin-top:40px;padding-top:16px;border-top:1px solid #1e293b;font-size:14px}'
  + '</style><noscript><style>#seo-loading{display:none}</style></noscript>';

const escape = (value) => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('"', '&quot;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;');

const jsonLd = (data) => '<script type="application/ld+json">' + JSON.stringify(data).replaceAll('<', '\\u003c') + '</script>';

function shell(meta, path) {
  const links = navLinks
    .map(([href, label]) => '<a href="' + href + '" style="color:#93c5fd;text-decoration:none">' + escape(label) + '</a>')
    .join('');
  const page = captured[path];
  const body = page ? page.html : '';
  // Garante um H1 e, em páginas com pouco texto (ex.: formulário de cadastro), o resumo.
  const intro = (/<h1[\s>]/i.test(body) ? '' : '<h1>' + escape(meta.h1) + '</h1>')
    + ((!page || page.words < 40) && meta.summary ? '<p>' + escape(meta.summary) + '</p>' : '');
  const loading = '<div id="seo-loading" style="position:fixed;inset:0;z-index:10;display:grid;place-items:center;background:#020919;color:#ffffff;font:500 16px system-ui,sans-serif;text-align:center;padding:24px">'
    + '<div style="max-width:680px"><div style="font-size:26px;font-weight:700;margin:0 0 12px">' + escape(meta.h1) + '</div>'
    + '<div>Carregando a plataforma…</div></div></div>';
  return loading
    + '<div id="seo-shell"><main>' + intro + body + '</main>'
    + '<nav aria-label="Páginas do GOV.RP">' + links + '</nav></div>';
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
  html = html.replace(shellPattern, () => '<!--seo-shell:start-->' + shell(meta, path) + '<!--seo-shell:end-->');
  html = html.replace('</head>', () => '    ' + shellStyle + '\n  </head>');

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
