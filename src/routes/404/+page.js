// Prerendered as 404.html, which the web server returns for any unknown
// address. The page is only text and links. Without the client app nothing in
// it depends on the address it was opened at; src/hooks.server.ts makes its
// links and stylesheets absolute.
export const csr = false;
