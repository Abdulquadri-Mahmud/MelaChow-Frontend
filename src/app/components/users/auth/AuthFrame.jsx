"use client";

import Image from "next/image";
import { ArrowLeft } from "lucide-react";

export default function AuthFrame({ subtitle, children }) {
  return (
    <main className="auth-page relative min-h-[100dvh] overflow-x-hidden bg-[#fffaf4] pb-[env(safe-area-inset-bottom)] text-slate-900">
      <header className="auth-brand relative h-[clamp(210px,32dvh,280px)] overflow-hidden bg-orange-500 px-4 pt-3 text-center text-white">
        <span className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/10" />
        <span className="pointer-events-none absolute -bottom-28 -left-24 h-80 w-80 rounded-full bg-white/10" />
        <button type="button" aria-label="Go back" onClick={() => window.history.back()} className="absolute left-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/20 text-white">
          <ArrowLeft size={19} />
        </button>
        <div className="relative mx-auto mt-7 flex h-[clamp(72px,11dvh,94px)] w-[clamp(72px,11dvh,94px)] items-center justify-center overflow-hidden rounded-[22px] bg-white">
          <Image src="/logo.jpeg" alt="MelaChow logo" width={112} height={112} priority className="h-full w-full object-contain p-2" />
        </div>
        <h1 className="relative mt-3 text-[clamp(25px,4dvh,32px)] font-medium tracking-tight">MELA<span className="font-light">CHOW</span></h1>
        <p className="relative mt-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-white/75">{subtitle}</p>
      </header>
      <section className="relative mx-auto -mt-7 mb-4 w-[calc(100%-24px)] max-w-[480px] rounded-[26px] border border-orange-950/5 bg-white px-4 py-5 sm:px-8">
        {children}
      </section>
    </main>
  );
}

export const authHeadingClass = "mb-1 text-[clamp(22px,3dvh,27px)] font-semibold tracking-tight text-slate-900";
export const authDescriptionClass = "mb-4 text-sm leading-relaxed text-slate-500";
export const authInputClass = "min-w-0 w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-base font-medium text-slate-900 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100 placeholder:text-slate-400";
export const authLabelClass = "mb-1 ml-1 block text-sm font-semibold text-slate-800";
export const authOtpInputClass = "h-12 min-w-0 flex-1 rounded-xl border border-orange-200 bg-white text-center text-xl font-bold text-slate-900 outline-none focus:ring-2 focus:ring-orange-500";
export const authPrimaryButtonClass = "flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-500 py-3.5 text-base font-semibold text-white transition hover:bg-orange-600 disabled:opacity-50";
