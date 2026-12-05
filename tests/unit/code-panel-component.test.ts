import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { describe, expect, it } from 'vitest';
import CodePanel from '../../src/components/CodePanel.astro';

describe('CodePanel', () => {
  it('renders typed lines without executing external markup', async () => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(CodePanel, {
      props: { lines: [{ id: 'post', tokens: [{ text: '<script>alert(1)</script>', syntax: 'text' }] }] },
    });
    expect(html).toContain('data-line-id="post"');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>alert(1)</script>');
  });
});
