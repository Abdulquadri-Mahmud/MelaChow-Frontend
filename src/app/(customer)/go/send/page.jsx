"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, LoaderCircle, MapPin, Package, ShieldCheck } from "lucide-react";
import { goApi } from "@/lib/api/go";

const money = (kobo) => `₦${(Number(kobo || 0) / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;
const emptyPlace = { address: "", latitude: "", longitude: "", landmark: "", city: "" };

export default function SendPage() {
  const [policy, setPolicy] = useState(null);
  const [pickup, setPickup] = useState(emptyPlace);
  const [destination, setDestination] = useState(emptyPlace);
  const [senderName, setSenderName] = useState("");
  const [senderPhone, setSenderPhone] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [parcelDescription, setParcelDescription] = useState("");
  const [parcelSize, setParcelSize] = useState("small");
  const [weightGrams, setWeightGrams] = useState("");
  const [dimensions, setDimensions] = useState({ lengthCm: "", widthCm: "", heightCm: "" });
  const [pickupInstructions, setPickupInstructions] = useState("");
  const [deliveryInstructions, setDeliveryInstructions] = useState("");
  const [specialHandling, setSpecialHandling] = useState("");
  const [image, setImage] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [quote, setQuote] = useState(null);
  const [order, setOrder] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { goApi.sendPolicy().then((result) => setPolicy(result.policy)).catch((err) => setError(err?.response?.data?.message || "Parcel rules are temporarily unavailable.")); }, []);

  const payload = useMemo(() => ({
    senderName, senderPhone, recipientName, recipientPhone, pickup, destination, parcelDescription,
    parcelSize, weightGrams: Number(weightGrams), dimensions: Object.fromEntries(Object.entries(dimensions).map(([key, value]) => [key, Number(value)])),
    pickupInstructions, deliveryInstructions, specialHandling, image,
    acceptRestrictions: accepted, restrictionsPolicyVersion: policy?.policyVersion || "",
  }), [senderName, senderPhone, recipientName, recipientPhone, pickup, destination, parcelDescription, parcelSize, weightGrams, dimensions, pickupInstructions, deliveryInstructions, specialHandling, image, accepted, policy]);

  const useCurrentLocation = () => {
    if (!navigator.geolocation) { setError("This device cannot provide a location. Enter the coordinates manually."); return; }
    setBusy(true); setError("");
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setPickup((current) => ({ ...current, latitude: coords.latitude.toFixed(6), longitude: coords.longitude.toFixed(6) }));
      setBusy(false);
    }, () => { setError("We couldn’t read your location. Enter the pickup coordinates manually."); setBusy(false); }, { enableHighAccuracy: true, timeout: 12000 });
  };

  const requestQuote = async (event) => {
    event.preventDefault(); setBusy(true); setError(""); setQuote(null); setOrder(null);
    try { const result = await goApi.quoteSend(payload); setQuote(result.quote); }
    catch (err) { setError(err?.response?.data?.message || "We couldn’t calculate a Send quote."); }
    finally { setBusy(false); }
  };

  const createOrder = async () => {
    setBusy(true); setError("");
    try { const result = await goApi.createSendOrder(payload); setOrder(result.order); }
    catch (err) { setError(err?.response?.data?.message || "We couldn’t create your Send request."); }
    finally { setBusy(false); }
  };

  const pay = async () => {
    if (!order?.id) return;
    setBusy(true); setError("");
    try {
      const result = await goApi.initializeSendPayment(order.id);
      if (result.payment?.authorizationUrl) window.location.assign(result.payment.authorizationUrl);
      else if (result.payment?.paid) window.location.assign(`/go/orders/${order.id}?type=send`);
      else throw new Error("Payment authorization was not returned.");
    } catch (err) { setError(err?.response?.data?.message || err.message || "Payment could not be started."); }
    finally { setBusy(false); }
  };

  const place = (value, setValue, key, next) => setValue((current) => ({ ...current, [key]: next }));
  const input = (label, value, onChange, props = {}) => <label className="block"><span className="text-xs font-semibold text-[#606960]">{label}</span><input value={value} onChange={onChange} className="mt-1.5 h-11 w-full rounded-xl border border-[#e8e7e0] bg-white px-3 text-sm outline-none focus:border-[#e66d11]" {...props} /></label>;

  return (
    <main className="min-h-screen bg-white pb-24 text-[#171923]"><div className="mx-auto max-w-5xl px-4 pt-4 sm:px-8 sm:pt-6">
      <header className="flex items-center justify-between border-b border-[#f2eee9] pb-3">
        <Link href="/go" className="flex items-center gap-3 text-left"><span className="grid h-11 w-11 place-items-center rounded-full bg-[#fff1e3] text-[#f45b0b]"><ArrowLeft size={20} /></span><span><span className="block text-sm font-bold text-[#74300e]">MelaChow Go</span><span className="block text-2xl font-extrabold leading-7">Send</span></span></Link>
        <Link href="/go/orders" aria-label="View Go orders" className="grid h-11 w-11 place-items-center rounded-full bg-[#fff1e3] text-[#f45b0b]"><Package size={21} /></Link>
      </header>
      <section className="relative isolate mt-4 min-h-[210px] overflow-hidden rounded-[28px] bg-[#fff0df] sm:min-h-[290px]">
        <img src="/go/send-hero.jpg" alt="MelaChow rider carrying a parcel" className="absolute inset-y-0 right-0 -z-20 h-full w-[62%] object-cover object-center sm:w-[58%]" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#fff0df] via-[#fff0df]/95 to-transparent" />
        <div className="flex min-h-[210px] max-w-[58%] flex-col justify-center px-5 py-6 sm:min-h-[290px] sm:max-w-[55%] sm:px-9">
          <p className="text-[11px] font-black uppercase tracking-[.16em] text-[#74300e]">MelaChow Go · Send</p>
          <h1 className="mt-2 text-3xl font-black leading-[1.05] text-[#74300e] sm:text-5xl">Send anything <span className="text-[#f45b0b]">anywhere.</span></h1>
          <p className="mt-3 text-xs leading-5 text-[#68351e] sm:text-sm">Fast, safe and reliable delivery across your city.</p>
          <ul className="mt-3 space-y-1 text-[11px] font-semibold text-[#38322d] sm:text-sm"><li>✓ Track your delivery</li><li>✓ Safe handling</li><li>✓ Quote before you pay</li></ul>
        </div>
      </section>
      {error && <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}
      {policy && !policy.pricingEnabled && <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">Send pricing is being configured. You can review parcel restrictions, but quotes are temporarily unavailable.</div>}
      <form onSubmit={requestQuote} className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_310px]">
        <div className="space-y-5">
          <section className="rounded-[26px] border border-[#ffe5d0] bg-[#fff8f2] p-5 sm:p-6"><h2 className="flex items-center gap-2 text-lg font-extrabold"><MapPin size={20} className="text-[#f45b0b]" /> Pickup and delivery information</h2><p className="mt-1 text-sm text-[#68351e]">Set the collection address and delivery destination.</p>
            <div className="mt-5 grid gap-5 md:grid-cols-2">{[["Pickup", pickup, setPickup], ["Destination", destination, setDestination]].map(([title, value, setValue]) => <div key={title} className="space-y-3"><h3 className="text-sm font-bold">{title}</h3>{input("Address", value.address, (e) => place(value, setValue, "address", e.target.value), { required: true, maxLength: 500, placeholder: "Street, area, city" })}<div className="grid grid-cols-2 gap-3">{input("Latitude", value.latitude, (e) => place(value, setValue, "latitude", e.target.value), { required: true, type: "number", step: "any", min: -90, max: 90 })}{input("Longitude", value.longitude, (e) => place(value, setValue, "longitude", e.target.value), { required: true, type: "number", step: "any", min: -180, max: 180 })}</div>{input("Landmark (optional)", value.landmark, (e) => place(value, setValue, "landmark", e.target.value), { maxLength: 200 })}{input("City (optional)", value.city, (e) => place(value, setValue, "city", e.target.value), { maxLength: 120 })}{title === "Pickup" && <button type="button" onClick={useCurrentLocation} className="text-xs font-bold text-[#e66d11]">Use my current coordinates</button>}</div>)}</div>
          </section>
          <section className="rounded-[26px] border border-[#ffe5d0] bg-[#fff8f2] p-5 sm:p-6"><h2 className="flex items-center gap-2 text-lg font-extrabold"><Package size={20} className="text-[#a44a16]" /> Parcel details</h2><p className="mt-1 text-sm text-[#68351e]">Tell us about your parcel.</p><div className="mt-4 grid gap-4 sm:grid-cols-2">{input("What are you sending?", parcelDescription, (e) => setParcelDescription(e.target.value), { required: true, maxLength: 1000, placeholder: "Describe the item clearly" })}<label className="block"><span className="text-xs font-semibold text-[#606960]">Parcel size</span><select value={parcelSize} onChange={(e) => setParcelSize(e.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-[#e8e7e0] bg-white px-3 text-sm"><option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option></select></label>{input("Estimated weight (grams)", weightGrams, (e) => setWeightGrams(e.target.value), { required: true, type: "number", min: 1, max: policy?.maximumWeightGrams || 30000 })}{input("Parcel photo URL (optional)", image, (e) => setImage(e.target.value), { maxLength: 2000, placeholder: "Optional photo link" })}{input("Length (cm)", dimensions.lengthCm, (e) => setDimensions({ ...dimensions, lengthCm: e.target.value }), { required: true, type: "number", min: 1, max: 200 })}{input("Width (cm)", dimensions.widthCm, (e) => setDimensions({ ...dimensions, widthCm: e.target.value }), { required: true, type: "number", min: 1, max: 200 })}{input("Height (cm)", dimensions.heightCm, (e) => setDimensions({ ...dimensions, heightCm: e.target.value }), { required: true, type: "number", min: 1, max: 200 })}{input("Handling instructions", specialHandling, (e) => setSpecialHandling(e.target.value), { maxLength: 1000, placeholder: "Fragile, keep upright…" })}</div></section>
        </div>
        <aside className="h-fit rounded-[26px] border border-[#ffe5d0] bg-[#fff8f2] p-5 lg:sticky lg:top-5">
          <div className="grid h-11 w-11 place-items-center rounded-full bg-[#fff0dc] text-[#e66d11]"><ShieldCheck size={22} /></div><h2 className="mt-4 font-extrabold">Parcel rules</h2><p className="mt-2 text-xs leading-5 text-[#68716a]">Some goods cannot be carried. We may decline restricted items after review.</p>
          <div className="mt-3 space-y-2 rounded-xl bg-[#f8f7f3] p-3 text-xs text-[#68716a]"><p className="font-semibold">Prohibited items</p>{policy?.prohibitedItems?.length ? <ul className="list-disc space-y-1 pl-4">{policy.prohibitedItems.map((item) => <li key={item}>{item}</li>)}</ul> : <p>Prohibited item rules are being configured. Contact support if you are unsure what is allowed.</p>}{policy?.restrictedItems?.length > 0 && <><p className="pt-2 font-semibold">Restricted items require review</p><p>{policy.restrictedItems.join(", ")}</p></>}</div>
          <label className="mt-4 flex items-start gap-2 text-xs leading-5"><input checked={accepted} onChange={(e) => setAccepted(e.target.checked)} type="checkbox" required className="mt-0.5 accent-[#257644]" /><span>I confirm this parcel follows the restrictions shown above.</span></label>
          <button type="submit" disabled={busy || !policy?.pricingEnabled} className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#257644] text-sm font-bold text-white disabled:opacity-50">{busy && !quote ? <LoaderCircle className="animate-spin" size={17} /> : <>Get delivery quote <ArrowRight size={16} /></>}</button>
          {quote && <div className="mt-4 overflow-hidden rounded-2xl border border-[#f45b0b] bg-white"><div className="relative h-28"><img src="/go/send-quote-hero.jpg" alt="MelaChow delivery rider" className="absolute inset-0 h-full w-full object-cover object-right"/><div className="absolute inset-0 bg-gradient-to-r from-white via-white/90 to-transparent"/><div className="absolute inset-y-0 left-4 flex flex-col justify-center"><span className="text-xs font-bold text-[#74300e]">Your delivery</span><strong className="text-xl font-black text-[#f45b0b]">Quote</strong></div></div><div className="p-4"><div className="flex items-end justify-between gap-3"><div><p className="text-xs font-semibold text-[#74300e]">Estimated total</p><strong className="text-3xl font-black text-[#74300e]">{money(quote.totalKobo)}</strong></div><p className="text-right text-[10px] text-[#777]">Distance estimate<br/>{(quote.distanceMeters / 1000).toFixed(1)} km</p></div><div className="mt-3 space-y-1 border-t border-[#f0e5da] pt-3 text-sm"><div className="flex justify-between"><span>Delivery</span><b>{money(quote.deliveryFeeKobo)}</b></div><div className="flex justify-between"><span>Service</span><b>{money(quote.serviceFeeKobo)}</b></div></div><button type="button" onClick={createOrder} disabled={busy} className="mt-4 h-12 w-full rounded-full bg-[#f45b0b] text-sm font-bold text-white">{busy ? "Saving request…" : "Continue to payment →"}</button></div></div>}
          {order && <div className="mt-4 rounded-xl border border-[#d7e8da] p-3 text-xs text-[#356347]">Request {order.orderReference} is ready for payment.<button type="button" onClick={pay} className="mt-3 h-10 w-full rounded-lg bg-[#18281f] font-bold text-white">{busy ? "Opening payment…" : `Pay ${money(order.quotedTotal)}`}</button></div>}
          <p className="mt-3 text-[11px] leading-4 text-[#858d86]">Your quote uses geographic distance, parcel size and the current Send pricing policy.</p>
        </aside>
      </form>
    </div></main>
  );
}
