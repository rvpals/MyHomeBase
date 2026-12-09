"use client";

// `LocationMap`, loaded client-only. Leaflet touches `window` at import time, so the
// map can never render on the server; every screen with a map used to repeat this
// same `dynamic()` block.
//
// Two variants only because the loading placeholder matches the map's own height:
// `LazyLocationMap` for the usual h-64 map, `LazyLocationMapTall` for the photo map
// dialog's h-80 one. Same component and props either way.

import dynamic from "next/dynamic";

function loadingBox(heightClass: string) {
  function LoadingMap() {
    return (
      <div
        className={`grid ${heightClass} place-items-center rounded-md border border-line text-sm text-muted`}
      >
        Loading map…
      </div>
    );
  }
  return LoadingMap;
}

export const LazyLocationMap = dynamic(
  () => import("@/components/location-map").then((module) => module.LocationMap),
  { ssr: false, loading: loadingBox("h-64") },
);

export const LazyLocationMapTall = dynamic(
  () => import("@/components/location-map").then((module) => module.LocationMap),
  { ssr: false, loading: loadingBox("h-80") },
);
