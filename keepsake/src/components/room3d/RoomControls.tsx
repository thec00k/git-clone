import {useEffect, useRef} from 'react';
import {
  Archive,
  Armchair,
  BookOpen,
  ChevronDown,
  Images,
  Printer,
  Library,
  Home,
  MapPinned,
  Settings2,
  Sparkles,
  X,
} from 'lucide-react';
import type {RoomFace} from '../../lib/roomLayout';
import {ShopRoomVariants} from '../ShopRoomVariants';
import {useNav} from '../../store/nav';
import {useApp} from '../../store/appStore';
import {useWorkbench} from '../../store/workbench';
function ChestIcon({size = 16}: {size?: number}) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 10V8.5A4.5 4.5 0 0 1 8.5 4h7A4.5 4.5 0 0 1 20 8.5V10" />
      <path d="M3 10h18v10H3z" />
      <path d="M3 14h7m4 0h7" />
      <path d="M10 12h4v5h-4z" />
    </svg>
  );
}
export function RoomControls({
  seated,
  onBook,
  onFiles,
  onSeat,
  onLook,
  onDrawer,
  onLibrary,
  onDoor,
  onDisplayCase,
  onCardBinders,
  onSettings,
  onKeepsakes,
}: {
  seated: boolean;
  onBook: () => void;
  onFiles: () => void;
  onSeat: () => void;
  onLook: (face: RoomFace) => void;
  onDrawer: () => void;
  onLibrary: () => void;
  onDoor: () => void;
  onDisplayCase: () => void;
  onCardBinders: () => void;
  onSettings: () => void;
  onKeepsakes: () => void;
}) {
  const {activeBook} = useApp();
  const {binderId} = useWorkbench();
  const {setPrinterOpen, isVisitor, setDiscoveryOpen} = useNav();
  const menu = useRef<HTMLDetailsElement>(null);
  const close = () => {
    if (menu.current) {
      menu.current.open = false;
      menu.current.querySelector('summary')?.focus();
    }
  };
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (menu.current?.open && !menu.current.contains(e.target as Node)) menu.current.open = false;
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, []);
  const action = (fn: () => void) => () => {
    close();
    fn();
  };
  return (
    <>
      <nav className="ks-room-controls" aria-label="Room actions">
        <button className="ks-room-primary" onClick={binderId || activeBook ? onBook : onLibrary}>
          <BookOpen size={17} />
          {binderId ? 'Open binder' : activeBook ? 'Open scrapbook' : 'Choose a book'}
        </button>
        <button onClick={onFiles}>
          <Archive size={17} />
          Files
        </button>
        <button onClick={onSeat}>
          <Armchair size={17} />
          {seated ? 'Stand up' : 'Take a seat'}
        </button>
        {!isVisitor && <button onClick={onDrawer}>Drawer shop</button>}
        <details
          ref={menu}
          className="ks-room-menu"
          onKeyDown={e => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              close();
            }
          }}
        >
          <summary>
            Room <ChevronDown size={15} />
          </summary>
          <div className="ks-room-menu-panel ks-room-menu-organized">
            <header>
              <strong>Your room</strong>
              <button onClick={close} aria-label="Close room menu">
                <X size={17} />
              </button>
            </header>
            {!isVisitor && <ShopRoomVariants />}
            <div className="ks-room-places">
              <section className="ks-room-section" aria-label="Places">
                <small>Places</small>
                <button onClick={action(() => onLook('front'))}>
                  <Home size={16} />
                  Writing desk
                </button>
                <button onClick={action(() => onLook('right'))}>
                  <Library size={16} />
                  Bookshelf
                </button>
                <button onClick={action(() => onLook('left'))}>
                  <MapPinned size={16} />
                  Memory wall
                </button>
                <button onClick={action(onDisplayCase)}>
                  <Archive size={16} />
                  Display case
                </button>
                <button onClick={action(onDoor)}>The door</button>
              </section>
              <section className="ks-room-section" aria-label="Collections">
                <small>Collections</small>
                <button onClick={action(onLibrary)}>
                  <Library size={16} />
                  All scrapbooks
                </button>
                {!isVisitor && (
                  <>
                    <button onClick={action(onCardBinders)}>
                      <BookOpen size={16} />
                      Card binders
                    </button>
                    <button onClick={action(() => setDiscoveryOpen('capsule'))}>
                      <ChestIcon />
                      Time capsule
                    </button>
                    <button onClick={action(onKeepsakes)}>
                      <Sparkles size={16} />
                      Keepsakes found
                    </button>
                    <button onClick={action(() => setPrinterOpen(true))}>
                      <Printer size={16} />
                      Print a photo
                    </button>
                    <button onClick={action(() => window.dispatchEvent(new CustomEvent('ks-hang-photos')))}>
                      <Images size={16} />
                      Hang photos
                    </button>
                  </>
                )}
              </section>
            </div>
            <footer>
              <button onClick={action(onSettings)}>
                <Settings2 size={16} />
                Room settings
              </button>
            </footer>
          </div>
        </details>
      </nav>
    </>
  );
}
