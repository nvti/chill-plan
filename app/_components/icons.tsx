import type { ReactNode } from "react";

function Svg({ size = 20, width = 2, children }: { size?: number; width?: number; children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export const LogoIcon = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#1F1A17" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 17l5-5 4 4 7-8" />
    <path d="M15 8h5v5" />
  </svg>
);
export const ReviewIcon = () => (
  <Svg>
    <path d="M3 20h18" />
    <path d="M6 16v-5M11 16V7M16 16v-8M21 16V4" />
  </Svg>
);
export const PlanIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="1" />
  </Svg>
);
export const FundIcon = () => (
  <Svg>
    <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />
  </Svg>
);
export const MemoriesIcon = () => (
  <Svg>
    <rect x="3" y="4" width="18" height="16" rx="3" />
    <circle cx="9" cy="10" r="2" />
    <path d="M21 16l-5-5-9 9" />
  </Svg>
);
export const ChevronLeft = () => (
  <Svg size={18} width={2.2}>
    <path d="M15 6l-6 6 6 6" />
  </Svg>
);
export const ChevronRight = () => (
  <Svg size={18} width={2.2}>
    <path d="M9 6l6 6-6 6" />
  </Svg>
);
export const CheckIcon = () => (
  <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12l5 5 9-10" />
  </svg>
);
export const TerminalIcon = () => (
  <Svg size={18}>
    <path d="M4 17l6-6-6-6M12 19h8" />
  </Svg>
);
export const MountainIcon = () => (
  <Svg size={26}>
    <path d="M3 20l6-12 4 7 3-4 5 9z" />
  </Svg>
);
export const ArrowOutIcon = () => (
  <Svg size={18} width={2.2}>
    <path d="M7 17L17 7M9 7h8v8" />
  </Svg>
);
