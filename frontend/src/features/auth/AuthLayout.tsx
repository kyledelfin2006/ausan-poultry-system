/** Sign-in and forced password change: the badge beside the form (above it on phones), on a warm panel. */
import type { ReactNode } from 'react';
import { Badge } from '@/components/brand/Mark';

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main id="main" className="flex min-h-dvh items-center justify-center bg-bg p-4">
      <div className="grid w-full max-w-[920px] overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface shadow-[var(--shadow-card)] tablet:grid-cols-[0.9fr_1.1fr]">
        <div className="flex items-center justify-center bg-[#FFF8F0] p-6 tablet:p-8">
          <Badge className="w-40 tablet:w-64" />
        </div>
        <div className="p-6 tablet:p-8">{children}</div>
      </div>
    </main>
  );
}
