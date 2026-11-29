import type { SVGProps } from "react";

type Props = SVGProps<SVGSVGElement> & { size?: number };

/**
 * A plain Latin cross: thick lucide-style strokes, no corpus or extra detail.
 * Used as the Rosary icon in the nav, tab bar, hero and footer.
 */
export function Cross({ size = 24, className, ...props }: Props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <path d="M12 3v18" />
      <path d="M5.5 9h13" />
    </svg>
  );
}
