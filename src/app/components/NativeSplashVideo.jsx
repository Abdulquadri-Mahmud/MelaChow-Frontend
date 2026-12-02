"use client";

import { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";

const SPLASH_SESSION_KEY = "melachow_native_splash_played_v1";

function shouldBypassSplash() {
  if (typeof window === "undefined") return true;
  if (!Capacitor.isNativePlatform()) return true;
  try {
    if (window.sessionStorage.getItem(SPLASH_SESSION_KEY) === "1") return true;
  } catch {
    // ignore storage errors
  }
  const href = String(window.location.href || "").toLowerCase();
  // Never delay incoming calls, active order deep links, or payment callbacks
  if (
    href.includes("incoming_call") ||
    href.includes("callid=") ||
    href.includes("payment-callback") ||
    href.includes("trxref=") ||
    href.includes("reference=")
  ) {
    return true;
  }
  return false;
}

export default function NativeSplashVideo() {
  const [visible, setVisible] = useState(false);
  const [fading, setFading] = useState(false);
  const videoRef = useRef(null);
  const dismissedRef = useRef(false);

  const dismiss = () => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    setFading(true);
    window.setTimeout(() => {
      setVisible(false);
    }, 320);
  };

  useEffect(() => {
    if (shouldBypassSplash()) return;

    try {
      window.sessionStorage.setItem(SPLASH_SESSION_KEY, "1");
    } catch {
      // ignore storage errors
    }

    setVisible(true);

    // Hard safety timeout so the splash can never get stuck on any Android WebView
    const hardTimer = window.setTimeout(dismiss, 4200);
    return () => window.clearTimeout(hardTimer);
  }, []);

  useEffect(() => {
    if (!visible) return;
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = true;
    const playPromise = vid.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        dismiss();
      });
    }
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      className={`fixed inset-0 z-[99999] flex items-center justify-center bg-[#fdfaf5] transition-opacity duration-300 ${
        fading ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
      onClick={dismiss}
      aria-label="MelaChow splash screen"
    >
      <video
        ref={videoRef}
        src="/melachow-splash.mp4"
        autoPlay
        muted
        playsInline
        preload="auto"
        onEnded={dismiss}
        onError={dismiss}
        className="h-full w-full object-cover"
      />
    </div>
  );
}
