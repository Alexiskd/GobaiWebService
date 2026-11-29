// Robots des assistants IA : reconnaissance, robots.txt, préférence pour le Markdown.
import { AI_BOTS, aiBotOf, prefersMarkdown, renderRobotsTxt } from './ai-bots';

describe('robots IA (GEO)', () => {
  it('reconnaît les robots IA dans le User-Agent', () => {
    expect(aiBotOf('Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)')?.token).toBe('ClaudeBot');
    expect(aiBotOf('Mozilla/5.0 (compatible; Claude-SearchBot/1.0)')?.token).toBe('Claude-SearchBot');
    expect(aiBotOf('Mozilla/5.0 AppleWebKit/537.36; compatible; GPTBot/1.2; +https://openai.com/gptbot')?.owner).toBe('OpenAI');
    expect(aiBotOf('Mozilla/5.0 (compatible; PerplexityBot/1.0)')?.role).toBe('recherche');
    expect(aiBotOf('Mozilla/5.0 (iPhone) Safari/604.1')).toBeNull();
    expect(aiBotOf(undefined)).toBeNull();
  });

  it('écrit un robots.txt qui ouvre le site aux IA et ferme l’API', () => {
    const txt = renderRobotsTxt('https://www.gobaispace.com');
    for (const b of AI_BOTS) expect(txt).toContain(`User-agent: ${b.token}\n`);
    expect(txt).toContain('Disallow: /api/');
    expect(txt).not.toMatch(/Disallow: \/\s*$/m);
    expect(txt).toContain('Sitemap: https://www.gobaispace.com/sitemap.xml');
    expect(txt).toContain('/llms.txt');
  });

  it('suit la préférence de format de l’en-tête Accept', () => {
    expect(prefersMarkdown('text/markdown')).toBe(true);
    expect(prefersMarkdown('text/markdown, text/html;q=0.5')).toBe(true);
    expect(prefersMarkdown('text/html,application/xhtml+xml,*/*;q=0.8')).toBe(false);
    expect(prefersMarkdown('text/html, text/markdown;q=0.3')).toBe(false);
    expect(prefersMarkdown(undefined)).toBe(false);
  });
});
