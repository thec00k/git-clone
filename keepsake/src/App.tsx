import {SoundCloudDock} from './components/SoundCloudDock';
import {useNav} from './store/nav';
import {Room} from './components/room/Room';
import {BookView} from './components/BookView';
import {Shelf} from './components/views/Shelf';
import {Archive} from './components/views/Archive';
import {ArchiveDrawer} from './components/views/ArchiveDrawer';
import {Atlas} from './components/views/Atlas';
import {Guestbook} from './components/views/Guestbook';
import {AmbientAudio} from './components/AmbientAudio';
import {SpotifyDock} from './components/SpotifyDock';
import {PhotoPrinter} from './components/PhotoPrinter';
import {DiscoverySystem} from './components/Discoveries';
import {CrtPlayerSlotProvider} from './store/spotifyUi';
import {Feedback} from './components/Feedback';
import {DoorLanding} from './components/room/DoorLanding';
import {WorkbenchProvider} from './store/workbench';
import {roomLayoutFromSearch} from './lib/roomLayout';
import {useEffect} from 'react';
import {useApp} from './store/appStore';

function CurrentView() {
  const {view} = useNav();
  const pages = {
    shelf: <Shelf />,
    archive: <ArchiveDrawer />,
    archiveFolder: <Archive />,
    atlas: <Atlas />,
    guestbook: <Guestbook />,
  };
  const page = view in pages ? pages[view as keyof typeof pages] : null;
  if (roomLayoutFromSearch() !== 'glb') return view === 'book' ? <BookView /> : (page ?? <Room />);
  // The 3D room stays open behind the shelf, archive, map and guest book, so opening one never leaves the room
  // (and coming back does not load it again). `inert` keeps clicks and the Tab key out of the covered room.
  return (
    <>
      <div className="contents" inert={page !== null}>
        <Room />
      </div>
      {page && <div className="ks-in-room">{page}</div>}
    </>
  );
}

export default function App() {
  const {environment} = useApp();
  useEffect(() => {
    document.documentElement.dataset.keepsakeTheme = environment.roomTheme ?? 'woodland';
    return () => {
      delete document.documentElement.dataset.keepsakeTheme;
    };
  }, [environment.roomTheme]);
  const {printerOpen, setPrinterOpen, isVisitor, view} = useNav();
  if (view === 'closed' || view === 'friends')
    return (
      <>
        <DoorLanding friends={view === 'friends'} />
        <Feedback />
      </>
    );
  return (
    <CrtPlayerSlotProvider>
      <AmbientAudio />
      <SpotifyDock />
      <SoundCloudDock />
      <WorkbenchProvider>
        <CurrentView />
      </WorkbenchProvider>
      <DiscoverySystem />
      <Feedback />
      {printerOpen && !isVisitor && <PhotoPrinter onClose={() => setPrinterOpen(false)} />}
    </CrtPlayerSlotProvider>
  );
}
