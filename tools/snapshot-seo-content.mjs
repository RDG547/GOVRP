// Captura o conteúdo real das páginas públicas, renderizadas num navegador,
// e grava em src/seo-content.json. O build (tools/generate-seo.mjs) embute esse
// conteúdo no HTML inicial de cada página, para que buscadores e robôs que não
// executam JavaScript leiam o mesmo texto que o usuário vê.
//
// Uso (rode de novo sempre que o texto de uma página pública mudar):
//   npm i --no-save playwright && npx playwright install chromium
//   node tools/snapshot-seo-content.mjs [URL base]   (padrão: o site em produção)
// Variável opcional: CHROMIUM_PATH=/caminho/do/chrome para usar outro Chromium.
import { writeFileSync } from 'node:fs';
import { origin, pages } from '../src/seo-pages.mjs';

const base = (process.argv[2] || origin).replace(/\/+$/, '');
const output = new URL('../src/seo-content.json', import.meta.url);

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.error('Playwright não encontrado. Rode: npm i --no-save playwright && npx playwright install chromium');
  process.exit(1);
}

// Roda dentro da página: transforma o <main> renderizado em HTML semântico simples
// (títulos, parágrafos, listas, tabelas e links), sem classes, scripts ou formulários.
// Marcadores no código das páginas:
//   data-seo-skip        o elemento é ignorado (ex.: o globo interativo)
//   data-seo-tab="Nome"  botão de categoria; cada uma é aberta e vira uma seção <h2>
//   data-seo-tab-panel   área que muda conforme a categoria escolhida
// Acordeões (botões com aria-controls) são abertos um a um: a pergunta vira <h3> e a resposta vem logo abaixo.
async function extract() {
  const root = document.querySelector('main') || document.body;
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const answers = new Map();
  const capturedRegions = new Set();
  let tabSections = null;
  const keep = new Set(['H1', 'H2', 'H3', 'H4', 'P', 'UL', 'OL', 'LI', 'A', 'STRONG', 'EM', 'B', 'I',
    'BLOCKQUOTE', 'DL', 'DT', 'DD', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'BR']);
  const skip = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA',
    'FORM', 'IMG', 'PICTURE', 'VIDEO', 'AUDIO', 'IFRAME', 'CANVAS', 'DIALOG', 'TEMPLATE', 'NAV', 'HEADER', 'FOOTER']);
  const blockTags = /<(h[1-4]|p|ul|ol|li|table|blockquote|dl)[\s>]/i;
  const escapeText = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const escapeAttr = (text) => escapeText(text).replace(/"/g, '&quot;');
  const isHidden = (el) => {
    if (el.hidden || el.getAttribute('aria-hidden') === 'true' || el.getAttribute('role') === 'dialog') return true;
    const style = getComputedStyle(el);
    return style.display === 'none' || style.visibility === 'hidden' || style.position === 'fixed';
  };

  function walk(node) {
    if (node.nodeType === Node.TEXT_NODE) return escapeText(node.textContent.replace(/\s+/g, ' '));
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node;
    if (el.hasAttribute('data-seo-skip')) return '';
    if (tabSections !== null && el.hasAttribute('data-seo-tab-panel')) return tabSections;
    if (el.id && capturedRegions.has(el.id)) return '';
    if (el.tagName === 'BUTTON' && el.getAttribute('aria-controls')) {
      const question = el.innerText.replace(/\s+/g, ' ').trim();
      return question ? '<h3>' + escapeText(question) + '</h3>' + (answers.get(question) || '') : '';
    }
    if (skip.has(el.tagName) || isHidden(el)) return '';
    const inner = [...el.childNodes].map(walk).join('');
    if (el.tagName === 'BR') return '<br>';
    if (!keep.has(el.tagName)) {
      if (getComputedStyle(el).display.startsWith('inline')) return inner;
      const text = inner.replace(/\s+/g, ' ').trim();
      if (!text) return '';
      // Bloco só com texto (um card, um rótulo): vira parágrafo; com blocos dentro, só repassa.
      return blockTags.test(text) ? ' ' + text + ' ' : '<p>' + text + '</p>';
    }
    const text = inner.replace(/\s+/g, ' ').trim();
    if (!text) return '';
    // Um título ou parágrafo que já contém blocos (ex.: o <h3> em volta do botão do acordeão) não é reembrulhado.
    if (/^(H[1-4]|P)$/.test(el.tagName) && blockTags.test(text)) return ' ' + text + ' ';
    if (el.tagName === 'A') {
      const href = el.getAttribute('href') || '';
      if (!href || href.startsWith('javascript:') || href.startsWith('#')) return text;
      return '<a href="' + escapeAttr(href) + '">' + text + '</a>';
    }
    const tag = el.tagName.toLowerCase();
    return '<' + tag + '>' + text + '</' + tag + '>';
  }

  // Abre cada acordeão dentro de `scope` e guarda a resposta pelo texto da pergunta.
  async function expandAccordions(scope) {
    const triggers = [...scope.querySelectorAll('button[aria-controls][aria-expanded]')]
      .filter((button) => !button.closest('[data-seo-skip]'));
    for (const trigger of triggers) {
      const question = trigger.innerText.replace(/\s+/g, ' ').trim();
      if (trigger.getAttribute('aria-expanded') !== 'true') {
        trigger.click();
        await sleep(350);
      }
      const regionId = trigger.getAttribute('aria-controls');
      const region = regionId && document.getElementById(regionId);
      if (region) {
        capturedRegions.add(regionId);
        const answer = [...region.childNodes].map(walk).join('').replace(/\s+/g, ' ').trim();
        answers.set(question, /^<(p|ul|ol|div|h4|table|blockquote)/.test(answer) ? answer : '<p>' + answer + '</p>');
      }
    }
  }

  const tabs = [...root.querySelectorAll('[data-seo-tab]')];
  const panel = root.querySelector('[data-seo-tab-panel]');
  if (tabs.length && panel) {
    let sections = '';
    for (const tab of tabs) {
      tab.click();
      await sleep(600);
      const currentPanel = root.querySelector('[data-seo-tab-panel]');
      await expandAccordions(currentPanel);
      const body = [...currentPanel.childNodes].map(walk).join('').trim();
      if (body) sections += '<h2>' + escapeText(tab.getAttribute('data-seo-tab')) + '</h2>' + body;
    }
    tabSections = sections;
  } else {
    await expandAccordions(root);
  }

  const html = walk(root)
    .replace(/<p>\s*<\/p>/g, '')
    .replace(/\s+/g, ' ')
    .replace(/>\s+</g, '><')
    .trim();
  const words = html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  return { html, words };
}

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const result = {};
try {
  for (const path of Object.keys(pages)) {
    const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    const url = base + path;
    await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForSelector('main', { timeout: 20000 }).catch(() => {});
    // Espera o texto parar de mudar (dados que chegam depois do primeiro render).
    let previous = -1;
    for (let i = 0; i < 10; i += 1) {
      const length = await page.evaluate(() => (document.querySelector('main') || document.body).innerText.length);
      if (length === previous) break;
      previous = length;
      await page.waitForTimeout(700);
    }
    const { html, words } = await page.evaluate(extract);
    result[path] = { html, words };
    console.log(path.padEnd(14) + String(words).padStart(5) + ' palavras');
    await context.close();
  }
} finally {
  await browser.close();
}

writeFileSync(output, JSON.stringify({ source: base, pages: result }, null, 2) + '\n');
console.log('Conteúdo salvo em src/seo-content.json');
