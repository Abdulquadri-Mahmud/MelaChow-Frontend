"use client";

import Link from "next/link";
import { ArrowRight, Package, Send, ShoppingBag, ShoppingCart } from "lucide-react";

export default function MelaChowGoBanner() {
  return (
    <section
      aria-label="MelaChow Go services"
      className="rounded-[24px] border border-[#FFE5D0] bg-gradient-to-br from-[#FFF8F2] via-[#FFFBF7] to-[#FFF2E5] p-3.5 shadow-[0_6px_24px_rgba(74,30,10,0.06)] dark:border-zinc-800 dark:from-zinc-900 dark:via-zinc-900 dark:to-zinc-950 sm:p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#FF6B00] text-white shadow-sm shadow-[#FF6B00]/30">
            <ShoppingBag size={20} strokeWidth={2.2} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-extrabold tracking-tight text-[#4A1E0A] dark:text-white sm:text-lg">
                MelaChow Go
              </h2>
              <span className="rounded-full bg-[#16A34A] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                NEW
              </span>
            </div>
            <p className="text-xs font-medium text-[#6B4423] dark:text-zinc-400">
              More than food. Get essentials and send parcels with ease.
            </p>
          </div>
        </div>
        <Link
          href="/go/orders"
          className="shrink-0 rounded-full border border-[#FFD6B5] bg-white px-2.5 py-1 text-[11px] font-bold text-[#4A1E0A] transition hover:border-[#FF6B00] hover:text-[#FF6B00] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
        >
          Go Orders
        </Link>
      </div>

      <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:gap-3">
        <Link
          href="/go/shop"
          className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-[#FFE3CC] bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:border-[#FF6B00] hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900 sm:p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="grid h-10 w-10 place-items-center rounded-full bg-[#FF6B00] text-white shadow-sm shadow-[#FF6B00]/25">
              <ShoppingCart size={18} strokeWidth={2.2} />
            </div>
            <span className="rounded-full bg-[#FFF3E8] px-2 py-0.5 text-[10px] font-bold text-[#FF6B00] dark:bg-orange-950/60">
              Groceries
            </span>
          </div>
          <div className="mt-2.5">
            <h3 className="text-sm font-extrabold text-[#4A1E0A] dark:text-white sm:text-base">Shop</h3>
            <p className="mt-0.5 text-[11px] leading-snug text-[#6B4423]/80 dark:text-zinc-400 sm:text-xs">
              Everyday essentials, delivered to your doorstep.
            </p>
          </div>
          <span className="mt-3 inline-flex items-center gap-1 text-xs font-extrabold text-[#FF6B00]">
            Explore Shop
            <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>

        <Link
          href="/go/send"
          className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-[#FFE3CC] bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:border-[#4A1E0A] hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900 sm:p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="grid h-10 w-10 place-items-center rounded-full bg-[#4A1E0A] text-white shadow-sm">
              <Send size={17} strokeWidth={2.2} />
            </div>
            <span className="rounded-full bg-[#F5ECE6] px-2 py-0.5 text-[10px] font-bold text-[#4A1E0A] dark:bg-zinc-800 dark:text-orange-200">
              <Package size={11} className="mr-0.5 inline" />
              Parcels
            </span>
          </div>
          <div className="mt-2.5">
            <h3 className="text-sm font-extrabold text-[#4A1E0A] dark:text-white sm:text-base">Send</h3>
            <p className="mt-0.5 text-[11px] leading-snug text-[#6B4423]/80 dark:text-zinc-400 sm:text-xs">
              Send your parcels from one location to another.
            </p>
          </div>
          <span className="mt-3 inline-flex items-center gap-1 text-xs font-extrabold text-[#4A1E0A] dark:text-[#FFA500]">
            Send a parcel
            <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>
      </div>
    </section>
  );
}
