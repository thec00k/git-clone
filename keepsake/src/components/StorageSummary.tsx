import {useEffect, useState} from 'react';
const size = (bytes: number) =>
  bytes < 1e9 ? `${Math.max(1, Math.round(bytes / 1e6))} MB` : `${Math.round(bytes / 1e9)} GB`;

/** Space this site uses in the browser. */
export function StorageSummary() {
  const [usage, setUsage] = useState<StorageEstimate | null>(null);
  useEffect(() => {
    let live = true;
    navigator.storage
      ?.estimate?.()
      .then(value => {
        if (live) setUsage(value);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return (
    <p className="text-sm my-3">
      {usage?.quota === undefined
        ? 'This browser does not say how much space is left.'
        : `${size(usage.usage ?? 0)} used of about ${size(usage.quota)}.`}
    </p>
  );
}
