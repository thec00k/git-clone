import {useState} from 'react';

/** Asks for a typed confirmation, because deleting an account cannot be undone. */
export function DeleteAccount({busy, onDelete}: {busy: boolean; onDelete: () => void}) {
  const [typed, setTyped] = useState('');
  return (
    <details className="ks-restore-preview">
      <summary>Delete my account</summary>
      <p>
        This permanently deletes your account and everything backed up to it: your email, profile, books,
        notes and photos. It cannot be undone.
      </p>
      <p>The room on this device stays. Photos that are only in your account will be lost.</p>
      <form
        onSubmit={e => {
          e.preventDefault();
          onDelete();
        }}
      >
        <label className="block my-2">
          Type DELETE to confirm
          <input
            className="block w-full"
            autoComplete="off"
            autoCapitalize="characters"
            value={typed}
            onChange={e => setTyped(e.target.value)}
          />
        </label>
        <button className="ks-tool" disabled={busy || typed.trim().toUpperCase() !== 'DELETE'}>
          Delete my account forever
        </button>
      </form>
    </details>
  );
}
