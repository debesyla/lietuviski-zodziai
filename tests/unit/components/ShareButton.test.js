import { render, waitFor } from '@testing-library/svelte/svelte5';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import ShareButton from '../../../src/components/ShareButton.svelte';

const props = { text: 'Forma „ponas“ vartota dažniausiai.', href: '/blkt-profilis?q=ponas' };
const shared = `${props.text} ${new URL(props.href, window.location.href).href}`;

const setShare = (share) => Object.defineProperty(navigator, 'share', { configurable: true, value: share });

let user;
let writeText;
beforeEach(() => {
  user = userEvent.setup();
  writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
});
afterEach(() => {
  delete navigator.share;
  vi.restoreAllMocks();
});

it('opens the share sheet from the keyboard and confirms in a region that was already there', async () => {
  const share = vi.fn().mockResolvedValue();
  setShare(share);
  const { getByRole } = render(ShareButton, props);
  const status = getByRole('status');
  expect(status.textContent).toBe('');
  await user.tab();
  expect(getByRole('button', { name: 'Dalintis' })).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(share).toHaveBeenCalledWith({ text: props.text, url: new URL(props.href, window.location.href).href });
  await waitFor(() => expect(status).toHaveTextContent('Pasidalinta.'));
  expect(writeText).not.toHaveBeenCalled();
});

it.each(['AbortError', 'InvalidStateError'])('says nothing when the share sheet ends with %s', async (name) => {
  setShare(vi.fn().mockRejectedValue(new DOMException('closed', name)));
  const { getByRole, queryByRole } = render(ShareButton, props);
  await user.click(getByRole('button'));
  await new Promise((resolve) => setTimeout(resolve));
  expect(writeText).not.toHaveBeenCalled();
  expect(getByRole('status').textContent).toBe('');
  expect(queryByRole('textbox')).not.toBeInTheDocument();
});

it('copies the sentence and the address when there is no share sheet or it fails', async () => {
  const { getByRole } = render(ShareButton, props);
  await user.click(getByRole('button'));
  await waitFor(() => expect(getByRole('status')).toHaveTextContent('Nukopijuota.'));
  setShare(vi.fn().mockRejectedValue(new DOMException('blocked', 'NotAllowedError')));
  await user.click(getByRole('button'));
  await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
  expect(writeText).toHaveBeenLastCalledWith(shared);
});

it('offers selected text when copying fails too, and drops it with the next result', async () => {
  writeText.mockRejectedValue(new DOMException('denied', 'NotAllowedError'));
  const { getByRole, queryByRole, rerender } = render(ShareButton, props);
  await user.click(getByRole('button'));
  const field = await waitFor(() => getByRole('textbox', { name: 'Nepavyko nukopijuoti. Nukopijuokite patys:' }));
  expect(field).toHaveValue(shared);
  await waitFor(() => expect(field).toHaveFocus());
  expect(field.selectionEnd - field.selectionStart).toBe(shared.length);
  await rerender({ text: 'Kitas sakinys.' });
  await waitFor(() => expect(queryByRole('textbox')).not.toBeInTheDocument());
});
