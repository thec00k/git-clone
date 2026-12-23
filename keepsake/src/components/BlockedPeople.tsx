import {useEffect, useState, useSyncExternalStore} from 'react';
import {LearnMore} from './LearnMore';
import {getAccount, listBlocked, onAccountChange, unblock, type BlockedPerson} from '../lib/sync';

/** The people you blocked, with a way to unblock them. Hidden unless you are signed in. */
export function BlockedPeople() {
  const signedIn = useSyncExternalStore(onAccountChange, getAccount).state === 'signed-in';
  const [people, setPeople] = useState<BlockedPerson[] | null>(null);
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    listBlocked().then(
      list => live && setPeople(list),
      () => live && setMessage('Your blocked list could not be loaded. Check your connection and try again.'),
    );
    return () => {
      live = false;
    };
  }, [signedIn]);
  if (!signedIn) return null;

  const lift = async (person: BlockedPerson) => {
    try {
      await unblock(person.id);
      setPeople(list => list?.filter(p => p.id !== person.id) ?? null);
      setMessage(`${person.display_name} is unblocked.`);
    } catch {
      setMessage(`${person.display_name} is still blocked. Check your connection and try again.`);
    }
  };

  return (
    <div className="mb-5">
      <h3>Blocked people</h3>
      {people?.length === 0 && <p>You haven’t blocked anyone.</p>}
      <ul>
        {people?.map(person => (
          <li key={person.id} className="flex items-center justify-between gap-3 my-2">
            <span className="min-w-0 break-words">
              {person.display_name} (@{person.username})
            </span>
            <button
              className="ks-tool shrink-0"
              aria-label={`Unblock ${person.display_name}`}
              onClick={() => void lift(person)}
            >
              Unblock
            </button>
          </li>
        ))}
      </ul>
      <p role="status">{message}</p>
      <LearnMore>
        <p>
          People you block can’t find you or visit your room, and they aren’t told. Unblocking someone doesn’t
          make you friends again.
        </p>
      </LearnMore>
    </div>
  );
}
