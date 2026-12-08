"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from "lucide-react";

export default function ProductImageGallery({ images = [], alt = "Product" }) {
  const list = useMemo(
    () => [...new Set((Array.isArray(images) ? images : []).map((s) => String(s || "").trim()).filter(Boolean))],
    [images]
  );

  const [index, setIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });

  // Swipe / pinch / pan refs
  const swipeStartXRef = useRef(null);
  const pinchStartDistRef = useRef(null);
  const pinchStartZoomRef = useRef(1);
  const panStartRef = useRef(null);
  const panOriginRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    setIndex(0);
    setLightboxOpen(false);
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [list.join("|")]);

  const resetZoom = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const goTo = (nextIdx) => {
    if (list.length <= 1) return;
    const wrapped = (nextIdx + list.length) % list.length;
    setIndex(wrapped);
    resetZoom();
  };

  if (list.length === 0) {
    return (
      <div className="grid h-44 place-items-center overflow-hidden rounded-2xl bg-zinc-50 dark:bg-zinc-800">
        <span className="text-5xl">🛍️</span>
      </div>
    );
  }

  const currentSrc = list[index] || list[0];
  const hasMultiple = list.length > 1;

  const handleInlineTouchStart = (e) => {
    if (e.touches.length === 1) {
      swipeStartXRef.current = e.touches[0].clientX;
    }
  };

  const handleInlineTouchEnd = (e) => {
    if (swipeStartXRef.current == null || e.changedTouches.length === 0) return;
    const dx = e.changedTouches[0].clientX - swipeStartXRef.current;
    swipeStartXRef.current = null;
    if (Math.abs(dx) > 36 && hasMultiple) {
      goTo(dx < 0 ? index + 1 : index - 1);
    }
  };

  const getTouchDistance = (t1, t2) => Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

  const handleLightboxTouchStart = (e) => {
    if (e.touches.length === 2) {
      pinchStartDistRef.current = getTouchDistance(e.touches[0], e.touches[1]);
      pinchStartZoomRef.current = zoom;
      swipeStartXRef.current = null;
      panStartRef.current = null;
    } else if (e.touches.length === 1) {
      if (zoom > 1) {
        panStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        panOriginRef.current = { ...pan };
      } else {
        swipeStartXRef.current = e.touches[0].clientX;
      }
    }
  };

  const handleLightboxTouchMove = (e) => {
    if (e.touches.length === 2 && pinchStartDistRef.current) {
      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      const nextZoom = Math.min(3.5, Math.max(1, pinchStartZoomRef.current * (dist / pinchStartDistRef.current)));
      setZoom(nextZoom);
      if (nextZoom <= 1.02) setPan({ x: 0, y: 0 });
    } else if (e.touches.length === 1 && zoom > 1 && panStartRef.current) {
      const dx = e.touches[0].clientX - panStartRef.current.x;
      const dy = e.touches[0].clientY - panStartRef.current.y;
      const maxOffset = (zoom - 1) * 160;
      setPan({
        x: Math.max(-maxOffset, Math.min(maxOffset, panOriginRef.current.x + dx)),
        y: Math.max(-maxOffset, Math.min(maxOffset, panOriginRef.current.y + dy)),
      });
    }
  };

  const handleLightboxTouchEnd = (e) => {
    if (pinchStartDistRef.current && e.touches.length < 2) {
      pinchStartDistRef.current = null;
      if (zoom <= 1.05) resetZoom();
    }
    panStartRef.current = null;
    if (zoom <= 1 && swipeStartXRef.current != null && e.changedTouches.length > 0) {
      const dx = e.changedTouches[0].clientX - swipeStartXRef.current;
      swipeStartXRef.current = null;
      if (Math.abs(dx) > 40 && hasMultiple) {
        goTo(dx < 0 ? index + 1 : index - 1);
      }
    }
  };

  return (
    <div className="space-y-2">
      {/* Main Swipeable Card */}
      <div
        onTouchStart={handleInlineTouchStart}
        onTouchEnd={handleInlineTouchEnd}
        onClick={() => {
          resetZoom();
          setLightboxOpen(true);
        }}
        className="relative flex h-48 w-full cursor-zoom-in items-center justify-center overflow-hidden rounded-2xl bg-zinc-50 select-none dark:bg-zinc-800"
      >
        <img
          src={currentSrc}
          alt={`${alt} ${index + 1}`}
          draggable={false}
          className="h-full w-full object-contain p-3 transition-opacity duration-200"
        />

        {/* Counter Pill */}
        {hasMultiple && (
          <span className="absolute right-2.5 top-2.5 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-bold text-white tabular-nums">
            {index + 1} / {list.length}
          </span>
        )}

        {/* Zoom Hint Pill */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            resetZoom();
            setLightboxOpen(true);
          }}
          aria-label="Zoom image"
          className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-bold text-zinc-800 backdrop-blur dark:bg-zinc-900/90 dark:text-zinc-100"
        >
          <ZoomIn size={12} /> Zoom
        </button>

        {/* Prev / Next Arrows */}
        {hasMultiple && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goTo(index - 1);
              }}
              aria-label="Previous image"
              className="absolute left-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-zinc-800 transition hover:bg-white dark:bg-zinc-900/90 dark:text-zinc-100"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goTo(index + 1);
              }}
              aria-label="Next image"
              className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-zinc-800 transition hover:bg-white dark:bg-zinc-900/90 dark:text-zinc-100"
            >
              <ChevronRight size={16} />
            </button>
          </>
        )}
      </div>

      {/* Thumbnail Strip + Dots when > 1 image */}
      {hasMultiple && (
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {list.map((src, idx) => (
            <button
              key={`${idx}-${src.slice(0, 24)}`}
              type="button"
              onClick={() => goTo(idx)}
              className={`h-12 w-12 shrink-0 overflow-hidden rounded-xl border bg-zinc-50 p-1 transition dark:bg-zinc-800 ${
                idx === index
                  ? "border-zinc-900 ring-1 ring-zinc-900/20 dark:border-white"
                  : "border-zinc-200 opacity-70 hover:opacity-100 dark:border-zinc-700"
              }`}
              aria-label={`View image ${idx + 1}`}
            >
              <img src={src} alt={`${alt} thumbnail ${idx + 1}`} className="h-full w-full object-contain" />
            </button>
          ))}
        </div>
      )}

      {/* Fullscreen Pinch-to-Zoom & Swipe Lightbox */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-[10025] flex flex-col bg-black/95 text-white"
          onClick={() => setLightboxOpen(false)}
        >
          {/* Top Bar */}
          <div
            className="flex items-center justify-between px-4 py-3"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-xs font-semibold text-zinc-300 tabular-nums">
              {hasMultiple ? `${index + 1} / ${list.length}` : alt}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (zoom > 1) resetZoom();
                  else setZoom(2.2);
                }}
                aria-label={zoom > 1 ? "Zoom out" : "Zoom in"}
                className="grid h-9 w-9 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25"
              >
                {zoom > 1 ? <ZoomOut size={17} /> : <ZoomIn size={17} />}
              </button>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label="Close zoom view"
                className="grid h-9 w-9 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Interactive Zoom Canvas */}
          <div
            className="relative flex flex-1 items-center justify-center overflow-hidden touch-none"
            onClick={(e) => {
              e.stopPropagation();
              if (zoom > 1) resetZoom();
              else setZoom(2.2);
            }}
            onTouchStart={handleLightboxTouchStart}
            onTouchMove={handleLightboxTouchMove}
            onTouchEnd={handleLightboxTouchEnd}
          >
            <img
              src={currentSrc}
              alt={`${alt} zoomed ${index + 1}`}
              draggable={false}
              style={{
                transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
                transition: panStartRef.current || pinchStartDistRef.current ? "none" : "transform 180ms ease-out",
              }}
              className="max-h-[75vh] max-w-[92vw] object-contain select-none"
            />

            {hasMultiple && zoom <= 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goTo(index - 1);
                  }}
                  aria-label="Previous image"
                  className="absolute left-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25"
                >
                  <ChevronLeft size={20} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goTo(index + 1);
                  }}
                  aria-label="Next image"
                  className="absolute right-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25"
                >
                  <ChevronRight size={20} />
                </button>
              </>
            )}
          </div>

          {/* Bottom Helper & Thumbnails */}
          <div
            className="flex flex-col items-center gap-2.5 px-4 pb-6 pt-2"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-[11px] text-zinc-400">
              {zoom > 1 ? "Drag to pan · Tap to reset" : hasMultiple ? "Swipe to switch photos · Pinch or tap to zoom" : "Pinch or tap to zoom"}
            </p>
            {hasMultiple && (
              <div className="no-scrollbar flex max-w-full items-center gap-2 overflow-x-auto pb-1">
                {list.map((src, idx) => (
                  <button
                    key={`lb-${idx}-${src.slice(0, 20)}`}
                    type="button"
                    onClick={() => goTo(idx)}
                    className={`h-12 w-12 shrink-0 overflow-hidden rounded-xl border bg-zinc-900 p-1 transition ${
                      idx === index ? "border-white opacity-100" : "border-white/20 opacity-55 hover:opacity-90"
                    }`}
                  >
                    <img src={src} alt={`Thumb ${idx + 1}`} className="h-full w-full object-contain" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
