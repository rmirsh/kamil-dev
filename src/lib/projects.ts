export function sortRepositories<T extends { stargazers_count: number; updated_at: string }>(repos: T[]): T[] {
  return [...repos].sort((a, b) =>
    b.stargazers_count - a.stargazers_count ||
    new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
  );
}

export function getPublishedCases<T extends { published: boolean; order: number }>(cases: T[]): T[] {
  return cases.filter(item => item.published).sort((a, b) => a.order - b.order);
}
