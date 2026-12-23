import {ShopRoomVariants, ShopCreativeExtras} from './ShopCreativeExtras';
import {FurnitureShop} from './FurnitureShop';
import {KeepsakePrints} from './KeepsakePrints';
import {useNav} from '../store/nav';
import {RoomShopGoods} from './RoomShopGoods';
import {useRef, useState} from 'react';
import {X} from 'lucide-react';
import {useFocusTrap} from '../hooks/useFocusTrap';

export function StickerStore({onClose}: {onClose: () => void}) {
  const {isVisitor} = useNav();
  const panelRef = useRef<HTMLDivElement>(null);
  useFocusTrap(panelRef, onClose);
  const [tab, setTab] = useState('furniture');

  if (isVisitor) return null;
  return (
    <div className="ks-sticker-shop" role="presentation" onClick={onClose}>
      <div
        ref={panelRef}
        className="ks-sticker-shop-panel ks-panel"
        role="dialog"
        aria-modal="true"
        aria-label="The drawer mini shop"
        data-sticker-store
        onClick={e => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <p className="font-display text-xl text-paper">The drawer</p>
            <p className="ks-caption text-paper/70" style={{fontSize: '1.05rem'}}>
              little treasures for your room, all yours to use.
            </p>
          </div>
          <button type="button" className="ks-chip" aria-label="Close the drawer" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label="Shop categories">
          {[
            ['furniture', 'Furniture'],
            ['sill', 'Windowsill'],
            ['variants', 'Rooms'],
            ['extras', 'Extras'],
          ].map(([id, label]) => (
            <button key={id} className="ks-tool" aria-pressed={tab === id} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </div>
        {tab === 'furniture' ? (
          <FurnitureShop />
        ) : tab === 'sill' ? (
          <RoomShopGoods />
        ) : tab === 'variants' ? (
          <ShopRoomVariants />
        ) : (
          <>
            <ShopCreativeExtras />
            <KeepsakePrints />
          </>
        )}
      </div>
    </div>
  );
}
