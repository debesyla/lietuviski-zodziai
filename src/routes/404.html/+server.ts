import { base } from '$app/paths';
import template from '$lib/server/bobute-404.html?raw';

// Prerendered as 404.html, which the web server returns for any unknown
// address. It is the shared dago page, not a page of this app.
export const prerender = true;

export function GET() {
  return new Response(template.replaceAll('%base%', base), {
    headers: { 'content-type': 'text/html; charset=utf-8' }
  });
}
