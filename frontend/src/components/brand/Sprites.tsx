/**
 * The owner's illustrated icons for deliveries, alerts and cash. Each is a finished tile with its own background, so it
 * needs no coloured box around it. Always decorative: the words beside it carry the meaning.
 */
import { cn } from '@/lib/cn';

/** Builds one sprite from its file in `public/brand` (rendered by `npm run brand:icons`). */
function sprite(name: 'delivery' | 'alert' | 'cash') {
  return function Sprite({ className }: { className?: string }) {
    return <img src={`/brand/sprite-${name}.webp`} alt="" aria-hidden className={cn('shrink-0', className)} />;
  };
}

export const DeliverySprite = sprite('delivery');
export const AlertSprite = sprite('alert');
export const CashSprite = sprite('cash');
