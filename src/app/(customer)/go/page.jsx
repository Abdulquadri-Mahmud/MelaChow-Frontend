"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, Send, ShoppingBag, ShoppingCart, Sparkles } from "lucide-react";

const services = [
  {
    href: "/go/shop",
    title: "Shop",
    detail: "Get everyday essentials delivered to your doorstep. Browse our catalogue or request anything you need.",
    icon: ShoppingCart,
    iconBg: "bg-[#FF6B00] text-white",
    cta: "Explore Shop",
    ctaColor: "text-[#FF6B00]",
  },
  {
    href: "/go/send",
    title: "Send",
    detail: "Send your parcels from one location to another with ease. Instant quote and verified rider handoff.",
    icon: Send,
    iconBg: "bg-[#4A1E0A] text-white",
    cta: "Send a parcel",
    ctaColor: "text-[#4A1E0A]",
  },
];

export default function MelaChowGoPage() {
  return (
    <main className="min-h-screen bg-[#FFFDFB] pb-28 text-[#4A1E0A]">
      <header className="sticky top-0 z-20 border-b border-[#FFE5D0] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <Link
              href="/home"
              className="grid h-9 w-9 place-items-center rounded-full bg-[#FFF3E8] text-[#4A1E0A] transition hover:bg-[#FFE3CC]"
              aria-label="Back to MelaChow Home"
            >
              <ArrowLeft size={18} />
            </Link>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#FF6B00]">MelaChow</p>
              <h1 className="text-lg font-extrabold leading-tight text-[#4A1E0A]">MelaChow Go</h1>
            </div>
          </div>
          <Link
            href="/go/orders"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF3E8] px-3.5 py-2 text-xs font-extrabold text-[#4A1E0A] transition hover:bg-[#FFE3CC]"
          >
            <ShoppingBag size={14} className="text-[#FF6B00]" />
            My Go Orders
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-4 pt-5 sm:px-6 sm:pt-8">
        <div className="overflow-hidden rounded-[28px] bg-gradient-to-br from-[#4A1E0A] via-[#5E2810] to-[#7A3514] px-6 py-8 text-white shadow-lg sm:px-10 sm:py-11">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-[#FFA500]">
            <Sparkles size={14} /> MELACHOW GO · NEW
          </div>
          <h2 className="mt-4 max-w-xl text-2xl font-extrabold leading-tight sm:text-4xl">
            More than food. Everyday essentials &amp; parcels, delivered.
          </h2>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-white/80">
            Shop groceries and household essentials from our catalogue or request anything. Need to send a package? Book a verified Samka rider in seconds.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/go/shop"
              className="inline-flex items-center gap-2 rounded-full bg-[#FF6B00] px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-[#FF6B00]/30 transition hover:bg-[#e55f00]"
            >
              Start Shopping <ArrowRight size={16} />
            </Link>
            <Link
              href="/go/send"
              className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-white/20"
            >
              Send a Parcel <ArrowRight size={16} />
            </Link>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {services.map(({ href, title, detail, icon: Icon, iconBg, cta, ctaColor }) => (
            <Link
              key={title}
              href={href}
              className="group flex flex-col justify-between rounded-[24px] border border-[#FFE5D0] bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-[#FF6B00] hover:shadow-md"
            >
              <div>
                <div className={`grid h-13 w-13 place-items-center rounded-2xl ${iconBg} shadow-sm`}>
                  <Icon size={24} />
                </div>
                <h3 className="mt-4 text-xl font-extrabold text-[#4A1E0A]">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#6B4423]/80">{detail}</p>
              </div>
              <span className={`mt-5 inline-flex items-center gap-1.5 text-sm font-extrabold ${ctaColor}`}>
                {cta} <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
              </span>
            </Link>
          ))}
        </div>

        <p className="mx-auto mt-6 max-w-2xl text-center text-xs leading-5 text-[#6B4423]/70">
          Catalogue items are sourced fresh after your order is confirmed. If an item&apos;s price or availability changes, we always ask for your approval before purchase.
        </p>
      </section>
    </main>
  );
}
