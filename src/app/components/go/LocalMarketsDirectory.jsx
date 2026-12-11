"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BadgeCheck, Bike, Clock, MapPin, Package, RefreshCw, Search, ShoppingBag, Store } from "lucide-react";

const naira = (kobo) => `₦${Math.round(Number(kobo || 0) / 100).toLocaleString("en-NG")}`;

const VERTICAL_LABELS = {
  all: "All Stores",
  local_market: "Local Markets",
  groceries: "Groceries",
  supermarket: "Supermarkets",
  pharmacy: "Pharmacy",
  gadgets: "Gadgets",
  warehouse: "Express Warehouse",
};

export default function LocalMarketsDirectory({
  markets = [],
  loading = false,
  selectedAddressLabel = "",
  onBack,
  onSelectMarket,
  onBrowseAllCatalogue,
  cartCount = 0,
  onOpenCart,
  onRefresh,
  refreshing = false,
}) {
  const [query, setQuery] = useState("");
  const [vertical, setVertical] = useState("all");

  const availableVerticals = useMemo(() => {
    const set = new Set(markets.map((m) => m.storeCategory || "local_market"));
    return ["all", ...Array.from(set)];
  }, [markets]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return markets
      .filter((m) => {
        if (vertical !== "all" && (m.storeCategory || "local_market") !== vertical) return false;
        if (q && !`${m.name} ${m.address || ""} ${m.branchName || ""}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => Number(Boolean(b.isOpen)) - Number(Boolean(a.isOpen)));
  }, [markets, query, vertical]);

  return (
    <div className="min-h-screen bg-white pb-28 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      {/* Top Bar matching Chowdeck Local Markets */}
      <header className="sticky top-0 z-20 border-b border-zinc-100 bg-white/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={onBack}
              aria-label="Go back"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-zinc-100 text-zinc-900 transition hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-100"
            >
              <ArrowLeft size={17} />
            </button>
            <h1 className="truncate text-base font-extrabold tracking-tight">Local Markets</h1>
          </div>

          <div className="flex items-center gap-2">
            {selectedAddressLabel && (
              <span className="hidden max-w-[180px] items-center gap-1 truncate rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 sm:inline-flex">
                <MapPin size={12} className="shrink-0 text-emerald-600" />
                <span className="truncate">{selectedAddressLabel}</span>
              </span>
            )}
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                aria-label="Refresh local markets"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-zinc-200 bg-white text-zinc-700 transition hover:border-orange-400 hover:text-orange-600 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
              >
                <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
              </button>
            )}
            <Link
              href="/go/orders"
              className="inline-flex h-9 items-center gap-1 rounded-full border border-zinc-200 bg-white px-3 text-xs font-bold text-zinc-800 transition hover:border-orange-400 hover:text-orange-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            >
              <Package size={13} />
              <span>Orders</span>
            </Link>
            {cartCount > 0 && (
              <button
                type="button"
                onClick={onOpenCart}
                className="relative inline-flex h-9 items-center gap-1.5 rounded-full bg-[#FF6B00] px-3 text-xs font-bold text-white"
              >
                <ShoppingBag size={14} />
                <span>{cartCount}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-2xl space-y-4 px-4 pt-4">
        {/* Search Input */}
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Pepper, foodstuff, rice, groceries, gadgets..."
            className="h-11 w-full rounded-2xl border border-zinc-200/80 bg-zinc-50 pl-10 pr-4 text-sm text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-orange-400 focus:bg-white dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
          />
        </div>

        {/* Dynamic Vertical Filter Pills (Local Markets, Groceries, Gadgets, Warehouse, etc.) */}
        {availableVerticals.length > 2 && (
          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
            {availableVerticals.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setVertical(v)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  vertical === v
                    ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                    : "border border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                }`}
              >
                {VERTICAL_LABELS[v] || v.replaceAll("_", " ")}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold tracking-tight text-zinc-900 dark:text-white">
            {vertical === "all" ? "All Local Markets & Stores" : VERTICAL_LABELS[vertical] || "Stores"}
          </h2>
        </div>

        {/* Market Cards */}
        {loading ? (
          <div className="space-y-4">
            {[1, 2].map((n) => (
              <div key={n} className="overflow-hidden rounded-2xl border border-zinc-100 bg-white dark:border-zinc-800 dark:bg-zinc-900">
                <div className="h-28 animate-pulse bg-zinc-200 dark:bg-zinc-800 sm:h-32" />
                <div className="space-y-2 p-3.5">
                  <div className="h-4 w-48 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
                  <div className="h-3 w-36 animate-pulse rounded bg-zinc-100 dark:bg-zinc-800" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-zinc-200/80 bg-zinc-50 p-10 text-center dark:border-zinc-800 dark:bg-zinc-900">
            <Store size={28} className="mx-auto text-zinc-400" />
            <p className="mt-2 text-sm font-bold text-zinc-900 dark:text-white">No markets found</p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Try a different search or check another store category.
            </p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {filtered.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMarket(m)}
                className="group block w-full overflow-hidden rounded-2xl bg-white text-left transition dark:bg-zinc-900"
              >
                <div className="relative h-28 w-full overflow-hidden bg-zinc-100 dark:bg-zinc-800 sm:h-32">
                  <img
                    src={m.coverImage || "/go/shop-card.jpg"}
                    alt={m.name}
                    className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${
                      !m.isOpen ? "grayscale-[25%]" : ""
                    }`}
                  />
                  {!m.isOpen && (
                    <div className="absolute inset-0 bg-black/20" />
                  )}
                  <span className="absolute left-2.5 top-2.5 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-bold text-zinc-800 backdrop-blur dark:bg-zinc-900/90 dark:text-zinc-200">
                    {VERTICAL_LABELS[m.storeCategory] || "Local Market"}
                  </span>
                </div>

                <div className="px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="truncate text-sm font-extrabold text-zinc-900 dark:text-white sm:text-base">
                      {m.name}
                    </h3>
                    <span className="inline-flex shrink-0 items-center gap-1 text-emerald-600 dark:text-emerald-400">
                      <BadgeCheck size={16} />
                    </span>
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                    <span className="inline-flex items-center gap-1 font-medium">
                      <Bike size={12} className="text-zinc-500" />
                      From {naira(m.deliveryFeeFromKobo)}
                    </span>
                    <span className="text-zinc-300 dark:text-zinc-700">|</span>
                    <span className={`font-bold ${m.isOpen ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500 dark:text-rose-400"}`}>
                      {m.isOpen ? "Open" : "Closed"}
                    </span>
                    <span className="text-zinc-300 dark:text-zinc-700">|</span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                      <Clock size={11} /> {m.prepTimeLabel || "25 - 35 min"}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
