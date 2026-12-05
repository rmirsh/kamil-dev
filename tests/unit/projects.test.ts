import { describe, expect, it } from 'vitest';
import { getPublishedCases, sortRepositories } from '../../src/lib/projects';

describe('projects', () => {
  it('keeps the existing stars then updated-at repository ordering', () => {
    const repos = [
      { name: 'older', stargazers_count: 2, updated_at: '2025-01-01' },
      { name: 'popular', stargazers_count: 5, updated_at: '2024-01-01' },
      { name: 'newer', stargazers_count: 2, updated_at: '2026-01-01' },
    ];
    expect(sortRepositories(repos).map(repo => repo.name)).toEqual(['popular', 'newer', 'older']);
  });

  it('filters drafts and sorts published cases without inventing an empty section', () => {
    expect(getPublishedCases([])).toEqual([]);
    const cases = [
      { id: 'draft', order: 1, published: false },
      { id: 'second', order: 2, published: true },
      { id: 'first', order: 1, published: true },
    ];
    expect(getPublishedCases(cases).map(item => item.id)).toEqual(['first', 'second']);
  });
});
