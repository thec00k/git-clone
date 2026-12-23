import type {ReactNode} from 'react';

/** The longer explanation behind a one-line setting. */
export function LearnMore({children}: {children: ReactNode}) {
  return (
    <details className="ks-learn-more">
      <summary>Learn more</summary>
      {children}
    </details>
  );
}
