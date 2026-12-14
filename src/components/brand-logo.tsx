import Image from "next/image";

type BrandLogoProps = {
  className?: string;
  priority?: boolean;
  width?: number;
  height?: number;
};

export function BrandLogo({
  className = "",
  priority = false,
  width = 160,
  height = 40,
}: BrandLogoProps) {
  return (
    <Image
      src="/logo.webp"
      alt="Nexuses"
      width={width}
      height={height}
      priority={priority}
      className={`h-auto w-auto object-contain ${className}`}
    />
  );
}
