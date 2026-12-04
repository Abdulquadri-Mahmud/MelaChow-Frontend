import Link from "next/link";
import { ArrowLeft, ArrowRight, Package, ShoppingBasket, Sparkles } from "lucide-react";

const cards = [
  { href: "/go/shop", title: "Shop", detail: "Everyday essentials, delivered to your doorstep.", icon: ShoppingBasket, tone: "text-[#e66d11]", label: "Explore Shop", image: "/go/shop-hero.jpg", alt: "Fresh groceries and household essentials" },
  { href: "/go/send", title: "Send", detail: "Send a parcel from one location to another.", icon: Package, tone: "text-[#74300e]", label: "Send a parcel", image: "/go/send-hero.jpg", alt: "MelaChow delivery rider carrying a parcel" },
];

export default function MelaChowGoPage() {
  return (
    <main className="min-h-screen bg-white pb-24 text-[#171923]">
      <section className="mx-auto max-w-6xl px-4 pt-5 sm:px-8 sm:pt-8">
        <header className="flex items-center justify-between">
          <Link href="/home" className="inline-flex items-center gap-2 text-sm font-semibold text-[#74300e] hover:text-[#e66d11]"><ArrowLeft size={18} /> MelaChow</Link>
          <Link href="/go/orders" className="rounded-full bg-[#fff1e3] px-4 py-2 text-xs font-bold text-[#e66d11]">My Go orders</Link>
        </header>
        <div className="mt-5 overflow-hidden rounded-[28px] border border-[#ffe4ca] bg-[#fff3e4] p-6 sm:p-10">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-[.16em] text-[#e66d11]"><Sparkles size={15} /> MelaChow Go</div>
          <h1 className="mt-3 max-w-2xl text-3xl font-extrabold leading-tight sm:text-5xl">More than food. Get essentials and send parcels with ease.</h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-[#68351e] sm:text-base">Shop for everyday needs or send something across town. Follow each request from checkout to delivery.</p>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {cards.map(({ href, title, detail, icon: Icon, tone, label, image, alt }) => (
            <Link key={title} href={href} className="group relative isolate flex min-h-[190px] items-end overflow-hidden rounded-[24px] border border-[#f0e7dc] bg-[#fff8f0] shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg sm:min-h-[260px]">
              <img src={image} alt={alt} className="absolute inset-y-0 left-0 -z-20 h-full w-[62%] object-cover object-center" />
              <div className="absolute inset-0 -z-10 bg-gradient-to-r from-transparent via-white/70 to-white" />
              <div className="ml-auto w-[52%] p-4 sm:w-[48%] sm:p-6">
                <span className={`grid h-11 w-11 place-items-center rounded-full bg-[#fff1e3] ${tone}`}><Icon size={22} /></span>
                <h2 className="mt-3 text-2xl font-extrabold">{title}</h2>
                <p className="mt-1 text-xs leading-5 text-[#68351e] sm:text-sm">{detail}</p>
                <span className={`mt-3 inline-flex items-center gap-2 text-sm font-extrabold ${tone}`}>{label}<ArrowRight size={16} className="transition group-hover:translate-x-1" /></span>
              </div>
            </Link>
          ))}
        </div>
        <p className="mx-auto mt-5 max-w-3xl text-center text-xs leading-5 text-[#818982]">Shop prices and branch availability are confirmed before sourcing. Send quotes are shown before you pay.</p>
      </section>
    </main>
  );
}
