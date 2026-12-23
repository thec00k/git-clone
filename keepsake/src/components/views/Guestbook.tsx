import {useState} from 'react';
import {PenLine} from 'lucide-react';
import {useApp} from '../../store/appStore';
import {useNav} from '../../store/nav';
import {VIEW_AS_LABEL} from '../../lib/permissions';
import {ViewShell} from './ViewShell';

export function Guestbook() {
  const {state, addGuestEntry} = useApp();
  const {viewAs} = useNav();
  const [author, setAuthor] = useState(
    viewAs === 'owner' ? state.profile.displayName : VIEW_AS_LABEL[viewAs],
  );
  const [message, setMessage] = useState('');
  const [deskCopy, setDeskCopy] = useState(false);
  const [signed, setSigned] = useState(false);

  const sign = () => {
    if (!message.trim()) return;
    addGuestEntry(author.trim() || 'A friend', message.trim(), deskCopy);
    setSigned(true);
    setMessage('');
  };

  return (
    <ViewShell title="The guest book" subtitle="a quiet hello, no comment threads">
      <div className="ks-guestbook">
        <ul className="ks-guestbook-notes">
          {state.guestbook.map(g => (
            <li key={g.id}>
              <p className="ks-guestbook-note">{g.message}</p>
              <p className="ks-guestbook-by">
                {g.author} · {new Date(g.createdAt).toLocaleDateString()}
              </p>
            </li>
          ))}
          {state.guestbook.length === 0 && <li className="ks-guestbook-by">No one has signed yet.</li>}
        </ul>

        <div className="ks-guestbook-sign">
          <input
            name="message"
            aria-label="Guest book note"
            className="ks-guestbook-note"
            placeholder="leave a note…"
            value={message}
            maxLength={160}
            onChange={e => setMessage(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && sign()}
          />
          <div className="flex flex-wrap items-center gap-3">
            <input
              name="author"
              aria-label="Your name"
              placeholder="your name"
              maxLength={60}
              value={author}
              onChange={e => setAuthor(e.target.value)}
            />
            <button className="ks-tool ks-tool--accent" onClick={sign}>
              <PenLine size={16} /> Sign
            </button>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={deskCopy} onChange={e => setDeskCopy(e.target.checked)} /> Leave a
            copy on the desk, as a surprise for a later visit
          </label>
          {signed && (
            <p role="status" className="text-sm">
              Your message is in the guestbook{deskCopy ? ' and a desk copy has been requested' : ''}.
            </p>
          )}
        </div>
      </div>
    </ViewShell>
  );
}
