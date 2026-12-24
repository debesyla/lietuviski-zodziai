import { render } from '@testing-library/svelte/svelte5';
import { afterNavigate } from '$app/navigation';
import { beforeEach, vi } from 'vitest';
import { isSingleWord, normalizeWordQuery, readWordQuery } from '../../src/lib/word-query';
import WordQueryProbe from './fixtures/WordQueryProbe.svelte';

function mount(url) {
  window.history.replaceState(null, '', url);
  const onrestore = vi.fn();
  let address;
  const view = render(WordQueryProbe, { onrestore, onready: (value) => { address = value; } });
  return { ...view, address, onrestore, navigated: vi.mocked(afterNavigate).mock.lastCall[0] };
}

// The browser changes the address before it fires popstate.
function goTo(url) {
  window.history.replaceState(null, '', url);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

beforeEach(() => vi.clearAllMocks());

it('normalizes a word without changing its case', () => {
  expect(normalizeWordQuery(' Meile\u0307 ')).toBe('Meilė');
  expect(isSingleWord(' meilė ')).toBe(true);
  expect(isSingleWord('kai-kas')).toBe(true);
  expect(isSingleWord('meilė ir')).toBe(false);
  expect(isSingleWord('  ')).toBe(false);
});

it('pushes one history entry per new word and keeps other parameters and the path', () => {
  const { address } = mount('/zodziai/zanru-profilis?source=a');
  const entries = window.history.length;
  address.push(' meilė ');
  expect(window.location.pathname + window.location.search).toBe('/zodziai/zanru-profilis?source=a&q=meil%C4%97');
  address.push('meilė');
  expect(window.history.length).toBe(entries + 1);
  address.push('');
  expect(window.location.search).toBe('?source=a');
});

it('adds no entry for the word a differently spelled link already opened', () => {
  const url = `/sintakse?q=${encodeURIComponent(' meile\u0307 ')}`;
  const { address } = mount(url);
  const entries = window.history.length;
  address.push(readWordQuery());
  expect(window.history.length).toBe(entries);
  expect(window.location.search).toBe(url.slice('/sintakse'.length));
  address.push('');
  expect(window.location.search).toBe('');
});

it('replaces the entry and writes other parameters beside the word', () => {
  const { address } = mount('/');
  const entries = window.history.length;
  address.replace('na');
  address.replace('namas', { source: 'b' });
  expect(window.location.search).toBe('?q=namas&source=b');
  expect(window.history.length).toBe(entries);
});

it('restores the word on back, forward and same-page links, but not for its own writes', () => {
  const { address, onrestore, navigated } = mount('/sintakse?q=kalba');
  navigated();
  expect(onrestore).not.toHaveBeenCalled();
  address.push('žmogus');
  navigated();
  expect(onrestore).not.toHaveBeenCalled();

  goTo('/sintakse?q=kalba');
  expect(onrestore).toHaveBeenLastCalledWith('kalba');
  window.history.replaceState(null, '', '/sintakse');
  navigated();
  expect(onrestore).toHaveBeenLastCalledWith('');
  expect(onrestore).toHaveBeenCalledTimes(2);
});

it('leaves the address alone once it belongs to another page', () => {
  const { address, onrestore, unmount } = mount('/sintakse?q=kalba');
  goTo('/zanru-profilis?q=meilė');
  address.replace('kalba');
  expect(onrestore).not.toHaveBeenCalled();
  expect(readWordQuery()).toBe('meilė');
  unmount();
  goTo('/sintakse?q=namas');
  expect(onrestore).not.toHaveBeenCalled();
});
