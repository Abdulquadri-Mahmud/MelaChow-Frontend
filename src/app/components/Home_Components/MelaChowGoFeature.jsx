import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Send, ShoppingBag, ShoppingCart } from "lucide-react";

const services = [
  {
    href: "/go/shop",
    title: "Shop",
    description: "Everyday essentials, delivered fast.",
    action: "Explore Shop",
    image: "/go/shop-card.jpg",
    imageAlt: "Fresh groceries ready for delivery",
    icon: ShoppingCart,
    iconBg: "bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100",
    ctaTone: "text-[#FF6B00] dark:text-orange-400",
  },
  {
    href: "/go/send",
    title: "Send",
    description: "Send parcels across town with ease.",
    action: "Send a parcel",
    image: "/go/send-card.jpg",
    imageAlt: "Parcel boxes ready for delivery",
    icon: Send,
    iconBg: "bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100",
    ctaTone: "text-zinc-800 dark:text-zinc-200",
  },
];

export default function MelaChowGoFeature() {
  return (
    <section className="overflow-hidden rounded-[16px] border border-zinc-200/80 bg-orange-50 p-2 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
      <header className="mb-2 flex items-center justify-between gap-2 px-0.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100">
            <ShoppingBag size={14} />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-extrabold leading-none tracking-tight text-zinc-900 dark:text-zinc-100">
                MelaChow Go
              </h2>
              <span className="rounded-full bg-zinc-100 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wide text-emerald-700 dark:bg-zinc-800 dark:text-emerald-400">
                New
              </span>
            </div>
            <p className="mt-0.5 truncate text-[10px] leading-tight text-zinc-500 dark:text-zinc-400">
              Get essentials &amp; send parcels with ease.
            </p>
          </div>
        </div>
        <Link
          href="/go/orders"
          className="shrink-0 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[10px] font-extrabold text-zinc-800 transition hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
        >
          Orders
        </Link>
      </header>

      <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
        {services.map(({ href, title, description, action, image, imageAlt, icon: Icon, iconBg, ctaTone }) => (
          <Link
            key={href}
            href={href}
            className="group flex min-h-[88px] items-stretch overflow-hidden rounded-[13px] border border-zinc-200/80 bg-white shadow-xs transition hover:border-zinc-300 hover:shadow dark:border-zinc-800 dark:bg-zinc-800/95 sm:min-h-[100px]"
          >
            <div className="relative w-[38%] shrink-0 overflow-hidden bg-zinc-100 dark:bg-zinc-900">
              <Image
                src={image}
                alt={imageAlt}
                fill
                sizes="(max-width: 640px) 22vw, 14vw"
                className="object-cover object-center transition-transform duration-300 group-hover:scale-105"
              />
              <div className="pointer-events-none absolute inset-y-0 right-0 w-4 bg-gradient-to-r from-transparent to-white dark:to-zinc-800/95" />
            </div>

            <div className="flex min-w-0 flex-1 flex-col justify-center px-2 py-1.5">
              <span className={`mb-1 grid h-6 w-6 place-items-center rounded-full shadow-sm ${iconBg}`}>
                <Icon size={12} />
              </span>
              <h3 className="text-xs font-extrabold leading-tight text-[#4A1E0A] dark:text-zinc-100 sm:text-sm">
                {title}
              </h3>
              <p className="mt-0.5 line-clamp-2 text-[9.5px] leading-[1.2] text-[#68351E]/85 dark:text-zinc-300">
                {description}
              </p>
              <span className={`mt-1 inline-flex items-center gap-0.5 whitespace-nowrap text-[9.5px] font-extrabold leading-none ${ctaTone} sm:text-[10.5px]`}>
                {action}
                <ArrowRight size={10} className="shrink-0 transition group-hover:translate-x-0.5" />
              </span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
