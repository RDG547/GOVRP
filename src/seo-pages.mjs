// Fonte única das páginas públicas indexáveis do GOV.RP.
// Usada no build (tools/generate-seo.mjs), na verificação (tools/verify-seo.mjs)
// e no envio ao IndexNow/Bing (tools/indexnow.mjs).
// Qualquer rota fora desta lista é servida com noindex (seo-private.html).

export const origin = 'https://govrp.vercel.app';
export const siteName = 'GOV.RP';
export const indexNowKey = '42fd36df10c8172db703efad783e4e9e';

export const pages = {
  '/': {
    title: 'GOV.RP - Roleplay Político Online no Brasil',
    description: 'Crie seu cidadão, vote, legisle e governe no GOV.RP, um roleplay político persistente com economia, justiça, partidos e eleições no Brasil virtual.',
    h1: 'GOV.RP — Roleplay político online',
    summary: 'Governe, legisle e transforme o Brasil em um roleplay político persistente. Assuma cargos nos Poderes Executivo, Legislativo e Judiciário, crie ou filie-se a um partido, proponha leis, abra empresas e participe da economia nacional.',
  },
  '/about': {
    title: 'Sobre o GOV.RP - Roleplay Político',
    description: 'Descubra a missão, os valores e a equipe por trás do GOV.RP, plataforma de simulação e roleplay político persistente.',
    h1: 'Sobre o GOV.RP',
    summary: 'Conheça a missão, os valores e a equipe que constroem o GOV.RP, uma plataforma de simulação política com governos, leis e economia próprios.',
  },
  '/country-info': {
    title: 'Sobre o País - GOV.RP',
    description: 'Conheça os dados geográficos, demográficos, econômicos, institucionais e constitucionais do país do GOV.RP.',
    h1: 'Sobre o País',
    summary: 'Dados geográficos, demográficos, econômicos, institucionais e constitucionais do país simulado no GOV.RP.',
  },
  '/tutorial': {
    title: 'Tutorial: como jogar o GOV.RP',
    description: 'Guia para iniciar sua jornada no GOV.RP: crie seu cidadão e aprenda os sistemas de governo, economia, justiça e partidos.',
    h1: 'Tutorial do GOV.RP',
    summary: 'Um guia para começar no GOV.RP: criação do cidadão, cargos públicos, economia, justiça e vida partidária.',
  },
  '/faq': {
    title: 'Perguntas Frequentes (FAQ) - GOV.RP',
    description: 'Perguntas frequentes sobre o GOV.RP. Encontre respostas para as dúvidas mais comuns sobre o roleplay político.',
    h1: 'Perguntas Frequentes',
    summary: 'Respostas para as dúvidas mais comuns sobre cadastro, cidadania, cargos, economia e regras do GOV.RP.',
  },
  '/docs': {
    title: 'Documentação - GOV.RP',
    description: 'Documentação do GOV.RP: guias e informações sobre os sistemas de governo, economia, justiça e serviços da plataforma.',
    h1: 'Documentação',
    summary: 'Guias e informações sobre todos os sistemas do GOV.RP.',
  },
  '/community': {
    title: 'Comunidade - GOV.RP',
    description: 'Junte-se à comunidade do GOV.RP: converse com outros cidadãos, acompanhe eventos e participe da vida política do país.',
    h1: 'Comunidade GOV.RP',
    summary: 'Conecte-se com outros cidadãos do GOV.RP, acompanhe eventos e participe da vida política do país.',
  },
  '/updates': {
    title: 'Novidades - GOV.RP',
    description: 'Acompanhe as novidades, melhorias e atualizações da plataforma de roleplay político GOV.RP.',
    h1: 'Novidades',
    summary: 'As últimas novidades, melhorias e atualizações do GOV.RP.',
  },
  '/planos': {
    title: 'Assinaturas GOVRP+ e Patrono - GOV.RP',
    description: 'Eleve sua experiência no GOV.RP com benefícios exclusivos. Conheça as assinaturas GOVRP+ e GOVRP Patrono.',
    h1: 'Assinaturas',
    summary: 'Conheça os benefícios das assinaturas GOVRP+ e GOVRP Patrono.',
  },
  '/register': {
    title: 'Criar conta - GOV.RP',
    description: 'Crie sua conta no GOV.RP e registre seu cidadão para participar do roleplay político.',
    h1: 'Criar conta no GOV.RP',
    summary: 'Crie sua conta e registre seu cidadão para começar a participar do GOV.RP.',
  },
  '/support': {
    title: 'Contato e Suporte - GOV.RP',
    description: 'Fale com o GOV.RP, envie dúvidas gerais ou abra uma solicitação de suporte técnico.',
    h1: 'Contato e Suporte',
    summary: 'Envie dúvidas gerais ou abra uma solicitação de suporte técnico.',
  },
  '/support-us': {
    title: 'Apoie o Projeto - GOV.RP',
    description: 'Ajude a manter e expandir a plataforma GOV.RP. Sua contribuição faz a diferença.',
    h1: 'Apoie o GOV.RP',
    summary: 'Ajude a manter e expandir a plataforma.',
  },
  '/donation': {
    title: 'Doação - GOV.RP',
    description: 'Apoie o desenvolvimento e a manutenção do GOV.RP com uma doação.',
    h1: 'Doação',
    summary: 'Apoie o desenvolvimento e a manutenção do GOV.RP.',
  },
  '/terms': {
    title: 'Termos de Uso - GOV.RP',
    description: 'Termos aplicáveis ao GOV.RP, sua simulação política, economia virtual, comunidade, PWA e aplicativos.',
    h1: 'Termos de Uso',
    summary: 'Termos aplicáveis à simulação política, economia virtual, comunidade e aplicativos do GOV.RP.',
  },
  '/privacy': {
    title: 'Política de Privacidade - GOV.RP',
    description: 'Como o GOV.RP trata dados na web, PWA, aplicativos, simulação política, economia, comunidade e suporte.',
    h1: 'Política de Privacidade',
    summary: 'Como o GOV.RP trata seus dados na web, nos aplicativos e na comunidade.',
  },
};

// Páginas estáticas que já existem em public/ e também entram no sitemap.
export const staticPages = ['/constituicao-govrp.html'];

// Links mostrados no HTML inicial (antes do app carregar) para os robôs navegarem.
export const navLinks = [
  ['/', 'Início'],
  ['/about', 'Sobre'],
  ['/country-info', 'O País'],
  ['/tutorial', 'Tutorial'],
  ['/faq', 'FAQ'],
  ['/community', 'Comunidade'],
  ['/docs', 'Documentação'],
  ['/constituicao-govrp.html', 'Constituição'],
  ['/register', 'Criar conta'],
];

export function fileForPath(path) {
  return path === '/' ? 'index.html' : 'seo-' + path.slice(1) + '.html';
}

export function metaForPath(pathname) {
  const path = String(pathname || '/').replace(/\/+$/, '') || '/';
  const page = Object.prototype.hasOwnProperty.call(pages, path) ? pages[path] : null;
  if (!page) {
    return {
      title: siteName,
      description: 'Governe, legisle e transforme o Brasil em um roleplay político persistente.',
      h1: siteName,
      summary: '',
      canonical: null,
      robots: 'noindex,follow',
    };
  }
  return {
    ...page,
    canonical: origin + (path === '/' ? '/' : path),
    robots: 'index,follow,max-image-preview:large',
  };
}

export function publicUrls() {
  return [...Object.keys(pages), ...staticPages].map((path) => origin + (path === '/' ? '/' : path));
}
