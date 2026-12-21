export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-xl bg-gradient-to-r from-border-subtle/70 via-surface-frame to-border-subtle/70 ${className}`}
    />
  );
}
