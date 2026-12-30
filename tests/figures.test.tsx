import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FIGS } from '@/generated/figures';

/** The types of the props are checked by tsc. This catches what types cannot: missing ids, bad geometry, crashes. */
describe('figures in the content', () => {
  it.each(FIGS.map((f) => [f.at, f.el] as const))('%s can be drawn', (_at, el) => {
    const html = renderToStaticMarkup(el); expect(html.length).toBeGreaterThan(60); expect(html).not.toMatch(/="[^"]*(NaN|undefined|Infinity)|>undefined<|\[object Object\]/);
  });
});
