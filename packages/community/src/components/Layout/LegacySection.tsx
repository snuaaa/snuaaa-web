import type { ReactNode } from 'react';

/**
 * The legacy white content column (formerly `sass/_section.scss`), for
 * screens the redesign has not moved yet.
 */
export default function LegacySection({ children }: { children: ReactNode }) {
  return (
    <div className="flex grow bg-surface-sunken">
      <div className="relative mx-auto w-full bg-surface pb-4 text-[13px] md:w-[900px] md:px-[150px] md:pt-[15px] md:pb-[50px] [&_h2]:m-0 [&_h2]:text-[23px] [&_h2]:font-bold [&_h2]:text-navy-900">
        {children}
      </div>
    </div>
  );
}
