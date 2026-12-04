"use client";

import Link from "next/link";
import { ArrowRight, Package, ShoppingBasket, Sparkles } from "lucide-react";

const cards = [
  { href: "/go/shop", title: "Shop", detail: "Get everyday essentials sourced from trusted shops and delivered to your door.", icon: ShoppingBasket, tone: "bg-[#fff3e8] text-[#e66d11]", label: "Browse essentials" },
  { href: "/go/send", title: "Send", detail: "Request a rider to carry a parcel from one address to another.", icon: Package, tone: "bg-[#eaf5ee] text-[#257644]", label: "Create a delivery" },
];

export default function MelaChowGoPage() {
  return (
    <main className="min-h-screen bg-[#faf9f6] pb-24 text-[#20241f]">
      <section className="mx-auto max-w-6xl px-4 pt-8 sm:px-8 sm:pt-12">
        <Link href="/home" className="text-sm font-semibold text-[#68716a] hover:text-[#e66d11]">← Back to MelaChow</Link>
        <div className="mt-8 overflow-hidden rounded-[2rem] bg-[#18281f] px-6 py-9 text-white sm:px-10 sm:py-12">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#b9d3bf]"><Sparkles size={16} /> MELACHOW GO</div>
          <h1 className="mt-4 max-w-2xl text-3xl font-extrabold leading-tight sm:text-5xl">Good things, moving your way.</h1>
          <p className="mt-4 max-w-xl text-sm leading-6 text-white/75 sm:text-base">Shop for everyday essentials or send a parcel across town. Track each request from start to finish.</p>
          <Link href="/go/orders" className="mt-7 inline-flex items-center gap-2 rounded-full border border-white/25 px-5 py-3 text-sm font-semibold hover:bg-white/10">View Go orders <ArrowRight size={16} /></Link>
        </div>
        <div className="mt-7 grid gap-5 md:grid-cols-2">
          {cards.map(({ href, title, detail, icon: Icon, tone, label }) => (
            <Link key={title} href={href} className="group rounded-[1.75rem] border border-[#e9e8e2] bg-white p-6 shadow-[0_8px_30px_rgba(28,38,28,0.04)] transition hover:-translate-y-0.5 hover:shadow-lg sm:p-8">
              <div className={`grid h-14 w-14 place-items-center rounded-2xl ${tone}`}><Icon size={25} /></div>
              <h2 className="mt-5 text-2xl font-bold">{title}</h2>
              <p className="mt-2 max-w-md text-sm leading-6 text-[#68716a]">{detail}</p>
              <span className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-[#e66d11]">{label}<ArrowRight size={16} className="transition group-hover:translate-x-1" /></span>
            </Link>
          ))}
        </div>
        <p className="mx-auto mt-7 max-w-3xl text-center text-xs leading-5 text-[#818982]">Shopping items are sourced after you place an order. Branch availability and final prices may need your approval before purchase.</p>
      </section>
    </main>
  );
}
