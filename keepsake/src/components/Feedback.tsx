import {useRef, useState, type FormEvent} from 'react';
import {MessageSquareHeart} from 'lucide-react';
import {useApp} from '../store/appStore';
import {useNav} from '../store/nav';
import {useFocusTrap} from '../hooks/useFocusTrap';

const KINDS = [
  {id: 'broken', label: 'Something broke'},
  {id: 'confusing', label: 'I got confused'},
  {id: 'idea', label: 'I have an idea'},
  {id: 'love', label: 'I love this'},
];

const EMPTY = {kind: '', message: '', name: ''};

/** The feedback tab on every screen of the test site. Notes go to functions/api/feedback.js. */
export function Feedback() {
  const {touring, view} = useNav();
  const [open, setOpen] = useState(false);
  // Kept here so closing the form by accident does not lose what was typed.
  const [note, setNote] = useState(EMPTY);
  if (touring) return null;
  return (
    <>
      <button
        className="ks-feedback-tab"
        data-view={view}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <MessageSquareHeart size={18} aria-hidden="true" /> Give feedback
      </button>
      {open && <FeedbackForm note={note} setNote={setNote} onClose={() => setOpen(false)} />}
    </>
  );
}

function FeedbackForm({
  note,
  setNote,
  onClose,
}: {
  note: typeof EMPTY;
  setNote: (note: typeof EMPTY) => void;
  onClose: () => void;
}) {
  const {environment} = useApp();
  const {view} = useNav();
  const panelRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'writing' | 'sending' | 'sent' | 'failed' | 'locked'>('writing');
  useFocusTrap(panelRef, onClose);

  const send = async (event: FormEvent) => {
    event.preventDefault();
    setStatus('sending');
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          ...note,
          place: `${view}, ${environment.roomTheme ?? 'woodland'}`,
          screen: `${window.innerWidth}x${window.innerHeight}`,
        }),
      });
      if (response.status === 401) return setStatus('locked');
      const result = response.ok ? await response.json() : null;
      if (!result?.saved) return setStatus('failed');
      setNote({...EMPTY, name: note.name});
      setStatus('sent');
    } catch {
      setStatus('failed');
    }
  };

  return (
    <div className="ks-feedback-overlay" onClick={onClose}>
      <div
        ref={panelRef}
        className="ks-panel ks-feedback"
        role="dialog"
        aria-modal="true"
        aria-label="Give feedback"
        onClick={e => e.stopPropagation()}
      >
        {status === 'sent' ? (
          <div role="status">
            <h2>Thank you!</h2>
            <p>Your note was sent. Send as many as you like.</p>
            <button className="ks-tool ks-tool--accent" autoFocus onClick={onClose}>
              Back to Keepsake
            </button>
          </div>
        ) : (
          <form onSubmit={e => void send(e)}>
            <h2>How is Keepsake so far?</h2>
            <fieldset>
              <legend>What kind of note is it?</legend>
              {KINDS.map(kind => (
                <label key={kind.id}>
                  <input
                    type="radio"
                    name="kind"
                    value={kind.id}
                    required
                    checked={note.kind === kind.id}
                    onChange={() => setNote({...note, kind: kind.id})}
                  />
                  {kind.label}
                </label>
              ))}
            </fieldset>
            <label htmlFor="ks-feedback-message">Tell us about it</label>
            <textarea
              id="ks-feedback-message"
              rows={5}
              maxLength={2000}
              required
              value={note.message}
              onChange={e => setNote({...note, message: e.target.value})}
            />
            <label htmlFor="ks-feedback-name">Your name (optional)</label>
            <input
              id="ks-feedback-name"
              maxLength={60}
              autoComplete="given-name"
              value={note.name}
              onChange={e => setNote({...note, name: e.target.value})}
            />
            <p className="ks-feedback-small">
              We also get the screen you’re on, your window size and your browser type. Your photos and books
              are not sent.
            </p>
            <p role="alert">
              {status === 'failed' && 'Your note was not sent. Please check your connection and try again.'}
              {status === 'locked' &&
                'Your note was not sent because the site needs its password again. Copy your note, then reload the page.'}
            </p>
            <div className="ks-feedback-actions">
              <button type="button" className="ks-tool" onClick={onClose}>
                Not now
              </button>
              <button className="ks-tool ks-tool--accent" disabled={status === 'sending'}>
                {status === 'sending' ? 'Sending…' : 'Send feedback'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
