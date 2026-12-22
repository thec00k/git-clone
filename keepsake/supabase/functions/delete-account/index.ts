// Supabase Edge Function (Deno): deletes the account of whoever calls it, and everything stored in it.
// Files go first, because they can only be removed through the Storage API: if that fails the account stays and
// the person can try again. Deleting the sign-in then removes every database row (on delete cascade).
import {createClient} from 'npm:@supabase/supabase-js@2';

// The app calls this from the browser, so every answer carries CORS headers and the preflight is answered.
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: BodyInit | null, status = 200) => new Response(body, {status, headers: cors});

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

/** Empties `<bucket>/<owner>/`. Files sit directly in that folder (see 20261010000005_storage.sql). */
async function emptyFolder(bucket: string, owner: string) {
  for (;;) {
    const {data: files, error} = await admin.storage.from(bucket).list(owner, {limit: 100});
    if (error) throw error;
    if (!files.length) return;
    const {data: removed, error: removeError} = await admin.storage
      .from(bucket)
      .remove(files.map(file => `${owner}/${file.name}`));
    if (removeError) throw removeError;
    if (!removed.length) throw new Error(`${bucket}: files could not be removed`);
  }
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return reply(null);
  if (req.method !== 'POST') return reply('use POST', 405);
  // The account is whoever is signed in (from their access token), never a value the caller sends.
  const token = req.headers.get('Authorization')?.replace(/^Bearer /, '') ?? '';
  const {data: auth} = await admin.auth.getUser(token);
  if (!auth?.user) return reply('sign in first', 401);
  const owner = auth.user.id;
  try {
    await emptyFolder('uploads', owner);
    await emptyFolder('photos', owner);
    const {error} = await admin.auth.admin.deleteUser(owner);
    if (error) throw error;
  } catch (error) {
    console.error('Account was not deleted', error);
    return reply('not deleted', 500);
  }
  return reply(null, 204);
});
