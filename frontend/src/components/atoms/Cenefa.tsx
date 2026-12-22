import { useId } from 'react';

/** Motivo geométrico propio; no reproduce diseños de ningún pueblo. */
export function Cenefa({ className = 'h-5 text-terracota' }: { className?: string }) {
  const id = useId();
  return (
    <svg className={`w-full ${className}`} aria-hidden>
      <pattern id={id} width="48" height="20" patternUnits="userSpaceOnUse">
        <path d="M0 18 12 4l12 14L36 4l12 14" fill="none" stroke="currentColor" strokeWidth="2.500" /><path d="M24 2l4 4.500-4 4.500-4-4.500zM0 2l4 4.500L0 11zM48 2l-4 4.500 4 4.500z" fill="currentColor" />
      </pattern>
      <rect width="100%" height="20" fill={`url(#${id})`} />
    </svg>
  );
}
