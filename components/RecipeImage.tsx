"use client";

import { useState } from "react";
import { sizedImage } from "@/lib/text";

/** Remote image with a soft placeholder when missing or blocked. */
export function RecipeImage({
  src,
  alt,
  width,
  className = "",
  eager,
}: {
  src?: string;
  alt: string;
  width: number;
  className?: string;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const url = sizedImage(src, width);
  if (!url || failed) {
    return (
      <div
        className={`flex items-center justify-center bg-surface-2 text-3xl font-extrabold text-black/15 ${className}`}
        aria-hidden
      >
        {alt.trim().charAt(0).toUpperCase()}
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`bg-surface-2 object-cover ${className}`}
    />
  );
}
