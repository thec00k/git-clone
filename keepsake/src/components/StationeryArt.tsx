import {isPaperStyle} from '../lib/stationery';

/** Kept behind live elements and included when the page is photographed for a turn. */
export function PaperDecoration({style}: {style?: string}) {
  if (!isPaperStyle(style) || style === 'plain') return null;
  return (
    <svg className="ks-paper-decoration" viewBox="0 0 100 137" preserveAspectRatio="none" aria-hidden="true">
      {style === 'ruled' ? (
        <g stroke="#a69678" strokeWidth=".12" opacity=".42">
          {Array.from({length: 17}, (_, i) => (
            <path key={i} d={`M8 ${16 + i * 6.6}h84`} />
          ))}
          <path d="M15 8v121" stroke="#b77966" />
        </g>
      ) : style === 'dots' ? (
        <g fill="#8d8b72" opacity=".38">
          {Array.from({length: 17 * 12}, (_, i) => (
            <circle key={i} cx={10 + (i % 12) * 7.25} cy={12 + Math.floor(i / 12) * 7} r=".19" />
          ))}
        </g>
      ) : style === 'field' ? (
        <g fill="none" stroke="#7b8b68" opacity=".35" strokeLinecap="round">
          <path
            d="M7 119q6-13 0-28m1 16 5-7m-5 1-4-7m5 20 6-5M84 12q8 2 10 13m-5-9 4-3m-2 6 5-1"
            strokeWidth=".5"
          />
          <path d="M17 127h64M19 9h56" strokeWidth=".16" />
        </g>
      ) : (
        <g fill="none" stroke="#759f9b" opacity=".35">
          <path
            d="M8 125q7-3 14 0t14 0t14 0t14 0t14 0t14 0M8 128q7-3 14 0t14 0t14 0t14 0t14 0t14 0"
            strokeWidth=".4"
          />
          <circle cx="88" cy="12" r="4" strokeWidth=".25" />
          <path d="M8 9h63" strokeWidth=".18" />
        </g>
      )}
    </svg>
  );
}
