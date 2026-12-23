import {DieCutSticker} from './DieCutSticker';
import {stickerLabel} from '../lib/stationery';
/** Original paper-cut reward artwork, shared by the collection and editable pages. */
export function KeepsakeGlyph({glyph, cutShape}: {glyph: string; cutShape?: boolean}) {
  if (stickerLabel(glyph)) return <DieCutSticker glyph={glyph} cutShape={cutShape} />;
  if (!glyph.startsWith('keepsake:')) return <>{glyph}</>;
  return (
    <svg
      viewBox="0 0 100 100"
      width="1em"
      height="1em"
      aria-hidden="true"
      style={{display: 'inline-block', verticalAlign: 'middle'}}
    >
      {glyph === 'keepsake:fern-stamp' ? (
        <>
          <circle cx="50" cy="50" r="43" fill="none" stroke="#65704d" strokeWidth="3" strokeDasharray="2 3" />
          <path
            d="M50 80V20m0 15-17-10m17 22 18-13m-18 27-22-13m22 25 22-14"
            fill="none"
            stroke="#65704d"
            strokeWidth="5"
            strokeLinecap="round"
          />
        </>
      ) : glyph === 'keepsake:bookmark' ? (
        <>
          <path d="M27 7h46v84L50 75 27 91Z" fill="#647452" stroke="#a68d50" strokeWidth="3" />
          <path d="M50 20v41m0-27-12-8m12 18 12-9m-12 18-12-8" fill="none" stroke="#ded7b4" strokeWidth="3" />
        </>
      ) : glyph === 'keepsake:flower' ? (
        <>
          <path
            d="M49 43q-8 21 7 50M50 69q23-17 27-8-10 15-23 15"
            fill="#75835a"
            stroke="#6b7851"
            strokeWidth="3"
          />
          {[0, 1, 2, 3, 4].map(i => (
            <ellipse
              key={i}
              cx="50"
              cy="22"
              rx="12"
              ry="21"
              transform={`rotate(${i * 72} 50 43)`}
              fill="#dcb951"
              stroke="#b69845"
              strokeWidth="1.5"
            />
          ))}
          <circle cx="50" cy="43" r="10" fill="#8b6538" />
        </>
      ) : glyph === 'keepsake:postmark' ? (
        <>
          <rect
            x="13"
            y="10"
            width="73"
            height="81"
            rx="3"
            fill="#eee2be"
            stroke="#a38954"
            strokeWidth="4"
            strokeDasharray="3 3"
          />
          <path d="M50 22 29 53h11l-13 18h46L60 53h11Z" fill="#74815b" />
          <path d="M21 78q15-8 30 0t29 0" fill="none" stroke="#8e7048" strokeWidth="3" />
        </>
      ) : (
        <>
          <circle cx="50" cy="50" r="43" fill="#d8bd73" stroke="#8b713a" strokeWidth="4" />
          <path d="m50 17 9 22 25 2-19 16 6 25-21-13-21 13 6-25-19-16 25-2Z" fill="#a98742" />
        </>
      )}
    </svg>
  );
}
