"use client";

import { useState } from "react";

// Shows public/escudos/logo.png and hides itself if the file is missing, instead of leaving an empty white box.
export default function Logo() {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/escudos/logo.png" alt="" className="h-10 w-auto rounded bg-white/95 p-0.5"
      ref={(img) => { if (img?.complete && img.naturalWidth === 0) setFailed(true); }}
      onError={() => setFailed(true)}
    />
  );
}
