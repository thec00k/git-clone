// Every update renames the files in /assets/. A page opened during an update can ask for a name that is gone, and
// Cloudflare Pages answers with index.html, which phones would then keep for a year. Send a plain "not found" instead.
export async function onRequest({next}) {
  const response = await next();
  if (!response.headers.get('Content-Type')?.startsWith('text/html')) return response;
  return new Response('Not found', {status: 404, headers: {'Cache-Control': 'no-store'}});
}
