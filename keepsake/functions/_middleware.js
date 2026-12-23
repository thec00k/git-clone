// Shared-password lock for the private test site. Cloudflare Pages runs this before every request.
// The password is the SITE_PASSWORD secret in the Pages project; without it the site stays locked.
// Changing the password signs everyone out. Delete this file to open the site to everyone.
const COOKIE = 'keepsake_pass';
const THIRTY_DAYS = 60 * 60 * 24 * 30;
// Browsers ask for these without cookies, and they hold nothing private.
const OPEN = new Set(['/favicon.svg', '/manifest.webmanifest']);

const encode = text => new TextEncoder().encode(text);

async function sign(password) {
  const key = await crypto.subtle.importKey('raw', encode(password), {name: 'HMAC', hash: 'SHA-256'}, false, [
    'sign',
  ]);
  const signature = await crypto.subtle.sign('HMAC', key, encode('keepsake test site'));
  return [...new Uint8Array(signature)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

function same(a, b) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

const page = message => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Keepsake</title>
<link rel="icon" href="/favicon.svg">
<style>
  body {margin: 0; min-height: 100vh; display: grid; place-items: center; background: #2a1c14; color: #3b2a1e; font: 17px/1.5 Georgia, serif}
  main {box-sizing: border-box; width: min(360px, calc(100vw - 32px)); padding: 32px; background: #f6ecd8; border-radius: 4px; box-shadow: 0 12px 40px #0008}
  h1 {margin: 0; font-size: 30px; font-weight: 600}
  p {margin: 8px 0 20px}
  .what {margin-bottom: 8px; font-size: 20px; line-height: 1.35}
  label {display: block; margin-bottom: 6px}
  input, button {box-sizing: border-box; width: 100%; padding: 12px; border-radius: 4px; font: inherit}
  input {border: 1px solid #8a6f55; background: #fffaf0; color: inherit}
  button {margin-top: 12px; border: 0; background: #35513f; color: #fffaf0; cursor: pointer}
  :focus-visible {outline: 3px solid #b8662e; outline-offset: 2px}
  [role=alert] {margin: 12px 0 0; color: #96281b}
</style>
</head>
<body>
<main>
  <h1>Keepsake</h1>
  <p class="what">Turn your photos into scrapbooks, in a cozy room of your own.</p>
  <p>Open to invited friends for now.</p>
  <form method="post">
    <label for="password">Password</label>
    <input id="password" name="password" type="password" autocomplete="current-password" required autofocus>
    <button>Come in</button>
    ${message ? `<p role="alert">${message}</p>` : ''}
  </form>
</main>
</body>
</html>`;

const locked = (message = '') =>
  new Response(page(message), {
    status: 401,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
    },
  });

export async function onRequest({request, env, next}) {
  const url = new URL(request.url);
  if (OPEN.has(url.pathname)) return next();
  if (!env.SITE_PASSWORD) return locked('The password has not been set up yet.');

  const pass = await sign(env.SITE_PASSWORD);
  const cookie = (request.headers.get('Cookie') ?? '')
    .split('; ')
    .find(part => part.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);
  if (cookie && same(cookie, pass)) return next();
  if (request.method !== 'POST') return locked();

  const form = await request.formData().catch(() => null);
  const attempt = form?.get('password');
  if (typeof attempt !== 'string' || !same(await sign(attempt || ' '), pass)) {
    return locked('That password didn’t work. Please try again.');
  }
  return new Response(null, {
    status: 303,
    headers: {
      Location: url.pathname + url.search,
      'Cache-Control': 'no-store',
      'Set-Cookie': `${COOKIE}=${pass}; Path=/; Max-Age=${THIRTY_DAYS}; HttpOnly; Secure; SameSite=Lax`,
    },
  });
}
