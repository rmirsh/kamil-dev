import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { describe, expect, it } from 'vitest';
import ProjectCase from '../../src/components/ProjectCase.astro';
import type { ProjectCase as ProjectCaseData } from '../../src/data/cases';

const fixture: ProjectCaseData = {
  id: 'verified-fixture',
  title: { en: 'Verified fixture', ru: 'Проверочный пример' },
  summary: { en: 'Summary', ru: 'Краткое описание' },
  task: { en: 'Task', ru: 'Задача' },
  role: { en: 'Role', ru: 'Роль' },
  architecture: { en: 'Architecture', ru: 'Архитектура' },
  stack: ['Python', 'FastAPI'],
  results: [{ en: 'Verified result', ru: 'Подтверждённый результат' }],
  repositoryUrl: 'https://github.com/rmirsh/example',
  demoUrl: 'https://example.com',
  articleUrl: '/blog/hello-world',
  order: 1,
  published: true,
};

describe('ProjectCase', () => {
  it('renders all sections in order and all optional links', async () => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(ProjectCase, { props: { case: fixture } });
    const classes = ['case-summary', 'case-task', 'case-role', 'case-architecture', 'case-stack', 'case-results'];
    const positions = classes.map(className => html.indexOf(className));
    expect(positions.every(position => position >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(html).toContain('href="https://github.com/rmirsh/example"');
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('href="/blog/hello-world"');
  });

  it('omits empty results and link containers', async () => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(ProjectCase, {
      props: { case: { ...fixture, results: [], repositoryUrl: undefined, demoUrl: undefined, articleUrl: undefined } },
    });
    expect(html).not.toContain('case-results');
    expect(html).not.toContain('case-links');
  });
});
