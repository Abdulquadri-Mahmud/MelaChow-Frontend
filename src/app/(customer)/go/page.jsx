"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Clock, Send, ShoppingBag, ShoppingCart, Sparkles } from "lucide-react";
import { goApi } from "@/lib/api/go";

const services = [
  {
    href: "/go/shop",
    title: "Shop",
    detail: "Get everyday essentials delivered to your doorstep. Browse our catalogue or request anything you need.",
    image: "/go/shop-card.jpg",
    icon: ShoppingCart,
    iconBg: "bg-[#FF6B00] text-white",
    cta: "Explore Shop",
    ctaColor: "text-[#FF6B00] dark:text-orange-400",
  },
  {
    href: "/go/send",
    title: "Send",
    detail: "Send your parcels from one location to another with ease. Instant quote and verified rider handoff.",
    image: "/go/send-card.jpg",
    icon: Send,
    iconBg: "bg-[#4A1E0A] text-white",
    cta: "Send a parcel",
    ctaColor: "text-[#4A1E0A] dark:text-orange-300",
  },
];

export default function MelaChowGoPage() {
  const router = useRouter();
  const [sendStatus, setSendStatus] = useState(null);

  useEffect(() => {
    goApi.sendPolicy().then((res) => {
      if (res?.policy?.operatingStatus) setSendStatus(res.policy.operatingStatus);
    }).catch(() => null);
  }, []);

  return (
    <main className="min-h-screen bg-[#FFFDFB] pb-28 text-[#4A1E0A] dark:bg-zinc-950 dark:text-zinc-100">
      <header className="sticky top-0 z-20 border-b border-[#FFE5D0] bg-white/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
        <div className="mx-auto flex max-w-xl items-center justify-between px-3 py-2.5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== "undefined" && window.history.length > 1) {
                  router.back();
                } else {
                  router.push("/home");
                }
              }}
              className="grid h-8 w-8 place-items-center rounded-full bg-[#FFF3E8] text-[#4A1E0A] transition hover:bg-[#FFE3CC] dark:bg-zinc-800 dark:text-zinc-100"
              aria-label="Go back"
            >
              <ArrowLeft size={16} />
            </button>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#FF6B00]">MelaChow</p>
              <h1 className="text-base font-extrabold leading-tight">MelaChow Go</h1>
            </div>
          </div>
          <Link
            href="/go/orders"
            className="inline-flex items-center gap-1 rounded-full bg-[#FF6B00] px-3 py-1.5 text-[11px] font-extrabold text-white shadow-sm transition hover:bg-[#e55f00]"
          >
            <ShoppingBag size={13} />
            Orders
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-xl px-3 pt-3.5">
        <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-[#4A1E0A] via-[#63290E] to-[#FF6B00] px-4 py-5 text-white shadow-md">
          <div className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold text-[#FFA500]">
            <Sparkles size={12} /> MELACHOW GO · NEW
          </div>
          <h2 className="mt-2.5 text-lg font-extrabold leading-snug sm:text-2xl">
            More than food. Essentials &amp; parcels, delivered.
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-white/85">
            Shop groceries from our catalogue or request anything, or send a parcel across town with a verified rider.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/go/shop" className="inline-flex items-center gap-1.5 rounded-full bg-[#FF6B00] px-4 py-2 text-xs font-extrabold text-white shadow">
              Start Shopping <ArrowRight size={14} />
            </Link>
            <Link href="/go/send" className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-4 py-2 text-xs font-extrabold text-white">
              Send a Parcel <ArrowRight size={14} />
            </Link>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {services.map(({ href, title, detail, image, icon: Icon, iconBg, cta, ctaColor }) => {
            const isSendCard = title === "Send";
            const isSendClosed = isSendCard && sendStatus && !sendStatus.isOpen;
            return (
            <Link
              key={title}
              href={href}
              className="group relative isolate flex min-h-[130px] flex-col justify-between overflow-hidden rounded-2xl border border-[#FFE5D0] bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-[#FF6B00] dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="absolute inset-y-0 right-0 -z-20 w-[44%] opacity-90">
                <Image src={image} alt={title} fill sizes="(max-width: 640px) 45vw, 22vw" className="object-cover" />
              </div>
              <div className="absolute inset-0 -z-10 bg-gradient-to-r from-white via-white/95 to-white/20 dark:from-zinc-900 dark:via-zinc-900/95 dark:to-zinc-900/20" />
              <div className="max-w-[66%]">
                <div className={`grid h-9 w-9 place-items-center rounded-xl ${iconBg} shadow-sm`}>
                  <Icon size={17} />
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <h3 className="text-base font-extrabold">{title}</h3>
                  {isSendCard && sendStatus && (
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      isSendClosed
                        ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                        : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                    }`}>
                      <Clock size={10} />
                      {isSendClosed ? "Closed" : "Open"}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[#6B4423]/80 dark:text-zinc-400">
                  {isSendClosed && sendStatus?.nextOpenText ? `${sendStatus.nextOpenText}. ` : ""}
                  {detail}
                </p>
              </div>
              <span className={`mt-3 inline-flex items-center gap-1 text-xs font-extrabold ${ctaColor}`}>
                {cta} <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" />
              </span>
            </Link>
            );
          })}
        </div>

        <p className="mx-auto mt-6 max-w-2xl text-center text-xs leading-5 text-[#6B4423]/70 dark:text-zinc-400">
          Catalogue items are sourced fresh after your order is confirmed. If an item&apos;s price or availability changes, we always ask for your approval before purchase.
        </p>
      </section>
    </main>
  );
}
