import { describe, expect, it } from 'vitest';
import { homeCodeLines, homePanelDetails, stackGroups } from '../../src/data/home-panel';

describe('home panel data', () => {
  it('uses AI, Backend and Infrastructure with all specified technologies', () => {
    expect(stackGroups.map(group => group.id)).toEqual(['ai', 'backend', 'infrastructure']);
    expect(stackGroups.flatMap(group => group.technologies.map(tech => tech.name))).toEqual([
      'OpenAI API', 'LangGraph', 'LangChain', 'MCP', 'RAG', 'pgvector', 'DeepEval',
      'Python', 'FastAPI', 'Django', 'Pydantic', 'SQLAlchemy', 'PostgreSQL', 'Kafka', 'RabbitMQ', 'Redis', 'Celery', 'Airflow',
      'Docker', 'Kubernetes', 'Helm', 'pytest', 'OpenTelemetry',
    ]);
  });

  it('gives every controllable target localized details and at least one code line', () => {
    const targets = new Set(homeCodeLines.map(line => line.target).filter(Boolean));
    for (const target of ['stack-ai', 'stack-backend', 'stack-infrastructure', 'action-cv', 'contact-email', 'contact-github', 'contact-linkedin']) {
      expect(targets.has(target)).toBe(true);
      expect(homePanelDetails[target].lines.length).toBeGreaterThan(0);
      expect(homePanelDetails[target].lines.length).toBeLessThanOrEqual(3);
    }
    expect(targets.has('action-projects')).toBe(false);
    expect(homePanelDetails['action-projects']).toBeUndefined();
    for (const group of stackGroups) {
      for (const tech of group.technologies) {
        expect(targets.has(tech.target)).toBe(true);
        expect(homePanelDetails[tech.target].label.en).toContain(tech.name);
      }
    }
  });

  it('represents the home panel as syntax-highlighted HTML-like markup', () => {
    const tokens = homeCodeLines.flatMap(line => line.tokens);
    expect(tokens).toContainEqual({ text: 'section', syntax: 'tag' });
    expect(tokens).toContainEqual({ text: 'class', syntax: 'attr' });
    expect(tokens).toContainEqual({ text: '"about"', syntax: 'string' });
    expect(tokens).toContainEqual({ text: '<', syntax: 'bracket' });
    expect(tokens).toContainEqual({ text: '<!-- index.astro -->', syntax: 'comment' });
  });

  it('uses the current LinkedIn profile in the code panel', () => {
    const linkedin = homeCodeLines.find(line => line.target === 'contact-linkedin');
    expect(linkedin?.tokens.map(token => token.text).join('')).toContain('linkedin.com/in/kamil-ai-engineer');
    expect(linkedin?.tokens.map(token => token.text).join('')).not.toContain('kamil-ayupov-79261a289');
  });
});
