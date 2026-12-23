import {createContext, useCallback, useContext, useMemo, useState} from 'react';
import type {ReactNode} from 'react';
import type {ViewAs} from '../types/app';
import type {HotspotId} from '../lib/hotspots';
import type {RoomFace} from '../lib/roomLayout';

export type {RoomFace};

export type ArchiveFolderKey = 'all' | 'favorites' | string;

export type View =
  'room' | 'closed' | 'friends' | 'book' | 'shelf' | 'archive' | 'archiveFolder' | 'atlas' | 'guestbook';

interface NavContextValue {
  closeRoom: () => void;
  enterRoom: () => void;
  discoveryOpen: string | null;
  setDiscoveryOpen: (id: string | null) => void;
  printerOpen: boolean;
  setPrinterOpen: (open: boolean) => void;
  pendingPrint: {src: string; photoId?: string} | null;
  setPendingPrint: (photo: {src: string; photoId?: string} | null) => void;
  bookPageId: string | null;
  setBookPageId: (id: string | null) => void;
  /** Set when the next book to open should start with choosing a photo (the end of the welcome). */
  addPhotoNext: boolean;
  setAddPhotoNext: (next: boolean) => void;
  view: View;
  go: (v: View) => void;
  back: () => void;
  archiveFolder: ArchiveFolderKey;
  openArchiveFolder: (tab: ArchiveFolderKey) => void;
  /** The owner is standing over the open filing-cabinet drawer in the 3D room. */
  filing: boolean;
  setFiling: (open: boolean) => void;
  goDesk: () => void;
  goWall: (face: RoomFace) => void;
  viewAs: ViewAs;
  setViewAs: (v: ViewAs) => void;
  isVisitor: boolean;
  touring: boolean;
  tourFocus: HotspotId | null;
  startTour: () => void;
  endTour: () => void;
  setTourFocus: (id: HotspotId | null) => void;
  roomFace: RoomFace;
  setRoomFace: (face: RoomFace) => void;
  backAria: string;
  backLabel: string;
}

export const NavContext = createContext<NavContextValue | null>(null);

export function NavProvider({children}: {children: ReactNode}) {
  const [discoveryOpen, setDiscoveryOpen] = useState<string | null>(null);
  const [printerOpen, setPrinterOpen] = useState(false);
  const [pendingPrint, setPendingPrint] = useState<{src: string; photoId?: string} | null>(null);
  const [bookPageId, setBookPageId] = useState<string | null>(null);
  const [addPhotoNext, setAddPhotoNext] = useState(false);
  const [stack, setStack] = useState<View[]>(() => {
    try {
      return [sessionStorage.getItem('keepsake-room-closed') === '1' ? 'closed' : 'room'];
    } catch {
      return ['room'];
    }
  });
  const [viewAs, setViewAs] = useState<ViewAs>('owner');
  const [touring, setTouring] = useState(false);
  const [tourFocus, setTourFocus] = useState<HotspotId | null>(null);
  const [roomFace, setRoomFace] = useState<RoomFace>('front');
  const [archiveFolder, setArchiveFolder] = useState<ArchiveFolderKey>('all');
  const [filing, setFiling] = useState(false);

  const go = useCallback((v: View) => setStack(s => [...s, v]), []);
  const closeRoom = useCallback(() => {
    try {
      sessionStorage.setItem('keepsake-room-closed', '1');
    } catch {
      /* Tab storage may be unavailable. */
    }
    setPrinterOpen(false);
    setDiscoveryOpen(null);
    setTouring(false);
    setTourFocus(null);
    setViewAs('owner');
    setFiling(false);
    setStack(['closed']);
  }, []);
  const enterRoom = useCallback(() => {
    try {
      sessionStorage.removeItem('keepsake-room-closed');
    } catch {
      /* Still allow returning. */
    }
    setStack(['room']);
  }, []);
  const openArchiveFolder = useCallback((tab: ArchiveFolderKey) => {
    setArchiveFolder(tab);
    setStack(s => [...s, 'archiveFolder']);
  }, []);
  const back = useCallback(() => {
    setStack(s => (s.length > 1 ? s.slice(0, -1) : s));
  }, []);
  const goDesk = useCallback(() => {
    setFiling(false);
    setStack(['room']);
    setRoomFace('front');
  }, []);
  const goWall = useCallback((face: RoomFace) => {
    setFiling(false);
    setStack(['room']);
    setRoomFace(face);
  }, []);
  const startTour = useCallback(() => {
    setFiling(false);
    setStack(['room']);
    setRoomFace('front');
    setTouring(true);
  }, []);
  const endTour = useCallback(() => {
    setTouring(false);
    setTourFocus(null);
    setRoomFace('front');
  }, []);

  const view = stack[stack.length - 1];
  const backAria = 'Return to the desk';
  const backLabel = 'return to desk';

  const value = useMemo<NavContextValue>(
    () => ({
      closeRoom,
      enterRoom,
      discoveryOpen,
      setDiscoveryOpen,
      printerOpen,
      setPrinterOpen,
      pendingPrint,
      setPendingPrint,
      bookPageId,
      setBookPageId,
      addPhotoNext,
      setAddPhotoNext,
      view,
      go,
      back,
      archiveFolder,
      openArchiveFolder,
      filing,
      setFiling,
      goDesk,
      goWall,
      viewAs,
      setViewAs,
      isVisitor: viewAs !== 'owner',
      touring,
      tourFocus,
      startTour,
      endTour,
      setTourFocus,
      roomFace,
      setRoomFace,
      backAria,
      backLabel,
    }),
    [
      view,
      go,
      back,
      archiveFolder,
      openArchiveFolder,
      filing,
      goDesk,
      goWall,
      viewAs,
      touring,
      tourFocus,
      startTour,
      endTour,
      roomFace,
      printerOpen,
      pendingPrint,
      bookPageId,
      addPhotoNext,
      discoveryOpen,
      closeRoom,
      enterRoom,
    ],
  );

  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}

export function returnLabel(_view?: View, _face?: RoomFace): {aria: string; label: string} {
  return {aria: 'Return to the desk', label: 'return to desk'};
}

export function useNav(): NavContextValue {
  const ctx = useContext(NavContext);
  if (!ctx) throw new Error('useNav must be used within NavProvider');
  return ctx;
}
