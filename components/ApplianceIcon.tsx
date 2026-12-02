import type { ReactNode, SVGProps } from "react";

// Tiny line drawings of each appliance type — readable at 20–24px, no network requests.
const PATHS: Record<string, ReactNode> = {
  "Air Fryer": (
    <>
      <rect x="4.5" y="3" width="15" height="18" rx="4" />
      <path d="M9.5 6.5h5M4.5 11.5h15" />
      <rect x="9" y="14.5" width="6" height="2.5" rx="1.25" />
    </>
  ),
  "Multi-Cooker": (
    <>
      <path d="M5 10.5h14v6.5a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3Z" />
      <path d="M4.5 10.5a7.5 5 0 0 1 15 0M12 5.5V4M3 13.5h2M19 13.5h2" />
      <rect x="10" y="13.5" width="4" height="3" rx=".75" />
    </>
  ),
  "Grill & BBQ": (
    <>
      <path d="M4.5 10a7.5 5.5 0 0 1 15 0Z" />
      <path d="M10.5 3.5h3M12 3.5v1" />
      <path d="M4.5 12h15a7.5 5 0 0 1-15 0Z" />
      <path d="m8.5 16.3-1.8 4.7M15.5 16.3l1.8 4.7M12 17v4" />
    </>
  ),
  "Ice Cream Maker": (
    <>
      <path d="M7.5 11.5 12 21l4.5-9.5" />
      <path d="M6.5 11.5a5.5 5.5 0 0 1 11 0Z" />
      <path d="M9.6 14.5h4.8" />
    </>
  ),
  Blender: (
    <>
      <path d="M6.5 3h11l-1.6 10H8.1Z" />
      <path d="M9.5 6.5h5" />
      <rect x="6.5" y="13" width="11" height="8" rx="2" />
      <circle cx="12" cy="17" r="1.3" />
    </>
  ),
  "Food Processor": (
    <>
      <path d="M13 6V3h3v3" />
      <rect x="5" y="6" width="14" height="8" rx="2.5" />
      <path d="M9 10h6" />
      <path d="M6 14h12v5a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2Z" />
    </>
  ),
  Oven: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <path d="M3 8.5h18M6.5 6.2h.01M9.5 6.2h.01" />
      <rect x="6.5" y="11.5" width="11" height="5.5" rx="1" />
    </>
  ),
  Slushi: (
    <>
      <path d="M6.5 10h11l-1.5 11H8Z" />
      <path d="M6 10a6 4.5 0 0 1 12 0M13 5.6 15 2.5" />
      <path d="M8.6 15h6.8" />
    </>
  ),
  Coffee: (
    <>
      <path d="M4.5 9.5h11V15a4.5 4.5 0 0 1-4.5 4.5H9A4.5 4.5 0 0 1 4.5 15Z" />
      <path d="M15.5 11h1.5a2.25 2.25 0 0 1 0 4.5h-1.5M8 3.5v3M12 3.5v3" />
    </>
  ),
  Toaster: (
    <>
      <path d="M8 8V5a1.5 1.5 0 0 1 1.5-1.5h5A1.5 1.5 0 0 1 16 5v3" />
      <path d="M3.5 20v-6.5A5.5 5.5 0 0 1 9 8h6a5.5 5.5 0 0 1 5.5 5.5V20Z" />
      <path d="M20.5 13H22M7.5 16.5h3" />
    </>
  ),
  Juicer: (
    <>
      <path d="M3.5 11h17a8.5 8.5 0 0 1-17 0Z" />
      <path d="M12 11v8.5M12 11l-5.5 6M12 11l5.5 6" />
      <path d="M12 7.5V4.5M9 7.5c0-2 1.5-3 3-3" />
    </>
  ),
  Cookware: (
    <>
      <circle cx="10" cy="14" r="6.5" />
      <path d="m14.8 9.6 6-6" />
      <circle cx="10" cy="14" r="3" />
    </>
  ),
};

export function ApplianceIcon({ name, size = 22, ...p }: { name: string; size?: number } & SVGProps<SVGSVGElement>) {
  const paths = PATHS[name];
  if (!paths) return null;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...p}
    >
      {paths}
    </svg>
  );
}
