"use client";

import { useState } from "react";
import Image, { type ImageProps } from "next/image";

/**
 * Product uploads are served by the API reverse proxy at /api/v1/media/.
 * Send those URLs straight from the browser so Next's optimizer doesn't try to
 * fetch them from the frontend server, which has no /api/v1 media route.
 *
 * If an image ever fails to load (file missing on the server, bad URL), a quiet
 * branded placeholder is shown instead of the browser's broken-image alt text.
 */
export function MediaImage(props: ImageProps) {
  const [failed, setFailed] = useState(false);
  const src = typeof props.src === "string" ? props.src : "";
  const isApiUpload = src.startsWith("/api/v1/media/") || src.includes("/api/v1/media/");

  if (failed || (typeof props.src === "string" && !src.trim())) {
    return <MediaPlaceholder fill={Boolean(props.fill)} label={typeof props.alt === "string" ? props.alt : ""} />;
  }

  return (
    <Image
      {...props}
      alt={props.alt}
      unoptimized={props.unoptimized || isApiUpload}
      onError={(event) => {
        setFailed(true);
        props.onError?.(event);
      }}
    />
  );
}

function MediaPlaceholder({ fill, label }: { fill: boolean; label: string }) {
  return (
    <span
      role="img"
      aria-label={label || "Image unavailable"}
      className={
        (fill ? "absolute inset-0 " : "block h-full w-full ") +
        "flex items-center justify-center bg-paper-alt"
      }
    >
      {/* Plain img: the placeholder must never depend on the optimizer itself. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo-sm.png" alt="" aria-hidden className="h-14 w-auto opacity-25 grayscale" />
    </span>
  );
}
