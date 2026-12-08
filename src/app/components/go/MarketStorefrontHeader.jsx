"use client";

import Link from "next/link";
import { ArrowLeft, BadgeCheck, Clock, Package, Search, ShoppingBag } from "lucide-react";

const naira = (kobo) => `₦${Math.round(Number(kobo || 0) / 100).toLocaleString("en-NG")}`;

export default function MarketStorefrontHeader({
  market,
  onBack,
  onFocusSearch,
  cartCount = 0,
  onOpenCart,
}) {
  if (!market) return null;

  return (
    <div className="bg-white dark:bg-zinc-950">
      {/* Full-bleed cover banner (compact height so products appear immediately) */}
      <div className="relative h-32 w-full overflow-hidden bg-zinc-200 dark:bg-zinc-800 sm:h-40">
        <img
          src={market.coverImage || "/go/shop-card.jpg"}
          alt={market.name}
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/15 to-black/30" />

        {/* Floating Top Controls */}
        <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 pt-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to markets"
            className="grid h-9 w-9 place-items-center rounded-full bg-white/95 text-zinc-900 shadow-md backdrop-blur transition hover:bg-white dark:bg-zinc-900/90 dark:text-white"
          >
            <ArrowLeft size={17} />
          </button>

          <div className="flex items-center gap-2">
            <Link
              href="/go/orders"
              className="inline-flex h-9 items-center gap-1 rounded-full bg-white/95 px-3 text-xs font-bold text-zinc-900 shadow-md backdrop-blur transition hover:bg-white dark:bg-zinc-900/90 dark:text-white"
            >
              <Package size={13} />
              <span>Orders</span>
            </Link>
            {onFocusSearch && (
              <button
                type="button"
                onClick={onFocusSearch}
                aria-label="Search market items"
                className="grid h-9 w-9 place-items-center rounded-full bg-white/95 text-zinc-900 shadow-md backdrop-blur transition hover:bg-white dark:bg-zinc-900/90 dark:text-white"
              >
                <Search size={17} />
              </button>
            )}
            {cartCount > 0 && onOpenCart && (
              <button
                type="button"
                onClick={onOpenCart}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#FF6B00] px-3 text-xs font-bold text-white shadow-md"
              >
                <ShoppingBag size={14} />
                <span>{cartCount}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Overlapping Circular Avatar + Market Identity */}
      <div className="mx-auto max-w-5xl px-4 pb-3">
        <div className="-mt-8 flex flex-col items-center text-center">
          <div className="h-16 w-16 overflow-hidden rounded-full border-4 border-white bg-zinc-100 shadow-md dark:border-zinc-950 dark:bg-zinc-800">
            <img
              src={market.logoImage || market.coverImage || "/go/shop-card.jpg"}
              alt={market.name}
              className="h-full w-full object-cover"
            />
          </div>

          <h1 className="mt-2 text-lg font-extrabold tracking-tight text-zinc-900 dark:text-white sm:text-xl">
            {market.name}
          </h1>

          <div className="mt-0.5 flex flex-wrap items-center justify-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
              <BadgeCheck size={14} /> Verified
            </span>
            <span className="text-zinc-300 dark:text-zinc-700">·</span>
            <span className={`font-semibold ${market.isOpen ? "text-zinc-600 dark:text-zinc-300" : "text-rose-500 dark:text-rose-400"}`}>
              {market.nextOpenText || (market.isOpen ? "Open now" : "Currently closed")}
            </span>
          </div>

          {/* 3-Column Info Card (Delivery Fee | Prep Time | Status) */}
          <div className="mt-3 grid w-full max-w-lg grid-cols-3 divide-x divide-zinc-200/80 rounded-2xl border border-zinc-200/80 bg-white px-2 py-2.5 text-center dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="px-2">
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Delivery Fee</p>
              <p className="mt-0.5 text-xs font-extrabold text-zinc-900 dark:text-white sm:text-sm">
                {naira(market.deliveryFeeFromKobo)}
              </p>
            </div>
            <div className="px-2">
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Preparation time</p>
              <p className="mt-0.5 inline-flex items-center justify-center gap-1 text-xs font-extrabold text-zinc-900 dark:text-white sm:text-sm">
                <Clock size={12} className="text-zinc-500" />
                {market.prepTimeLabel || "25 - 35 min"}
              </p>
            </div>
            <div className="px-2">
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Status</p>
              <p className={`mt-0.5 text-xs font-extrabold sm:text-sm ${market.isOpen ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500 dark:text-rose-400"}`}>
                {market.isOpen ? "Open" : "Closed"}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
