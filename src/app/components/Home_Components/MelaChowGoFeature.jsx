import Link from "next/link";
import { ArrowRight, Package, ShoppingBasket } from "lucide-react";

const services = [
  {
    href: "/go/shop",
    title: "Shop",
    description: "Everyday essentials, delivered to your doorstep.",
    action: "Explore Shop",
    image: "/go/shop-card.jpg",
    imageAlt: "Fresh groceries ready for delivery",
    icon: ShoppingBasket,
    tone: "text-[#f45b0b]",
  },
  {
    href: "/go/send",
    title: "Send",
    description: "Send your parcel from one location to another.",
    action: "Send a parcel",
    image: "/go/send-card.jpg",
    imageAlt: "Parcel boxes ready for delivery",
    icon: Package,
    tone: "text-[#74300e]",
  },
];

export default function MelaChowGoFeature() {
  return (
    <section className="overflow-hidden rounded-[24px] border border-[#ffe3ca] bg-[#fff5eb] p-3.5 shadow-[0_5px_20px_rgba(230,109,17,0.06)] sm:p-5">
      <header className="mb-3 flex items-center gap-3 px-1">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#f45b0b] text-white shadow-sm">
          <ShoppingBasket size={22} />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-extrabold tracking-tight text-[#171923] sm:text-2xl">MelaChow Go</h2>
            <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-white">New</span>
          </div>
          <p className="mt-0.5 text-sm text-[#68351e]">More than food. Shop essentials and send parcels with ease.</p>
        </div>
      </header>

      <div className="grid gap-3 sm:grid-cols-2">
        {services.map(({ href, title, description, action, image, imageAlt, icon: Icon, tone }) => (
          <Link
            key={href}
            href={href}
            className="group relative isolate flex min-h-[150px] items-end overflow-hidden rounded-[22px] border border-white bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f45b0b] sm:min-h-[190px]"
          >
            <img src={image} alt={imageAlt} className="absolute inset-y-0 left-0 -z-20 h-full w-[58%] object-cover object-center sm:w-[56%]" />
            <div className="absolute inset-0 -z-10 bg-gradient-to-r from-white/0 via-white/40 to-white sm:from-transparent sm:via-white/65 sm:to-white" />
            <div className="ml-auto flex w-[56%] flex-col justify-center px-3 py-3 sm:w-[57%] sm:px-4">
              <span className={`mb-1 grid h-9 w-9 place-items-center rounded-full bg-[#fff1e3] ${tone}`}><Icon size={18} /></span>
              <h3 className="text-lg font-extrabold text-[#171923] sm:text-xl">{title}</h3>
              <p className="mt-0.5 text-[11px] leading-4 text-[#38322d] sm:text-sm sm:leading-5">{description}</p>
              <span className={`mt-2 inline-flex items-center gap-1.5 text-xs font-extrabold ${tone} sm:text-sm`}>
                {action}<ArrowRight size={15} className="transition group-hover:translate-x-1" />
              </span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
