import {useEffect, useState} from 'react';
import {useActiveRoom} from '../room3d/useActiveRoom';
import {useApp} from '../../store/appStore';
import {useNav} from '../../store/nav';
import {tourAlreadyFinished} from '../../lib/tour';
import {roomLayoutFromSearch} from '../../lib/roomLayout';
import {useWarmupProgress} from '../room3d/warmupProgress';
/** Welcome only. Persistent discoveries are owned by DiscoverySystem across views. */
export function RoomCurator(_props: {visible?: boolean}) {
  // Only the ?study=woodland review mode skips the welcome; the live Woodland cabin gets it.
  const review = useActiveRoom().review === true;
  const {state} = useApp();
  const {startTour, isVisitor} = useNav();
  // The welcome waits for the 3D room to finish opening, so it cannot be tapped through over a loading screen.
  // If 3D could not start, the 2D room shows with no canvas, and the welcome goes ahead.
  const opened = useWarmupProgress() >= 1 || roomLayoutFromSearch() !== 'glb';
  const [no3d, setNo3d] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setNo3d(!document.querySelector('canvas')), 8000);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!(opened || no3d) || review || isVisitor || tourAlreadyFinished(state.progress.completedTour)) return;
    const timer = window.setTimeout(startTour, 900);
    return () => clearTimeout(timer);
  }, [opened, no3d, review, isVisitor, state.progress.completedTour, startTour]);
  return null;
}
