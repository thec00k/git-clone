// Saves one feedback note from the test site. The shared-password lock in ../_middleware.js runs first,
// so only invited people reach this. The table is described in cloudflare/feedback.sql.
const KINDS = new Set(['broken', 'confusing', 'idea', 'love']);

const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

export async function onRequestPost({request, env}) {
  const note = await request.json().catch(() => null);
  const message = text(note?.message, 2000);
  if (!message || !KINDS.has(note.kind)) return Response.json({saved: false}, {status: 400});

  try {
    await env.FEEDBACK_DB.prepare(
      'INSERT INTO feedback (kind, message, name, place, screen, browser) VALUES (?, ?, ?, ?, ?, ?)',
    )
      .bind(
        note.kind,
        message,
        text(note.name, 60),
        text(note.place, 60),
        text(note.screen, 20),
        text(request.headers.get('User-Agent'), 300),
      )
      .run();
  } catch (error) {
    console.error('Feedback was not saved', error);
    return Response.json({saved: false}, {status: 503});
  }
  return Response.json({saved: true});
}
