import {useEffect} from 'react';
import type {Object3D} from 'three';
import {useApp} from '../../store/appStore';
import {useSeasonal} from '../../hooks/useSeasonal';

/**
 * The Snowy Mountain keepsakes baked into the Woodland study model: the hide rug lies by the
 * hearth only in winter, and each wall mount hangs only when chosen in the drawer (Extras).
 * The room dressing (art/woodland-study/dressing.py) makes way for things that use the same spot:
 * holiday props on the mantel, the tree or big pumpkin in the hearth corner, a poster beside the door.
 */
export function WoodlandKeepsakes({scene}: {scene: Object3D}) {
  const {state} = useApp();
  const {season, holiday} = useSeasonal();
  const mounts = state.roomDecor?.wallMounts ?? [];
  const deer = mounts.includes('mount-deer'),
    bear = mounts.includes('mount-bear');
  const poster = state.roomDecor?.posterItem;
  const posterHung = !!poster && poster !== 'poster-snake' && !!state.roomDecor?.owned.includes(poster);
  useEffect(() => {
    const show = (name: string, visible: boolean) => {
      const node = scene.getObjectByName(name);
      if (node) node.visible = visible;
    };
    show('Hide_Rug', season === 'winter');
    show('Mount_Deer', deer);
    show('Mount_Bear', bear);
    show('Dressing_Mantel', !holiday);
    show('Dressing_Woodpile', holiday !== 'christmas' && holiday !== 'halloween');
    show('Dressing_Coats', !posterHung);
  }, [scene, season, holiday, deer, bear, posterHung]);
  return null;
}
