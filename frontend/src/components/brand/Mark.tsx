/** Brand marks (ui-design.md §3): the owner's small icon for small places, the full badge only at 96 px and up. */
import { cn } from '@/lib/cn';

/**
 * The small Ausan icon (hen and coop). `mono` is a one-colour version that takes the surrounding text colour through
 * a CSS mask (empty states, print); decorative unless labelled. Images come from `npm run brand:icons`.
 */
export function Mark({ mono = false, className, label }: { mono?: boolean; className?: string; label?: string }) {
  if (mono) {
    return (
      <span
        role={label ? 'img' : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : true}
        className={cn('inline-block size-8 bg-current [mask-image:url(/brand/mark-mono.png)] [mask-size:contain] [mask-repeat:no-repeat] [mask-position:center]', className)}
      />
    );
  }
  return <img src="/brand/mark-64.webp" srcSet="/brand/mark-64.webp 1x, /brand/mark-128.webp 2x" alt={label ?? ''} className={cn('size-8', className)} />;
}

/** Full Ausan badge, for sign-in and printed headers only. */
export function Badge({ className }: { className?: string }) {
  return (
    <img
      src="/brand/badge-512.webp"
      srcSet="/brand/badge-256.webp 256w, /brand/badge-512.webp 512w"
      sizes="(min-width: 768px) 256px, 160px"
      width={256}
      height={256}
      alt="Ausan Poultry System"
      className={cn('h-auto', className)}
    />
  );
}
