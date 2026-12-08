"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ShoppingBag } from "lucide-react";
import { useCart } from "@/app/context/CartContext";
import { useFoodModalStore } from "@/app/store/foodModalStore";
import { useComboModalStore } from "@/app/store/comboModalStore";

const ALLOWED_EXACT_ROUTES = new Set([
  "/home",
  "/search",
  "/all-restaurants",
  "/all-foods",
  "/trending-foods",
  "/trending-restaurants",
]);

function isAllowedRoute(pathname = "") {
  const clean = String(pathname || "").replace(/\/+$/, "") || "/";
  if (ALLOWED_EXACT_ROUTES.has(clean)) return true;
  if (clean.startsWith("/restaurants/")) return true;
  return false;
}

const NON_KEYBOARD_INPUT_TYPES = new Set([
  "checkbox", "radio", "file", "button", "submit", "reset", "range", "color", "image", "hidden",
]);

const isEditable = (el) => {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable || el.tagName === "TEXTAREA") return true;
  if (el.tagName === "INPUT") {
    const type = String(el.getAttribute("type") || "text").toLowerCase();
    return !NON_KEYBOARD_INPUT_TYPES.has(type);
  }
  return false;
};

export default function FloatingCartBar() {
  const pathname = usePathname();
  const { cart, cartItemCount, isModalOpen } = useCart();
  const { isOpen: isFoodModalOpen } = useFoodModalStore();
  const { isOpen: isComboModalOpen } = useComboModalStore();
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);

  // Hide cleanly while mobile keyboard is active (e.g. typing in Search)
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    let maxHeight = window.visualViewport?.height || window.innerHeight;
    let blurTimer;
    const onResize = () => {
      const h = window.visualViewport?.height || window.innerHeight;
      maxHeight = Math.max(maxHeight, h);
      setIsKeyboardOpen(maxHeight - h > 120 || isEditable(document.activeElement));
    };
    const onFocusIn = (e) => {
      if (isEditable(e.target)) setIsKeyboardOpen(true);
    };
    const onFocusOut = () => {
      clearTimeout(blurTimer);
      blurTimer = window.setTimeout(onResize, 120);
    };
    window.visualViewport?.addEventListener("resize", onResize);
    window.addEventListener("focusin", onFocusIn);
    window.addEventListener("focusout", onFocusOut);
    return () => {
      clearTimeout(blurTimer);
      window.visualViewport?.removeEventListener("resize", onResize);
      window.removeEventListener("focusin", onFocusIn);
      window.removeEventListener("focusout", onFocusOut);
    };
  }, []);

  const { subtotal, storeLabel } = useMemo(() => {
    let sum = 0;
    const stores = new Set();
    for (const item of cart || []) {
      const unit = Number(item?.price_naira ?? item?.price ?? 0);
      const qty = Number(item?.quantity || 1);
      if (Number.isFinite(unit) && Number.isFinite(qty)) {
        sum += unit * qty;
      }
      if (item?.storeName) stores.add(item.storeName);
    }
    const storeNames = [...stores];
    return {
      subtotal: Math.round(sum),
      storeLabel:
        storeNames.length === 1
          ? storeNames[0]
          : storeNames.length > 1
            ? `${storeNames.length} restaurants`
            : "",
    };
  }, [cart]);

  const shouldShow =
    cartItemCount > 0 &&
    isAllowedRoute(pathname) &&
    !isModalOpen &&
    !isFoodModalOpen &&
    !isComboModalOpen &&
    !isKeyboardOpen;

  return (
    <AnimatePresence>
      {shouldShow && (
        <motion.div
          initial={{ y: 24, opacity: 0, scale: 0.97 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 24, opacity: 0, scale: 0.97 }}
          transition={{ type: "spring", stiffness: 360, damping: 28 }}
          className="pointer-events-none fixed inset-x-0 z-[9980] mx-auto w-full max-w-md px-3"
          style={{ bottom: "calc(5.65rem + env(safe-area-inset-bottom))" }}
        >
          <Link
            href="/orders?activeTab=cart"
            className="pointer-events-auto flex items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-orange-600 to-orange-500 px-3.5 py-2.5 text-white shadow-[0_10px_28px_rgba(234,88,12,0.38)] ring-1 ring-white/20 active:scale-[0.98] transition"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                <ShoppingBag size={16} className="text-white" />
              </div>
              <div className="min-w-0 leading-tight">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-extrabold tracking-tight">
                    View Cart &amp; Checkout
                  </span>
                  <span className="rounded-full bg-white/25 px-1.5 py-0.5 text-[10px] font-black leading-none">
                    {cartItemCount}
                  </span>
                </div>
                {storeLabel && (
                  <p className="mt-0.5 truncate text-[10px] font-medium text-orange-100">
                    {storeLabel}
                  </p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <span className="text-sm font-black tabular-nums">
                ₦{subtotal.toLocaleString("en-NG")}
              </span>
              <ArrowRight size={15} strokeWidth={2.5} className="text-white/90" />
            </div>
          </Link>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
