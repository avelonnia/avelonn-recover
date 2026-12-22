import Image from 'next/image';

interface BrandMarkProps {
  size?: number;
  className?: string;
}

export function BrandMark({ size = 32, className = '' }: BrandMarkProps) {
  return (
    <Image
      src="/brand/avelonn-mark.png"
      alt="Avelonn"
      width={size}
      height={size}
      priority
      className={`shrink-0 rounded-[5px] object-cover ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

interface BrandLockupProps {
  className?: string;
}

export function BrandLockup({ className = 'h-10 w-auto' }: BrandLockupProps) {
  return (
    <Image
      src="/brand/avelonn-lockup.png"
      alt="Avelonn"
      width={568}
      height={349}
      priority
      className={`shrink-0 object-contain ${className}`}
    />
  );
}
