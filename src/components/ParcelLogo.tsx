interface ParcelLogoProps {
  size?: number;
  className?: string;
}

/**
 * Geometric Google-style Material Design logo for Parcel:
 * Layered tonal facets representing a sealed app package ready to save or share.
 */
export function ParcelLogo({ size = 36, className = '' }: ParcelLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* M3 Tonal Squircle Backing */}
      <rect
        x="2"
        y="2"
        width="36"
        height="36"
        rx="11"
        fill="var(--m3-primary)"
      />
      {/* Subtle top-right Material tonal highlight arc */}
      <path
        d="M22 2H27C33.0751 2 38 6.92487 38 13V18C32.4 16.5 24.5 9.8 22 2Z"
        fill="var(--m3-primary-container)"
        fillOpacity="0.28"
      />
      {/* Parcel Isometric Box: Top Lid Facet */}
      <path
        d="M20 8.5L30.5 14.3L20 20.1L9.5 14.3L20 8.5Z"
        fill="var(--m3-primary-container)"
      />
      {/* Parcel Left Facet */}
      <path
        d="M9.5 14.3L20 20.1V31.5L9.5 25.7V14.3Z"
        fill="var(--m3-on-primary)"
        fillOpacity="0.96"
      />
      {/* Parcel Right Shadow Facet */}
      <path
        d="M30.5 14.3L20 20.1V31.5L30.5 25.7V14.3Z"
        fill="var(--m3-secondary-container)"
        fillOpacity="0.92"
      />
      {/* Google Material Ribbon Fold Across Top + Front */}
      <path
        d="M14.7 11.4L25.3 17.2L22.5 18.75L11.9 12.95L14.7 11.4Z"
        fill="var(--m3-on-primary)"
      />
      <path
        d="M22.5 18.75L25.3 17.2V22.6L22.5 24.15V18.75Z"
        fill="var(--m3-primary-container)"
      />
    </svg>
  );
}
