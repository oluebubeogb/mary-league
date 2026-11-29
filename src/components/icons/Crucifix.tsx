import type { SVGProps } from "react";

type Props = SVGProps<SVGSVGElement> & { size?: number };

/**
 * A simple crucifix in lucide's 24-viewBox stroke style (Latin cross with a modest corpus).
 * Lucide has no crucifix; this is the Rosary nav icon. Drawn so the head, beam and legs
 * stay distinct at the 16–18px nav size.
 */
export function Crucifix({ size = 24, className, ...props }: Props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...props}
    >
      {/* Post above the head, then from the chin to the foot of the cross */}
      <path d="M12 2v3.2" />
      <circle cx="12" cy="5.6" r="1.55" />
      <path d="M12 7.15v14.85" />
      {/* Beam doubles as the arms */}
      <path d="M5.5 9.25h13" />
      {/* Legs */}
      <path d="M12 15.2 9.7 19.4" />
      <path d="m12 15.2 2.3 4.2" />
    </svg>
  );
}
