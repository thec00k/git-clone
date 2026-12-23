import type {ReactNode} from 'react';
import {RoomThemeSticker} from './RoomThemeSticker';

/**
 * The room stickers, each with a white cut edge that follows its drawing.
 * Each entry gives its outline shapes (no fill or stroke of their own) and the artwork on top.
 * No SVG filters: stickers are redrawn while dragged and photographed for page turns.
 */

/** A glowing tube: wide soft halo, the coloured tube, then a hot white core. */
function Tube({d, c, w = 2.6}: {d: string; c: string; w?: number}) {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke={c} strokeWidth={w * 3.2} opacity=".22" />
      <path d={d} stroke={c} strokeWidth={w} />
      <path d={d} stroke="#fff" strokeWidth={w * 0.3} opacity=".85" />
    </g>
  );
}

/** A four-point twinkle. */
const twinkle = (x: number, y: number, r: number) =>
  `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`;

/** A five-point star, or with `inner` near `outer` a soft starfish. */
function star(cx: number, cy: number, outer: number, inner: number, turn = 0) {
  return (
    Array.from({length: 10}, (_, i) => {
      const a = ((i * 36 - 90 + turn) * Math.PI) / 180,
        r = i % 2 ? inner : outer;
      return `${i ? 'L' : 'M'}${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`;
    }).join('') + 'Z'
  );
}

const PINK = '#ff62c6',
  CYAN = '#52e6f0',
  LEMON = '#ffe26a',
  VIOLET = '#ab8cff',
  NIGHT = '#201936';

/** The first woodland and tide-pool drawings: muted pigment, thin ink contour. */
const INK = '#75694e',
  PAPER = '#f5ecd7',
  MOSS = '#6c805b',
  TIDE = '#769f9a';
const inked = (art: ReactNode) => (
  <g stroke={INK} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    {art}
  </g>
);
/** Outline shapes that overlap are kept as separate paths so their fills cannot cancel out. */
const shapes = (...paths: string[]) => paths.map(d => <path key={d} d={d} />);

const SKY_INK = '#8583b5',
  GOLD = '#dcb65e',
  PEARL = '#fbf6ee';

const CAT = [
  'X.........X',
  'XX.......XX',
  'X.XXXXXXX.X',
  'X.........X',
  'X..o...o..X',
  'X....y....X',
  '.X..X.X..X.',
  '..XXXXXXX..',
];

/** Every LED of the given kinds as one path, so the panel is a handful of shapes and not two hundred. */
const leds = (kinds: string, r: number, nudge = 0) =>
  CAT.flatMap((row, y) =>
    [...row].flatMap((kind, x) =>
      kinds.includes(kind)
        ? `M${(17 + x * 6.6 + nudge - r).toFixed(1)} ${(25 + y * 7.2 + nudge).toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`
        : [],
    ),
  ).join('');

interface Art {
  /** Outline shapes, plus any thin parts as `lines` so the cut edge reaches them. */
  edge: ReactNode;
  lines?: string;
  art: ReactNode;
}

const cloud =
  'M18 91Q7 91 8 80Q9 71 20 72Q23 61 36 65Q44 58 53 65Q62 59 71 66Q83 63 85 74Q94 76 92 84Q91 91 82 91Z';
const castle = 'M30 71V37L37 18L44 37V45H45V30L50 11L55 30V45H56V37L63 18L70 37V71Z';
const wingL = 'M47 44Q34 20 9 27Q15 33 13 38Q19 40 18 46Q25 46 26 52Q36 56 47 51Z';
const wingR = 'M53 44Q66 20 91 27Q85 33 87 38Q81 40 82 46Q75 46 74 52Q64 56 53 51Z';
const keyBody = 'M47 34H53V68H62V74H57V77H62V83H53V88H47Z';
const crescent = 'M63.8 17.2A36 36 0 1 0 80.5 67.4A27 27 0 1 1 63.8 17.2Z';
const balloon = 'M50 8Q82 8 82 40Q82 58 60 72H40Q18 58 18 40Q18 8 50 8Z';
const feather = 'M24 84Q8 52 36 28Q58 8 86 10Q90 36 70 58Q52 78 24 84Z';
const fox = 'M50 34Q84 34 88 60Q90 84 56 86Q20 88 13 70Q8 50 22 42Q34 34 50 34Z';
const foxEars = 'M17 50L14 28L31 38ZM33 38L44 24L49 42Z';
const robin = 'M50 26Q76 26 78 52Q78 76 52 78Q26 78 24 54Q22 28 50 26Z';
const oakLeaf = 'M45 85Q18 70 20 48Q11 31 33 36Q21 13 45 27Q55 7 63 28Q84 20 73 40Q94 45 76 60Q83 78 58 79Z';
const toadStem = 'M40 49l-5 37q15 8 30 0l-7-38Z';
const toadCap = 'M15 52Q15 14 51 14Q84 14 86 52Q54 66 15 52Z';
const mothWings =
  'M47 46Q16 7 12 35Q6 60 42 57Q15 60 28 82Q41 92 49 63Q59 93 76 79Q87 61 57 56Q95 59 86 30Q78 10 53 46Z';
const acornCap = 'M23 46Q25 21 50 22Q76 23 78 46Z';
const teacup = 'M18 40h53l-5 27q-6 20-35 11Z';
const conchShell = 'M12 57 24 49 21 41 35 40 38 27 48 31 59 21 67 29Q84 27 89 53Q92 78 67 84Q42 79 34 67Z';
const conchLip = 'M66 36Q90 37 84 64Q75 82 55 73Q67 57 66 36Z';
const hull = 'M14 70l68-1-15 15H29Z';
const sailA = 'M43 22 18 61h25Z';
const sailB = 'M52 30l23 32H52Z';
const glassA = 'M22 25q14-10 23 0L37 59q-20 9-23-9Z';
const glassB = 'M62 18l21 16-10 24-18-8Z';
const glassC = 'M45 62l26 7-7 18-27-3Z';
const canopy = 'M16 47Q47 2 83 43Z';
const canopyStripe = 'M16 47Q43 33 49 16Q55 31 83 43L61 43Q49 40 38 46Z';
const popsicle = 'M32 60V28Q32 9 50 9Q68 9 68 28V60Q68 67 61 67H39Q32 67 32 60Z';
const floppy = 'M14 14H76L86 24V86H14Z';

const STICKERS: Record<string, Art> = {
  // Sky Castle: pearl, periwinkle and gold.
  'keepsake:sky-cloud-castle': {
    edge: (
      <>
        <path d={castle} />
        <path d={cloud} />
      </>
    ),
    lines: 'M50 13V8',
    art: (
      <>
        <path d={castle} fill="#e9defa" stroke={SKY_INK} strokeWidth="1.3" strokeLinejoin="round" />
        <path d="M30 37L37 18L44 37ZM56 37L63 18L70 37Z" fill="#b9c9f2" stroke={SKY_INK} strokeWidth="1.3" />
        <path d="M45 30L50 11L55 30Z" fill="#f3c5d6" stroke={SKY_INK} strokeWidth="1.3" />
        <path d="M46 67V57Q50 50 54 57V67Z" fill={GOLD} />
        <path d="M35 47v6m30-6v6M50 37v6" stroke={SKY_INK} strokeWidth="2.6" strokeLinecap="round" />
        <path d="M50 11V7l5 2-5 2" fill={GOLD} stroke={GOLD} strokeWidth="1" strokeLinejoin="round" />
        <path d={cloud} fill={PEARL} stroke={SKY_INK} strokeWidth="1.3" />
        <path
          d="M22 81q5-5 11-1m15 2q6-6 13-1m12-1q4-3 8 0"
          fill="none"
          stroke="#c7cdea"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </>
    ),
  },
  'keepsake:sky-winged-key': {
    edge: (
      <>
        <path d={wingL + wingR + keyBody} />
        <circle cx="50" cy="24" r="12" />
      </>
    ),
    art: (
      <>
        <path d={wingL + wingR} fill={PEARL} stroke={SKY_INK} strokeWidth="1.3" strokeLinejoin="round" />
        <path
          d="M40 45Q30 32 17 31M41 49Q31 40 21 40M59 45Q70 32 83 31M59 49Q69 40 79 40"
          fill="none"
          stroke="#c5c2e6"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <path d={keyBody} fill={GOLD} stroke="#b08d3e" strokeWidth="1.2" strokeLinejoin="round" />
        <circle cx="50" cy="24" r="9" fill="none" stroke={GOLD} strokeWidth="6" />
        <circle cx="50" cy="24" r="12" fill="none" stroke="#b08d3e" strokeWidth="1.2" />
        <circle cx="50" cy="24" r="6" fill="#f6d7e2" stroke="#b08d3e" strokeWidth="1.2" />
        <path d="M49 38v28" stroke="#f6e3a6" strokeWidth="1.4" strokeLinecap="round" />
      </>
    ),
  },
  'keepsake:sky-moon-swing': {
    edge: (
      <>
        <path d={crescent} />
        <path d={star(65, 48, 11, 5.5)} />
      </>
    ),
    lines: 'M65 18V38',
    art: (
      <>
        <path d={crescent} fill="#f7e6ae" stroke="#c9a85a" strokeWidth="1.3" strokeLinejoin="round" />
        <path
          d="M20.9 36.9A31 31 0 0 0 22.2 65.5"
          fill="none"
          stroke="#fff8dc"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path d="M27 47q4.5 4 9 0" fill="none" stroke="#a98a4d" strokeWidth="1.8" strokeLinecap="round" />
        <ellipse cx="28" cy="56" rx="4.5" ry="2.8" fill="#f3c5d6" />
        <path d="M65 17.5V39" stroke={SKY_INK} strokeWidth="1.2" />
        <path
          d={star(65, 48, 11, 5.5)}
          fill="#cfd8f7"
          stroke={SKY_INK}
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
      </>
    ),
  },
  'keepsake:sky-balloon': {
    edge: (
      <>
        <path d={balloon} />
        <rect x="41" y="80" width="18" height="13" rx="3" />
      </>
    ),
    lines: 'M42 70L44 82M58 70L56 82',
    art: (
      <>
        <path d="M42 70L44 82M58 70L56 82" stroke={SKY_INK} strokeWidth="1.2" />
        <path d={balloon} fill="#d9d2f4" />
        <path d="M50 8Q20 30 40 72H44Q34 30 50 8ZM50 8Q80 30 60 72H56Q66 30 50 8Z" fill="#b9c9f2" />
        <path d="M50 8Q34 30 44 72H56Q66 30 50 8Z" fill="#f6d7e2" />
        <path d={balloon} fill="none" stroke={SKY_INK} strokeWidth="1.3" strokeLinejoin="round" />
        <path d="M21 50Q50 62 79 50" fill="none" stroke={GOLD} strokeWidth="2.4" strokeLinecap="round" />
        <path d="M30 24Q34 16 42 13" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
        <path d={twinkle(50, 36, 6)} fill={GOLD} />
        <rect x="41" y="80" width="18" height="13" rx="3" fill={GOLD} stroke="#b08d3e" strokeWidth="1.2" />
        <path d="M41 85H59" stroke="#b08d3e" strokeWidth="1" />
      </>
    ),
  },
  'keepsake:sky-feather': {
    edge: <path d={feather} />,
    lines: 'M30 78L15 93',
    art: (
      <>
        <path d={feather} fill="#eef0fc" stroke={SKY_INK} strokeWidth="1.3" strokeLinejoin="round" />
        <path d="M24 84Q8 52 36 28Q40 60 24 84Z" fill="#d9d2f4" opacity=".8" />
        <path d="M86 10Q90 36 70 58Q72 30 86 10Z" fill="#f6d7e2" opacity=".8" />
        <path
          d="M15 93L30 78Q56 44 84 12"
          fill="none"
          stroke={GOLD}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M40 66L28 58M48 56L34 44M57 45L45 31M66 34L57 20M45 62L58 64M54 51L68 53M63 40L78 40"
          fill="none"
          stroke="#b9b6df"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </>
    ),
  },
  'keepsake:sky-halo-star': {
    edge: (
      <>
        <path d={star(50, 58, 39, 21)} />
        <ellipse cx="50" cy="14" rx="18" ry="6" />
      </>
    ),
    art: (
      <>
        <path
          d={star(50, 58, 34, 17)}
          fill="#f7e6ae"
          stroke="#f7e6ae"
          strokeWidth="7"
          strokeLinejoin="round"
        />
        <path d={star(50, 58, 34, 17)} fill="none" stroke="#fff8dc" strokeWidth="2" strokeLinejoin="round" />
        <path
          d="M40 56q3 3 6 0m8 0q3 3 6 0"
          fill="none"
          stroke="#a98a4d"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <ellipse cx="37" cy="63" rx="4" ry="2.5" fill="#f3c5d6" />
        <ellipse cx="63" cy="63" rx="4" ry="2.5" fill="#f3c5d6" />
        <ellipse cx="50" cy="14" rx="15" ry="4" fill="none" stroke={GOLD} strokeWidth="3" />
        <ellipse cx="50" cy="13.4" rx="15" ry="4" fill="none" stroke="#fff3c4" strokeWidth="1" />
      </>
    ),
  },

  // Neon City: dark plates with lit tubes and LED dots.
  'keepsake:neon-ramen-sign': {
    edge: <rect x="10" y="12" width="80" height="76" rx="12" />,
    art: (
      <>
        <rect x="10" y="12" width="80" height="76" rx="12" fill={NIGHT} />
        <rect x="14" y="16" width="72" height="68" rx="9" fill="none" stroke="#3a2f5c" strokeWidth="1.2" />
        <Tube d="M36 44q-5-6 0-12t0-10M50 44q-5-6 0-12t0-10" c={CYAN} w={2.2} />
        <Tube d="M58 50L78 24M65 50L83 30" c={LEMON} w={2.2} />
        <Tube d="M24 52H76Q73 76 50 76T24 52Z" c={PINK} />
        <Tube d="M34 62q8 6 16 0t16 0" c={PINK} w={1.8} />
        <circle cx="18.5" cy="20.5" r="1.3" fill="#6a5c94" />
        <circle cx="81.5" cy="20.5" r="1.3" fill="#6a5c94" />
      </>
    ),
  },
  'keepsake:neon-mixtape': {
    edge: <rect x="8" y="22" width="84" height="58" rx="7" />,
    art: (
      <>
        <rect x="8" y="22" width="84" height="58" rx="7" fill={NIGHT} />
        <path d="M30 80L35 68H65L70 80Z" fill="#2e2550" />
        <Tube d="M17 30H83V60H17Z" c={CYAN} w={2} />
        <Tube
          d="M43 45A8 8 0 1 0 27 45A8 8 0 1 0 43 45M73 45A8 8 0 1 0 57 45A8 8 0 1 0 73 45"
          c={PINK}
          w={2.2}
        />
        <Tube d="M45 45H55" c={LEMON} w={2} />
        <circle cx="35" cy="45" r="2" fill={LEMON} />
        <circle cx="65" cy="45" r="2" fill={LEMON} />
        <circle cx="42" cy="74" r="1.4" fill={VIOLET} />
        <circle cx="58" cy="74" r="1.4" fill={VIOLET} />
      </>
    ),
  },
  'keepsake:neon-handheld': {
    edge: <path d="M26 8H74Q80 8 80 14V78Q80 92 66 92H26Q20 92 20 86V14Q20 8 26 8Z" />,
    art: (
      <>
        <path d="M26 8H74Q80 8 80 14V78Q80 92 66 92H26Q20 92 20 86V14Q20 8 26 8Z" fill="#3a2e63" />
        <path d="M24 13H76V16H24Z" fill="#4d3f80" />
        <rect x="27" y="19" width="46" height="34" rx="4" fill="#161129" />
        <rect x="31" y="23" width="38" height="26" rx="2" fill="#0d2e36" />
        <Tube d="M37 43L44 31L50 39L55 34L63 43Z" c={CYAN} w={1.6} />
        <path d={twinkle(60, 28, 3)} fill={LEMON} />
        <Tube d="M29 70H43M36 63V77" c={LEMON} w={2.6} />
        <circle cx="60" cy="74" r="4.4" fill={PINK} />
        <circle cx="70" cy="66" r="4.4" fill={PINK} />
        <circle cx="59" cy="73" r="1.4" fill="#ffd0ee" />
        <circle cx="69" cy="65" r="1.4" fill="#ffd0ee" />
        <path d="M60 86l8-4m-12 3l8-4" stroke="#241b40" strokeWidth="1.6" strokeLinecap="round" />
      </>
    ),
  },
  'keepsake:neon-floppy': {
    edge: <path d={floppy} />,
    art: (
      <>
        <path d={floppy} fill={NIGHT} />
        <path d="M30 14H68V38H30Z" fill="#8f86b8" />
        <path d="M54 18H62V34H54Z" fill={NIGHT} />
        <Tube d="M24 48H76V80H24Z" c={PINK} w={2} />
        <Tube d="M32 57H68M32 64H60M32 71H52" c={CYAN} w={1.8} />
        <circle cx="19" cy="81" r="1.6" fill={LEMON} />
        <path d="M19 20v6" stroke="#4d3f80" strokeWidth="2" strokeLinecap="round" />
      </>
    ),
  },
  'keepsake:neon-pixel-cat': {
    edge: <rect x="8" y="12" width="84" height="76" rx="9" />,
    art: (
      <>
        <rect x="8" y="12" width="84" height="76" rx="9" fill={NIGHT} />
        <rect x="12" y="16" width="76" height="68" rx="6" fill="#140f26" />
        <path d={leds('.', 1.6)} fill="#33285a" />
        {(
          [
            ['X', PINK],
            ['o', CYAN],
            ['y', LEMON],
          ] as const
        ).map(([cell, colour]) => (
          <g key={cell} fill={colour}>
            <path d={leds(cell, 3.6)} opacity=".22" />
            <path d={leds(cell, 2.3)} />
          </g>
        ))}
        <path d={leds('Xoy', 0.8, -0.6)} fill="#fff" opacity=".8" />
      </>
    ),
  },
  'keepsake:neon-saturn': {
    edge: <circle cx="50" cy="50" r="41" />,
    art: (
      <>
        <circle cx="50" cy="50" r="41" fill={NIGHT} />
        <circle cx="50" cy="50" r="37" fill="none" stroke="#3a2f5c" strokeWidth="1.2" />
        <Tube d="M67 50A17 17 0 1 0 33 50A17 17 0 1 0 67 50" c={VIOLET} />
        <Tube d="M35 60Q14 68 18 61Q24 51 50 42Q78 33 82 39Q84 45 66 55" c={LEMON} w={2.2} />
        <Tube d="M41 44q6-6 14-4" c={PINK} w={1.6} />
        <path d={twinkle(27, 30, 5) + twinkle(74, 70, 4) + twinkle(70, 24, 3)} fill={CYAN} />
        <path d={twinkle(27, 30, 2) + twinkle(74, 70, 1.6)} fill="#fff" />
      </>
    ),
  },

  // Beachfront additions: sun-faded, to sit beside the tide-pool set.
  'keepsake:beach-starfish': {
    edge: <path d={star(50, 53, 45, 25)} />,
    art: (
      <>
        <path
          d={star(50, 53, 38, 19)}
          fill="#e79f80"
          stroke="#e79f80"
          strokeWidth="11"
          strokeLinejoin="round"
        />
        <path
          d="M50 53V22M50 53L80 44M50 53L68 80M50 53L32 80M50 53L20 44"
          stroke="#f6d3b8"
          strokeWidth="2.4"
          strokeDasharray=".1 5.4"
          strokeLinecap="round"
        />
        <circle cx="50" cy="53" r="3" fill="#f6d3b8" />
      </>
    ),
  },
  'keepsake:beach-popsicle': {
    edge: (
      <>
        <path d={popsicle} />
        <rect x="45" y="64" width="10" height="28" rx="4" />
      </>
    ),
    art: (
      <>
        <rect x="45" y="64" width="10" height="28" rx="4" fill="#d9b88a" stroke="#a98a5f" strokeWidth="1.2" />
        <path d="M32 30V28Q32 9 50 9Q68 9 68 28V30Z" fill="#ee9d94" />
        <path d="M32 30H68V48H32Z" fill="#f8ead0" />
        <path d="M32 48H68V60Q68 67 61 67H39Q32 67 32 60Z" fill="#8fc7c0" />
        <path d={popsicle} fill="none" stroke="#7a6a55" strokeWidth="1.3" />
        <path d="M50 14V62" stroke="#7a6a55" strokeWidth="1" opacity=".35" />
        <path d="M38 22Q39 15 44 14" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
      </>
    ),
  },
  'keepsake:beach-crab': {
    edge: (
      <>
        <ellipse cx="50" cy="60" rx="27" ry="18" />
        <circle cx="19" cy="38" r="11" />
        <circle cx="81" cy="38" r="11" />
        <circle cx="40" cy="34" r="5" />
        <circle cx="60" cy="34" r="5" />
      </>
    ),
    lines: 'M28 52L20 42M72 52L80 42M40 44V36M60 44V36M26 66L12 68M27 73L15 80M74 66L88 68M73 73L85 80',
    art: (
      <>
        <path
          d="M28 52L20 42M72 52L80 42M26 66L12 68M27 73L15 80M74 66L88 68M73 73L85 80"
          stroke="#c8684f"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path d="M40 46V36M60 46V36" stroke="#c8684f" strokeWidth="3" />
        <path d="M19 27A11 11 0 1 0 30 38L19 38Z" fill="#e2826a" stroke="#a9523c" strokeWidth="1.2" />
        <path d="M81 27A11 11 0 1 1 70 38L81 38Z" fill="#e2826a" stroke="#a9523c" strokeWidth="1.2" />
        <ellipse cx="50" cy="60" rx="27" ry="18" fill="#e2826a" stroke="#a9523c" strokeWidth="1.3" />
        <path d="M30 56Q50 44 70 56" fill="none" stroke="#f3b09b" strokeWidth="2" strokeLinecap="round" />
        <circle cx="40" cy="34" r="5" fill="#fffaf0" stroke="#a9523c" strokeWidth="1.2" />
        <circle cx="60" cy="34" r="5" fill="#fffaf0" stroke="#a9523c" strokeWidth="1.2" />
        <circle cx="41" cy="35" r="2.2" fill="#4a3a33" />
        <circle cx="61" cy="35" r="2.2" fill="#4a3a33" />
        <path d="M44 66q6 5 12 0" fill="none" stroke="#a9523c" strokeWidth="1.6" strokeLinecap="round" />
      </>
    ),
  },

  // Woodland additions.
  'keepsake:woodland-fox': {
    edge: <path d={fox + foxEars} />,
    art: (
      <>
        <path d={fox} fill="#cf7a45" stroke="#8f5330" strokeWidth="1.3" />
        <path d={foxEars} fill="#cf7a45" stroke="#8f5330" strokeWidth="1.3" strokeLinejoin="round" />
        <path d="M19 44L18 33L26 40ZM37 38L43 30L45 40Z" fill="#5c4034" />
        <path
          d="M40 84Q22 84 15 72Q30 70 44 74Q64 80 84 62Q90 82 58 86Q48 87 40 84Z"
          fill="#e08f57"
          stroke="#8f5330"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <path
          d="M40 84Q22 84 15 72Q24 70 33 72Q30 80 40 84Z"
          fill="#fbf2e1"
          stroke="#8f5330"
          strokeWidth="1.3"
        />
        <path d="M14 60Q20 70 34 64Q30 56 22 56Z" fill="#fbf2e1" />
        <circle cx="15" cy="61" r="2.4" fill="#4a352c" />
        <path d="M24 52q4 3 8 0" fill="none" stroke="#4a352c" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M60 46q8 2 14 10" fill="none" stroke="#e9a877" strokeWidth="2" strokeLinecap="round" />
      </>
    ),
  },
  'keepsake:woodland-robin': {
    edge: (
      <>
        <path d={robin} />
        <path d="M74 60L92 66L76 72ZM24 44L10 48L24 52Z" />
        <ellipse cx="82" cy="76" rx="5" ry="3" transform="rotate(-35 82 76)" />
      </>
    ),
    lines: 'M12 86H88M44 76V86M58 76V86M70 86l10-8',
    art: (
      <>
        <path d="M12 86H88" stroke="#8a6a4a" strokeWidth="4" strokeLinecap="round" />
        <path d="M70 86l10-8" stroke="#8a6a4a" strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="82" cy="76" rx="5" ry="3" fill="#7d8c5c" transform="rotate(-35 82 76)" />
        <path d="M44 76V86M58 76V86" stroke="#6b5646" strokeWidth="2" />
        <path
          d="M74 60L92 66L76 72Z"
          fill="#7b6a5c"
          stroke="#5a4b40"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <path d={robin} fill="#8d7a69" stroke="#5a4b40" strokeWidth="1.3" />
        <path d="M28 46Q24 76 50 77Q66 76 68 60Q52 66 44 54Q38 44 28 46Z" fill="#d97b4c" />
        <path d="M38 70Q50 82 62 70Q50 74 38 70Z" fill="#f4e9d6" />
        <path d="M58 44Q74 46 74 62Q62 60 58 44Z" fill="#75645a" />
        <path
          d="M24 44L11 48L24 52Z"
          fill="#d9aa52"
          stroke="#5a4b40"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        <circle cx="36" cy="42" r="3" fill="#2e2622" />
        <circle cx="35" cy="41" r="1" fill="#fff" />
      </>
    ),
  },
  'keepsake:woodland-posy': {
    edge: (
      <>
        <circle cx="30" cy="26" r="15.5" />
        <circle cx="54" cy="18" r="12" />
        <circle cx="72" cy="32" r="14" />
        <path d="M42 58H58V72H42ZM57 64Q66 60 64 68Q60 70 57 67Z" />
      </>
    ),
    lines:
      'M30 30Q38 52 48 64M54 24Q50 46 50 64M72 36Q60 52 52 64M48 66L38 90M50 66L52 92M52 66L64 88M52 50L66 54M44 48L30 52M57 66L66 74',
    art: (
      <>
        <path
          d="M30 30Q38 52 48 64M54 24Q50 46 50 64M72 36Q60 52 52 64M48 66L38 90M50 66L52 92M52 66L64 88"
          fill="none"
          stroke="#6c805b"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path d="M52 50Q60 46 66 54Q58 58 52 50ZM44 48Q36 44 30 52Q38 56 44 48Z" fill="#7f9368" />
        {[0, 1, 2, 3, 4].map(i => (
          <ellipse
            key={i}
            cx="30"
            cy="18"
            rx="4.6"
            ry="7.5"
            fill="#e9c65f"
            stroke="#b9963f"
            strokeWidth=".9"
            transform={`rotate(${i * 72} 30 26)`}
          />
        ))}
        <circle cx="30" cy="26" r="4" fill="#8b6538" />
        {[0, 1, 2, 3, 4, 5].map(i => (
          <ellipse
            key={i}
            cx="54"
            cy="12"
            rx="3.6"
            ry="6"
            fill="#9db4d6"
            stroke="#6f86ad"
            strokeWidth=".9"
            transform={`rotate(${i * 60} 54 18)`}
          />
        ))}
        <circle cx="54" cy="18" r="3" fill="#f4e9d6" />
        {[0, 1, 2, 3, 4].map(i => (
          <ellipse
            key={i}
            cx="72"
            cy="25"
            rx="4.4"
            ry="6.8"
            fill="#e3a3a8"
            stroke="#b9767c"
            strokeWidth=".9"
            transform={`rotate(${i * 72 + 36} 72 32)`}
          />
        ))}
        <circle cx="72" cy="32" r="3.4" fill="#f6e3a6" />
        <path d="M43 62H57V69H43Z" fill="#d9c8a4" stroke="#9b8660" strokeWidth="1.1" />
        <path
          d="M57 64Q66 60 64 68Q60 70 57 67M57 66L66 74"
          fill="none"
          stroke="#9b8660"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </>
    ),
  },
  // The first Woodland and Beachfront drawings, unchanged, on the same cut edge.
  'keepsake:oak-leaf': {
    edge: <path d={oakLeaf} />,
    art: inked(
      <>
        <path d={oakLeaf} fill={MOSS} />
        <path d="M46.82 85 55 25m-4 40-20-12m22-3 16-12m-20 32 17-8" fill="none" stroke={PAPER} />
      </>,
    ),
  },
  'keepsake:toadstool': {
    edge: shapes(toadStem, toadCap),
    art: inked(
      <>
        <path d={toadStem} fill="#e3d1ae" />
        <path d={toadCap} fill="#b67450" />
        <path d="M17 53q31-8 66 0" fill="none" />
        <g fill={PAPER} stroke="none">
          <ellipse cx="36" cy="34" rx="6" ry="4" />
          <ellipse cx="64" cy="29" rx="5" ry="3" />
          <ellipse cx="58" cy="46" rx="4" ry="3" />
        </g>
        <path d="m39 83 5-23m13 22-4-22" fill="none" opacity=".4" />
      </>,
    ),
  },
  'keepsake:moth': {
    edge: <path d={mothWings} />,
    lines: 'M49 46V36l-9-10m9 10 11-11',
    art: inked(
      <>
        <path d={mothWings} fill="#c5a15b" />
        <path d="M49 72V36m0 0-9-10m9 10 11-11" fill="none" strokeWidth="4" />
        <path d="m20 34 20 13m21 0 17-15m-42 37 8-8m14 0 8 8" fill="none" stroke={PAPER} strokeWidth="4" />
      </>,
    ),
  },
  'keepsake:teacup': {
    edge: (
      <>
        <ellipse cx="47" cy="82" rx="34" ry="6" />
        <ellipse cx="45" cy="41" rx="26" ry="6" />
        {shapes(teacup, 'M68 41q28-10 24 14-4 17-25 13Z', 'M36 30 37 11H54L53 28Z')}
      </>
    ),
    lines: 'M36 30q-9-10 1-19m16 17q-8-9 1-17',
    art: inked(
      <>
        <ellipse cx="47" cy="82" rx="34" ry="6" fill="#d8ceb5" />
        <path d="M68 44q24-8 21 11-3 14-22 10" fill="none" strokeWidth="6" stroke={TIDE} />
        <path d={teacup} fill={TIDE} />
        <ellipse cx="45" cy="41" rx="26" ry="6" fill="#735a3c" />
        <path d="M36 30q-9-10 1-19m16 17q-8-9 1-17" fill="none" strokeWidth="2" opacity=".6" />
        <path d="m28 50 4 15" stroke={PAPER} strokeWidth="3" />
      </>,
    ),
  },
  'keepsake:acorn': {
    edge: shapes('M29 43Q29 80 50 87Q73 74 72 43Z', acornCap),
    lines: 'M49 23q-3-12 7-15',
    art: inked(
      <>
        <path d="M29 43Q29 80 50 87Q73 74 72 43" fill="#b98b55" />
        <path d={acornCap} fill="#79815a" />
        <path d="M49 23q-3-12 7-15M32 34l8 9m-1-14 12 15m0-17 12 15m0-12 9 10" fill="none" />
        <path d="M38 55q0 14 10 22" fill="none" stroke={PAPER} />
      </>,
    ),
  },
  'keepsake:conch': {
    edge: shapes(conchShell, conchLip),
    art: inked(
      <>
        <path d={conchShell} fill="#d9ad77" />
        <path d={conchLip} fill="#efc799" />
        <path d="M60 42Q78 39 77 58Q70 73 59 70" fill="#b58259" />
        <path d="m24 50 9 13m4-20 10 27m0-34 10 35m8-43 0 9" fill="none" stroke={PAPER} strokeWidth="3" />
      </>,
    ),
  },
  'keepsake:sailboat': {
    edge: shapes(hull, sailA, sailB, 'M18 61H75V70H18Z'),
    lines: 'M47 68V17M12 89q9-5 18 0t18 0t18 0t18 0',
    art: inked(
      <>
        <path d={hull} fill="#ac7c55" />
        <path d="M47 68V17" fill="none" strokeWidth="3" />
        <path d={sailA} fill="#d9e5dc" />
        <path d={sailB} fill="#b4c9bf" />
        <path d="M12 89q9-5 18 0t18 0t18 0t18 0" stroke={TIDE} fill="none" strokeWidth="3" />
      </>,
    ),
  },
  'keepsake:sea-glass': {
    edge: shapes(glassA, glassB, glassC, 'M45 25 62 18 55 50 73 58 71 69 45 62 37 59Z'),
    art: inked(
      <>
        <path d={glassA} fill="#8eb4a3" />
        <path d={glassB} fill="#96b7bf" />
        <path d={glassC} fill="#b1bd88" />
        <path d="m22 34 2-6m39 1 9 6M45 73l13 2" fill="none" stroke={PAPER} strokeWidth="3" />
      </>,
    ),
  },
  'keepsake:tidal-postmark': {
    edge: <rect x="18" y="12" width="65" height="76" rx="3" />,
    art: inked(
      <>
        <rect
          x="18"
          y="12"
          width="65"
          height="76"
          rx="3"
          fill="#e1d5ae"
          strokeDasharray="3 3"
          strokeWidth="3"
        />
        <circle cx="51" cy="42" r="15" fill="#c8ad65" stroke="none" />
        <path
          d="M25 58q13-12 25 0t26 0M25 69q13-12 25 0t26 0M25 78h50"
          fill="none"
          stroke={TIDE}
          strokeWidth="4"
        />
      </>,
    ),
  },
  'keepsake:beach-umbrella': {
    edge: shapes(canopy, canopyStripe, 'M39 61 65 64 78 67 71 80H47Z', 'M40 47 60 45 62 64 39 61Z'),
    lines: 'M49 17l-2-7M49 17l7 63M18 83q31-16 65 0M65 64l13 3-7 13H47l-8-19',
    art: inked(
      <>
        <path d={canopy} fill="#88b7b0" />
        <path d={canopyStripe} fill="#e7c899" />
        <path d="m49 17 7 63m-7-63-2-7M18 83q31-16 65 0" fill="none" strokeWidth="3" />
        <path d="m65 64 13 3-7 13H47l-8-19" fill="none" stroke="#ac7c55" strokeWidth="4" />
      </>,
    ),
  },
};

/**
 * A drawn sticker by its saved id. The retired neon, snow and lighthouse sets keep their paper backing.
 * `cutShape` draws only the white cut edge, which is all a finish needs to know where the sticker is.
 */
export function DieCutSticker({glyph, cutShape}: {glyph: string; cutShape?: boolean}) {
  if (!Object.hasOwn(STICKERS, glyph)) return <RoomThemeSticker glyph={glyph} />;
  const sticker = STICKERS[glyph];
  return (
    <svg
      viewBox="0 0 100 100"
      width="1em"
      height="1em"
      aria-hidden="true"
      style={{display: 'inline-block', verticalAlign: 'middle'}}
    >
      {/* A faint rim so the white edge still reads on cream paper, then the white cut edge itself. */}
      {(cutShape ? (['#fffdf8'] as const) : (['#5b503a', '#fffdf8'] as const)).map(color => {
        const rim = color === '#5b503a';
        return (
          <g
            key={color}
            fill={color}
            stroke={color}
            strokeWidth={rim ? 9.4 : 8}
            strokeLinejoin="round"
            strokeLinecap="round"
            opacity={rim ? 0.22 : 1}
          >
            {sticker.edge}
            {sticker.lines && <path d={sticker.lines} fill="none" strokeWidth={rim ? 12.4 : 11} />}
          </g>
        );
      })}
      {!cutShape && sticker.art}
    </svg>
  );
}
