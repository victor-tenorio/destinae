export function BrandMark({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="0 0 36 40" width={size * 0.9} height={size} fill="currentColor" aria-hidden="true">
      <path d="M4 3h13a17 17 0 1 1 0 34H4V26h7v4h6a10 10 0 1 0 0-20H4Z M2 16h12v-4l10 8-10 8v-5H2Z" />
    </svg>
  );
}
