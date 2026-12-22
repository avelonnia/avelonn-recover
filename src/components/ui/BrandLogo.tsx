import Image from 'next/image';

interface BrandMarkProps {
  size?: number;
  className?: string;
}

export function BrandMark({ size = 32, className = '' }: BrandMarkProps) {
  return (
    <Image
      src="/brand/avelonn-mark.png"
      alt="Avelonn Recover"
      width={size}
      height={size}
      priority
      className={`shrink-0 rounded-[7px] object-contain ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

interface BrandLockupProps {
  className?: string;
  variant?: 'light' | 'dark';
}

export function BrandLockup({ className = 'h-9 w-auto', variant = 'light' }: BrandLockupProps) {
  const src =
    variant === 'dark' ? '/brand/avelonn-lockup-dark.png' : '/brand/avelonn-lockup.png';
  return (
    <Image
      src={src}
      alt="Avelonn Recover"
      width={568}
      height={234}
      priority
      className={`shrink-0 object-contain ${className}`}
    />
  );
}
