/**
 * Robots des assistants IA (GEO, référencement dans les moteurs génératifs) : liste unique utilisée pour
 * écrire robots.txt, reconnaître les visites des robots dans les journaux et leur servir le Markdown demandé.
 *
 * La plupart de ces robots n'exécutent pas le JavaScript : ils lisent le HTML pré-rendu des pages (titre,
 * description, chiffres, FAQ, JSON-LD), /llms.txt et les versions Markdown (/mars.md). Le contenu est le même
 * pour les robots et pour les visiteurs (pas de cloaking) : seul le format change, à la demande (Accept).
 */

export interface AiBot {
  /** Jeton de robots.txt (et du User-Agent, sauf pour les jetons de contrôle seuls). */
  token: string;
  /** Société. */
  owner: string;
  /** Rôle : entraînement, index de recherche, lecture à la demande d'un utilisateur, ou jeton de contrôle seul. */
  role: 'entraînement' | 'recherche' | 'à la demande' | 'contrôle';
}

/** Robots IA autorisés sur les pages publiques (l'API reste fermée). */
export const AI_BOTS: readonly AiBot[] = Object.freeze([
  { token: 'ClaudeBot', owner: 'Anthropic', role: 'entraînement' },
  { token: 'Claude-SearchBot', owner: 'Anthropic', role: 'recherche' },
  { token: 'Claude-User', owner: 'Anthropic', role: 'à la demande' },
  { token: 'GPTBot', owner: 'OpenAI', role: 'entraînement' },
  { token: 'OAI-SearchBot', owner: 'OpenAI', role: 'recherche' },
  { token: 'ChatGPT-User', owner: 'OpenAI', role: 'à la demande' },
  { token: 'PerplexityBot', owner: 'Perplexity', role: 'recherche' },
  { token: 'Perplexity-User', owner: 'Perplexity', role: 'à la demande' },
  { token: 'Google-Extended', owner: 'Google (Gemini)', role: 'contrôle' },
  { token: 'Applebot-Extended', owner: 'Apple Intelligence', role: 'contrôle' },
  { token: 'Applebot', owner: 'Apple', role: 'recherche' },
  { token: 'Meta-ExternalAgent', owner: 'Meta', role: 'entraînement' },
  { token: 'Meta-ExternalFetcher', owner: 'Meta', role: 'à la demande' },
  { token: 'Amazonbot', owner: 'Amazon', role: 'recherche' },
  { token: 'DuckAssistBot', owner: 'DuckDuckGo', role: 'à la demande' },
  { token: 'MistralAI-User', owner: 'Mistral AI', role: 'à la demande' },
  { token: 'CCBot', owner: 'Common Crawl', role: 'entraînement' },
  { token: 'cohere-ai', owner: 'Cohere', role: 'entraînement' },
]);

/** Moteurs de recherche classiques (leurs résultats nourrissent aussi Copilot, Gemini, ChatGPT…). */
export const SEARCH_BOTS: readonly string[] = Object.freeze(['Googlebot', 'Bingbot', 'DuckDuckBot', 'YandexBot', 'Qwantbot']);

/** Robot IA d'après le User-Agent, ou null (les jetons de contrôle seuls n'apparaissent jamais dans un User-Agent). */
export function aiBotOf(userAgent: string | undefined): AiBot | null {
  const ua = String(userAgent ?? '').toLowerCase();
  if (!ua) return null;
  // Le jeton le plus long d'abord : « Claude-SearchBot » avant « ClaudeBot », « Applebot-Extended » ignoré.
  for (const bot of [...AI_BOTS].sort((a, b) => b.token.length - a.token.length)) {
    if (bot.role !== 'contrôle' && ua.includes(bot.token.toLowerCase())) return bot;
  }
  return null;
}

/** robots.txt du site : tout le public ouvert, l'API fermée, un groupe nommé pour chaque robot IA et de recherche. */
export function renderRobotsTxt(siteUrl: string): string {
  const closed = ['Disallow: /api/'];
  const lines = [
    '# Go白ناन्टех (Gobai Space) — règles d’exploration',
    `# Résumé pour les assistants IA : ${siteUrl}/llms.txt (tout le site : ${siteUrl}/llms-full.txt)`,
    '# Chaque page existe aussi en Markdown : ajouter .md à l’adresse (ex. /mars.md).',
    '',
    'User-agent: *',
    'Allow: /',
    ...closed,
    '',
    '# Moteurs de recherche',
    ...SEARCH_BOTS.map((t) => `User-agent: ${t}`),
    'Allow: /',
    ...closed,
    '',
    '# Assistants IA : entraînement, recherche et lecture à la demande',
    ...AI_BOTS.map((b) => `User-agent: ${b.token}`),
    'Allow: /',
    'Allow: /llms.txt',
    'Allow: /llms-full.txt',
    ...closed,
    '',
    `Sitemap: ${siteUrl}/sitemap.xml`,
  ];
  return `${lines.join('\n')}\n`;
}

/** Le client préfère-t-il du Markdown au HTML (en-tête Accept, ex. « text/markdown, text/html;q=0.5 ») ? */
export function prefersMarkdown(accept: string | undefined): boolean {
  const q = (type: string): number => {
    for (const part of String(accept ?? '').toLowerCase().split(',')) {
      const [mime, ...params] = part.trim().split(';');
      if (mime.trim() !== type) continue;
      const qp = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
      return qp ? Number(qp.slice(2)) || 0 : 1;
    }
    return -1;
  };
  const md = q('text/markdown');
  return md > 0 && md >= q('text/html');
}
