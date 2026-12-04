/** Brand marks (ui-design.md §3): the hen-head mark for small places, the full badge only at 96 px and up. */
import { cn } from '@/lib/cn';

/** Hen-head mark. `mono` inherits the text colour (empty states, print); decorative unless labelled. */
export function Mark({ mono = false, className, label }: { mono?: boolean; className?: string; label?: string }) {
  if (mono) {
    // Inline so currentColor follows the surrounding text colour.
    return (
      <svg viewBox="0 0 64 64" className={cn('size-8', className)} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
        <g fill="currentColor">
          <circle cx="23" cy="21" r="6.5" />
          <circle cx="31.5" cy="15.5" r="7" />
          <circle cx="40" cy="20" r="6.5" />
          <path d="M47.5 33 L58 37.5 L47.5 41.5 Z" />
          <ellipse cx="46.5" cy="46" rx="3.6" ry="5.2" />
        </g>
        <path d="M17 62 C14 46 18 28 32 26.5 C44 25.5 49.5 33 47.8 43 C47 50 44 56 44 62" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        <path d="M34.5 34 q3.2 -3.4 6.4 0" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  }
  return <img src="/brand/mark.svg" alt={label ?? ''} className={cn('size-8', className)} />;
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
