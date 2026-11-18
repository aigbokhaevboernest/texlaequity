// src/components/ProductImage.tsx
import { useState } from "react";
import type { ComponentType } from "react";

export function ProductImage({
  src,
  alt,
  Icon,
  fallback = "icon",
  className = "",
}: {
  src: string;
  alt: string;
  Icon: ComponentType<{ className?: string }>;
  fallback?: "icon" | "hide";
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    if (fallback === "hide") return null;
    return (
      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-800 to-slate-950">
        <Icon className="h-8 w-8 text-white/90" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`h-full w-full object-cover ${className}`}
    />
  );
}
