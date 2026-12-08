"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import BottomNav from "../BottomNav";

const subscribe = () => () => {};
const HIDE_ON_ROUTES = [
  "/auth/signin", "/auth/login", "/auth/signup", "/auth/register",
  "/auth/verify-account", "/auth/verify-registration", "/auth/set-password",
  "/auth/forgot-password", "/auth/reset-password", "/vendors/auth",
  "/admin/auth", "/combo-details", "/food-details", "/orders",
];

const NON_KEYBOARD_INPUT_TYPES = new Set([
  "checkbox", "radio", "file", "button", "submit", "reset", "range", "color", "image", "hidden",
]);

const isEditable = (element) => {
  if (!(element instanceof HTMLElement)) return false;
  if (element.isContentEditable || element.tagName === "TEXTAREA") return true;
  if (element.tagName === "INPUT") {
    const type = String(element.getAttribute("type") || "text").toLowerCase();
    return !NON_KEYBOARD_INPUT_TYPES.has(type);
  }
  return false;
};

export default function ConditionalBottomNav() {
  const pathname = usePathname();
  const isMounted = useSyncExternalStore(subscribe, () => true, () => false);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);

  useEffect(() => {
    if (!isMounted || typeof window === "undefined") return;

    let maximumViewportHeight = window.visualViewport?.height || window.innerHeight;
    let blurTimer;
    const updateFromViewport = () => {
      const height = window.visualViewport?.height || window.innerHeight;
      maximumViewportHeight = Math.max(maximumViewportHeight, height);
      setIsKeyboardOpen(maximumViewportHeight - height > 120 || isEditable(document.activeElement));
    };
    const handleFocusIn = (event) => {
      if (isEditable(event.target)) setIsKeyboardOpen(true);
    };
    const handleFocusOut = () => {
      clearTimeout(blurTimer);
      blurTimer = window.setTimeout(updateFromViewport, 120);
    };
    const handleOrientationChange = () => {
      maximumViewportHeight = window.visualViewport?.height || window.innerHeight;
      setIsKeyboardOpen(false);
    };

    window.visualViewport?.addEventListener("resize", updateFromViewport);
    window.addEventListener("focusin", handleFocusIn);
    window.addEventListener("focusout", handleFocusOut);
    window.addEventListener("orientationchange", handleOrientationChange);

    return () => {
      clearTimeout(blurTimer);
      window.visualViewport?.removeEventListener("resize", updateFromViewport);
      window.removeEventListener("focusin", handleFocusIn);
      window.removeEventListener("focusout", handleFocusOut);
      window.removeEventListener("orientationchange", handleOrientationChange);
    };
  }, [isMounted]);

  if (!isMounted) return null;
  const shouldHide = pathname === "/" || HIDE_ON_ROUTES.some((route) => pathname?.startsWith(route));
  if (shouldHide || isKeyboardOpen) return null;
  return <BottomNav />;
}