import {useEffect, useState, useSyncExternalStore} from 'react';
import '../photoStacks.css';
import {useNav} from '../store/nav';
import {useApp} from '../store/appStore';
import {downloadRoom} from '../lib/roomBackup';
import {DeleteAccount} from './DeleteAccount';
import {
  bringAccountRoom,
  completeSignup,
  deleteAccount,
  getAccount,
  keepRoomHere,
  onAccountChange,
  sendNow,
  sendSignInLink,
  signOut,
} from '../lib/sync';
import {onStatusChange, status as readStatus, type SyncStatus} from '../lib/sync/engine';

const PAUSED: Record<NonNullable<SyncStatus['paused']>, string> = {
  'server-has-room':
    'Your account already holds a room from another device, so nothing was sent. This room is still saved here.',
  'changed-elsewhere':
    'Your room was changed on another device. Backup is paused so neither copy is overwritten; this room is still saved here.',
  'other-account':
    'This device’s room is backed up to a different account. Sign in with that account to keep backing it up.',
  'confirm-link':
    'This sign-in did not start on this device, so nothing has been sent yet. Only back up if this is your own account.',
};

function useSyncStatus() {
  const [s, setS] = useState<SyncStatus | null>(null);
  useEffect(() => {
    let live = true;
    const update = () =>
      void readStatus().then(
        next => live && setS(next),
        () => {},
      );
    update();
    const off = onStatusChange(update);
    return () => {
      live = false;
      off();
    };
  }, []);
  return s;
}

function when(ms?: number) {
  if (!ms) return '';
  const mins = Math.round((Date.now() - ms) / 60_000);
  return mins < 1 ? 'just now' : mins < 60 ? `${mins} min ago` : new Date(ms).toLocaleString();
}

/** Sign in and back up the room to an account. Hidden unless the site has a Supabase project configured. */
export function AccountBackup() {
  const {isVisitor} = useNav();
  const {state, restoreRoom} = useApp();
  const account = useSyncExternalStore(onAccountChange, getAccount);
  const [choosing, setChoosing] = useState<'account' | 'here' | null>(null);
  const sync = useSyncStatus();
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [bornOn, setBornOn] = useState('');
  // idle -> working -> done or failed. A failure shows as an alert, a success as a status line.
  const [request, setRequest] = useState<
    {step: 'idle'} | {step: 'working'} | {step: 'done' | 'failed'; text: string}
  >({step: 'idle'});
  const busy = request.step === 'working';
  if (isVisitor || account.state === 'off') return null;

  /** Runs one account action. fn may return its own success text in place of `done`. */
  const act = async (fn: () => Promise<unknown>, done = '') => {
    setRequest({step: 'working'});
    try {
      const said = await fn();
      setRequest({step: 'done', text: typeof said === 'string' && said ? said : done});
    } catch (e) {
      setRequest({
        step: 'failed',
        text: e instanceof Error ? e.message : 'Something went wrong. Your room here is unchanged.',
      });
    }
  };

  const remove = (
    <DeleteAccount
      busy={busy}
      onDelete={() => void act(deleteAccount, 'Your account is deleted. Your room is still on this device.')}
    />
  );

  return (
    <details className="ks-backup">
      <summary>Back up to your account</summary>
      {account.state === 'signed-out' && (
        <form
          onSubmit={e => {
            e.preventDefault();
            void act(() => sendSignInLink(email.trim()), 'Check your email for a sign-in link.');
          }}
        >
          <p>Sign in to keep a copy of your room online and open it on another device.</p>
          <label className="block my-2">
            Email
            <input
              type="email"
              required
              autoComplete="email"
              className="block w-full"
              value={email}
              onChange={e => setEmail(e.target.value)}
            />
          </label>
          <button className="ks-tool" disabled={busy}>
            Email me a sign-in link
          </button>
          <p>
            <a className="underline" href="/privacy.html" target="_blank" rel="noreferrer">
              What we keep, and how to delete it
            </a>
          </p>
        </form>
      )}
      {account.state === 'needs-profile' && (
        <form
          onSubmit={e => {
            e.preventDefault();
            void act(() => completeSignup(username.trim(), displayName.trim(), bornOn));
          }}
        >
          <p>Signed in as {account.email}. One more step: choose how friends will find you.</p>
          <label className="block my-2">
            Username (letters, numbers and _ only)
            <input
              required
              pattern="[A-Za-z0-9_]{3,24}"
              className="block w-full"
              value={username}
              onChange={e => setUsername(e.target.value)}
            />
          </label>
          <label className="block my-2">
            Display name
            <input
              required
              maxLength={60}
              className="block w-full"
              value={displayName}
              onChange={e => setDisplayName(e.target.value)}
            />
          </label>
          <label className="block my-2">
            Birth date (kept private; Keepsake is for ages 13 and up)
            <input
              type="date"
              required
              className="block w-full"
              value={bornOn}
              onChange={e => setBornOn(e.target.value)}
            />
          </label>
          <button className="ks-tool" disabled={busy}>
            Create my account
          </button>
          <button type="button" className="ks-tool" onClick={() => void act(signOut)}>
            Sign out
          </button>
        </form>
      )}
      {account.state === 'needs-profile' && remove}
      {account.state === 'signed-in' && (
        <>
          <p>Signed in{account.username ? ` as @${account.username}` : ''}.</p>
          <p role="status">
            {!sync
              ? 'Checking backup…'
              : sync.paused
                ? PAUSED[sync.paused]
                : !sync.linked
                  ? 'Getting ready to back up…'
                  : sync.pending
                    ? `${sync.pending} change${sync.pending === 1 ? '' : 's'} waiting to be backed up.${
                        sync.lastError ? ' Will retry when the connection is back.' : ''
                      }`
                    : // Right after signing in, the room is linked a moment before its changes are queued.
                      !sync.lastSyncedAt
                      ? 'Getting ready to back up…'
                      : `Backed up ${when(sync.lastSyncedAt)}.`}
          </p>
          {sync?.paused === 'confirm-link' && (
            <button
              className="ks-tool"
              disabled={busy}
              onClick={() => void act(keepRoomHere, 'Backing up the room on this device.')}
            >
              Back up this room to {account.username ? `@${account.username}` : 'this account'}
            </button>
          )}
          {(sync?.paused === 'server-has-room' || sync?.paused === 'changed-elsewhere') && (
            <div className="ks-restore-preview">
              <strong>Which room should this device use?</strong>
              {choosing === null && (
                <>
                  <button className="ks-tool" disabled={busy} onClick={() => setChoosing('account')}>
                    Use the room from my account
                  </button>
                  <button className="ks-tool" disabled={busy} onClick={() => setChoosing('here')}>
                    Keep the room on this device
                  </button>
                </>
              )}
              {choosing === 'account' && (
                <>
                  <p>
                    This replaces the room on this device with the one in your account. We’ll download a
                    backup file of this device’s room first, so nothing here is lost.
                  </p>
                  <button
                    className="ks-tool"
                    disabled={busy}
                    onClick={() =>
                      void act(async () => {
                        await downloadRoom(state);
                        const {missing} = await bringAccountRoom(restoreRoom);
                        setChoosing(null);
                        return missing
                          ? `Your room is here. ${missing} item${missing === 1 ? '' : 's'} could not come over yet (still processing or not backed up); they are still on your other device.`
                          : 'Your room from your account is here.';
                      })
                    }
                  >
                    Back up this room, then use my account’s room
                  </button>
                  <button className="ks-tool" disabled={busy} onClick={() => setChoosing(null)}>
                    Cancel
                  </button>
                </>
              )}
              {choosing === 'here' && (
                <>
                  <p>
                    This device’s room becomes the one in your account: its look and settings replace the
                    account’s. Books and photos that are only in your account stay there.
                  </p>
                  <button
                    className="ks-tool"
                    disabled={busy}
                    onClick={() =>
                      void act(async () => {
                        await keepRoomHere();
                        setChoosing(null);
                      }, 'Backing up the room on this device.')
                    }
                  >
                    Back up this device’s room
                  </button>
                  <button className="ks-tool" disabled={busy} onClick={() => setChoosing(null)}>
                    Cancel
                  </button>
                </>
              )}
            </div>
          )}
          {!!sync?.problems.length && (
            <ul className="text-sm">
              {sync.problems.slice(-3).map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          )}
          <button className="ks-tool" disabled={busy} onClick={() => void act(() => sendNow(true))}>
            Back up now
          </button>
          <button className="ks-tool" disabled={busy} onClick={() => void act(signOut)}>
            Sign out
          </button>
          <p className="text-sm">Signing out keeps your room on this device.</p>
          {remove}
        </>
      )}
      {request.step === 'failed' && (
        <p role="alert" className="ks-import-problem">
          {request.text}
        </p>
      )}
      {request.step === 'done' && request.text && <p role="status">{request.text}</p>}
    </details>
  );
}
