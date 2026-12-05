import type { CodeLine, CodeToken, Language, SyntaxRole } from '../lib/code-panel';

const token = (text: string, syntax?: SyntaxRole, lang?: Language, href?: string): CodeToken => ({ text, syntax, lang, href });
const line = (id: string, tokens: CodeToken[], target?: string): CodeLine => ({ id, tokens, target });
const tag = (name: string, closing = false) => [
  token(closing ? '</' : '<', 'bracket'),
  token(name, 'tag'),
  token('>', 'bracket'),
];

export const projectsCodeLines = [
  line('projects-section', [...tag('section').slice(0, 2), token(' class=', 'bracket'), token('"projects"', 'string'), token('>', 'bracket')]),
  line('projects-list', [token('  '), ...tag('ul').slice(0, 2), token(' class=', 'bracket'), token('"repo-list"', 'string'), token('>', 'bracket')]),
  line('projects-item', [token('    '), ...tag('li')]),
  line('projects-link', [token('      '), ...tag('a').slice(0, 2), token(' href=', 'bracket'), token('"..."', 'string'), token('>', 'bracket')]),
  line('projects-name', [token('        repo-name', 'text')]),
  line('projects-link-close', [token('      '), ...tag('a', true)]),
  line('projects-item-close', [token('    '), ...tag('li', true)]),
  line('projects-more', [token('    <!-- ... -->', 'comment')]),
  line('projects-list-close', [token('  '), ...tag('ul', true)]),
  line('projects-close', tag('section', true)),
];

export const notFoundCodeLines = [
  line('not-found-file', [token('<!-- 404.astro -->', 'comment')]),
  line('not-found-space', [token('')]),
  line('not-found-message', [token('<!-- file not found -->', 'comment')]),
  line('not-found-error', [token('<!-- errno: ENOENT -->', 'comment')]),
];

interface BlogCodePost {
  slug: string;
  title: string;
  titleRu?: string;
  blurb: string;
  blurbRu?: string;
  date: Date;
  tags?: string[];
}

export function createBlogIndexCodeLines(posts: BlogCodePost[]): CodeLine[] {
  return [
    line('blog-section', [...tag('section').slice(0, 2), token(' class=', 'bracket'), token('"blog"', 'string'), token('>', 'bracket')]),
    line('blog-list', [token('  '), ...tag('ul').slice(0, 2), token(' class=', 'bracket'), token('"post-list"', 'string'), token('>', 'bracket')]),
    ...posts.map(post => line(`post-${post.slug}`, [
      token('    '),
      ...tag('li'),
      ...tag('a').slice(0, 2),
      token('>', 'bracket'),
      token(post.title, 'text', 'en', `/blog/${post.slug}`),
      token(post.titleRu ?? post.title, 'text', 'ru', `/blog/${post.slug}`),
      ...tag('a', true),
      ...tag('li', true),
    ])),
    line('blog-list-close', [token('  '), ...tag('ul', true)]),
    line('blog-close', tag('section', true)),
  ];
}

export function createPostCodeLines(post: BlogCodePost): CodeLine[] {
  const lines = [
    line('frontmatter-start', [token('---', 'comment')]),
    line('frontmatter-title', [token('title', 'attr'), token(': ', 'bracket'), token(`"${post.title}"`, 'string', 'en'), token(`"${post.titleRu ?? post.title}"`, 'string', 'ru')]),
    line('frontmatter-date', [token('date', 'attr'), token(':  ', 'bracket'), token(post.date.toISOString().slice(0, 10), 'string')]),
    line('frontmatter-blurb', [token('blurb', 'attr'), token(': ', 'bracket'), token(`"${post.blurb}"`, 'string', 'en'), token(`"${post.blurbRu ?? post.blurb}"`, 'string', 'ru')]),
  ];
  if (post.tags?.length) {
    lines.push(line('frontmatter-tags', [token('tags', 'attr'), token(':', 'bracket')]));
    post.tags.forEach((tagName, index) => lines.push(line(`frontmatter-tag-${index}`, [token('  - ', 'bracket'), token(tagName, 'string')])));
  }
  lines.push(
    line('frontmatter-end', [token('---', 'comment')]),
    line('post-space', [token('')]),
    line('post-heading', [token(`# ${post.title}`, 'text', 'en'), token(`# ${post.titleRu ?? post.title}`, 'text', 'ru')]),
    line('post-content-space', [token('')]),
    line('post-content-comment', [token('// content follows', 'comment')]),
  );
  return lines;
}
