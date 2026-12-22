import {useRef, type ComponentProps} from 'react';
import {Html} from '@react-three/drei';
import {useFrame} from '@react-three/fiber';

/** CSS pixels per metre between the camera and the element. Any large number works; it cancels out on screen. */
const PX_PER_METRE = 1000;
const GROW = `scale3d(${PX_PER_METRE}, ${PX_PER_METRE}, ${PX_PER_METRE})`;
const SHRINK = `scale3d(${1 / PX_PER_METRE}, ${1 / PX_PER_METRE}, ${1 / PX_PER_METRE})`;

/**
 * drei's `<Html transform>`, safe for Safari. drei lays the element out with one CSS pixel per metre and lets the
 * camera's perspective enlarge it. Safari snaps a transform's centre to whole screen pixels, so on an iPhone
 * (three screen pixels per CSS pixel) the element can move by up to a sixth of a metre in the room: the scrapbook's
 * pages slid off the top of the book. Doing the same maths at 1000 CSS pixels per metre leaves the picture
 * unchanged and makes that snap too small to see.
 */
export function WorldHtml(props: Omit<ComponentProps<typeof Html>, 'transform' | 'ref'>) {
  const content = useRef<HTMLDivElement>(null);
  // Runs after drei's own frame callback (a child's), which writes both transforms again on every frame.
  useFrame(() => {
    const object = content.current?.parentElement;
    const camera = object?.parentElement;
    if (!object || !camera || object.style.transform.includes('scale3d')) return;
    object.style.transform = object.style.transform.replace('matrix3d', `${GROW} matrix3d`);
    camera.style.transform = camera.style.transform
      .replace('matrix3d', `${GROW} matrix3d`)
      .replace(' translate(', ` ${SHRINK} translate(`);
  });
  return <Html {...props} transform ref={content} />;
}
