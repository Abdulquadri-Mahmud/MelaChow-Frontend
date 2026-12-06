"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Box,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Info,
  Loader2,
  LocateFixed,
  MapPin,
  Scale,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Wallet,
  X,
} from "lucide-react";
import { goApi } from "@/lib/api/go";
import { searchOpenStreetMapAddress } from "@/app/lib/deliveryGeolocation";

const naira = (kobo) => `₦${Math.round(Number(kobo || 0) / 100).toLocaleString()}`;
const SIZE_PRESETS = {
  small: { label: "Small", lengthCm: 25, widthCm: 20, heightCm: 15 },
  medium: { label: "Medium", lengthCm: 45, widthCm: 35, heightCm: 25 },
  large: { label: "Large", lengthCm: 70, widthCm: 50, heightCm: 40 },
};

export default function GoSendPage() {
  const router = useRouter();
  const [step, setStep] = useState("form"); // "form" | "quote"
  const [policy, setPolicy] = useState(null);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [walletKobo, setWalletKobo] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState("paystack");
  const [pickupMatches, setPickupMatches] = useState([]);
  const [destMatches, setDestMatches] = useState([]);
  const [searchingSide, setSearchingSide] = useState("");
  const [form, setForm] = useState({
    pickupAddress: "",
    pickupLat: "",
    pickupLng: "",
    senderName: "",
    senderPhone: "",
    pickupInstructions: "",
    destinationAddress: "",
    destinationLat: "",
    destinationLng: "",
    recipientName: "",
    recipientPhone: "",
    deliveryInstructions: "",
    parcelDescription: "",
    image: "",
    weightKg: "1",
    parcelSize: "small",
    lengthCm: 25,
    widthCm: 20,
    heightCm: 15,
    specialHandling: "",
    acceptRestrictions: false,
  });
  const [quote, setQuote] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    goApi.sendPolicy().then((res) => setPolicy(res.policy)).catch(() => null);
    goApi.myWallet().then((res) => {
      const bal = res?.balance ?? res?.data?.balance ?? res?.wallet?.balance;
      if (bal != null && Number.isFinite(Number(bal))) setWalletKobo(Number(bal));
    }).catch(() => null);
  }, []);

  const searchAddress = async (side) => {
    const query = side === "pickup" ? form.pickupAddress : form.destinationAddress;
    if (!query?.trim()) return;
    setSearchingSide(side);
    setError("");
    try {
      const results = await searchOpenStreetMapAddress(query.trim());
      if (side === "pickup") setPickupMatches(results);
      else setDestMatches(results);
      if (!results.length) setError(`Could not find "${query}". Add a street/area or use GPS.`);
    } catch {
      setError("Address search is temporarily unavailable. Use the GPS button or try a clearer street name.");
    } finally {
      setSearchingSide("");
    }
  };

  const useGps = (side) => {
    if (!navigator.geolocation) {
      setError("GPS is not supported on this device.");
      return;
    }
    setError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        if (side === "pickup") {
          setForm((f) => ({
            ...f,
            pickupLat: String(lat),
            pickupLng: String(lng),
            pickupAddress: f.pickupAddress || `Current Location (${lat}, ${lng})`,
          }));
        } else {
          setForm((f) => ({
            ...f,
            destinationLat: String(lat),
            destinationLng: String(lng),
            destinationAddress: f.destinationAddress || `Pinned Location (${lat}, ${lng})`,
          }));
        }
      },
      () => setError("Could not read your GPS coordinates. Please allow location access or search the address.")
    );
  };

  const handlePhoto = (file) => {
    if (!file) return;
    if (file.size > 1_500_000) {
      setError("Parcel photo must be under 1.5MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setForm((f) => ({ ...f, image: String(reader.result || "") }));
    reader.readAsDataURL(file);
  };

  const selectSize = (sizeKey) => {
    const preset = SIZE_PRESETS[sizeKey] || SIZE_PRESETS.small;
    setForm((f) => ({ ...f, parcelSize: sizeKey, lengthCm: preset.lengthCm, widthCm: preset.widthCm, heightCm: preset.heightCm }));
  };

  const buildPayload = () => ({
    pickup: { address: form.pickupAddress.trim(), latitude: Number(form.pickupLat), longitude: Number(form.pickupLng) },
    destination: { address: form.destinationAddress.trim(), latitude: Number(form.destinationLat), longitude: Number(form.destinationLng) },
    senderName: form.senderName.trim(),
    senderPhone: form.senderPhone.trim(),
    pickupInstructions: form.pickupInstructions.trim(),
    recipientName: form.recipientName.trim(),
    recipientPhone: form.recipientPhone.trim(),
    deliveryInstructions: form.deliveryInstructions.trim(),
    parcelDescription: form.parcelDescription.trim(),
    image: form.image || null,
    weightGrams: Math.max(1, Math.round(Number(form.weightKg || 1) * 1000)),
    parcelSize: form.parcelSize,
    dimensions: { lengthCm: Number(form.lengthCm), widthCm: Number(form.widthCm), heightCm: Number(form.heightCm) },
    specialHandling: form.specialHandling.trim(),
    restrictionsPolicyVersion: policy?.policyVersion || "1",
    acceptRestrictions: form.acceptRestrictions,
  });

  const requestQuote = async (e) => {
    e.preventDefault();
    setError("");
    if (!form.pickupLat || !form.pickupLng) {
      setError("Please select a pickup address suggestion or tap the GPS icon to pin pickup coordinates.");
      return;
    }
    if (!form.destinationLat || !form.destinationLng) {
      setError("Please select a delivery address suggestion or tap the GPS icon to pin delivery coordinates.");
      return;
    }
    if (!form.acceptRestrictions) {
      setError("Please confirm your parcel complies with MelaChow Go's parcel policy.");
      return;
    }
    setBusy(true);
    try {
      const res = await goApi.quoteSend(buildPayload());
      setQuote(res.quote);
      setStep("quote");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err.response?.data?.message || "Could not calculate a delivery quote.");
    } finally {
      setBusy(false);
    }
  };

  const proceedToPayment = async () => {
    setBusy(true);
    setError("");
    try {
      const created = await goApi.createSendOrder(buildPayload());
      const orderId = created.order?.id;
      if (!orderId) throw new Error("Send order could not be created.");
      const pay = await goApi.initializeSendPayment(orderId, { paymentMethod });
      if (pay.payment?.authorizationUrl) {
        window.location.href = pay.payment.authorizationUrl;
        return;
      }
      if (pay.payment?.paid) {
        router.push(`/go/orders/${orderId}?type=send`);
      }
    } catch (err) {
      if ([401, 403].includes(Number(err?.response?.status))) {
        router.push("/auth/login?redirect=/go/send");
        return;
      }
      setError(err.response?.data?.message || err.message || "Could not start payment.");
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#FFFDFB] pb-28 text-[#4A1E0A]">
      {/* Sticky Header matching Mockups 1 & 2 */}
      <header className="sticky top-0 z-30 border-b border-[#FFE5D0] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => (step === "quote" ? setStep("form") : router.push("/home"))}
              className="grid h-10 w-10 place-items-center rounded-full bg-[#FFF3E8] text-[#4A1E0A] transition hover:bg-[#FFE3CC]"
              aria-label="Back"
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <p className="text-[11px] font-bold text-[#FF6B00]">MelaChow Go</p>
              <h1 className="text-lg font-extrabold leading-tight text-[#4A1E0A]">Send</h1>
            </div>
          </div>
          <Link
            href="/go/orders"
            className="grid h-10 w-10 place-items-center rounded-full bg-[#FFF3E8] text-[#FF6B00]"
            aria-label="My Go Orders"
          >
            <ShoppingBag size={19} />
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-2xl px-4 pt-4">
        {error && (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
            <span>{error}</span>
            <button type="button" onClick={() => setError("")}><X size={14} /></button>
          </div>
        )}

        {step === "form" ? (
          <form onSubmit={requestQuote} className="space-y-4">
            {/* Hero Banner matching Mockup 1 */}
            <section className="rounded-[24px] border border-[#FFE3CC] bg-gradient-to-r from-[#FFF3E8] via-[#FFF8F2] to-[#FFE8D1] p-5 shadow-sm">
              <h2 className="text-2xl font-extrabold leading-tight text-[#4A1E0A] sm:text-3xl">
                Send Anything <span className="text-[#FF6B00]">Anywhere!</span>
              </h2>
              <p className="mt-1.5 text-xs font-medium text-[#6B4423] sm:text-sm">
                From one location to another, with ease.
              </p>
              <div className="mt-2.5 h-1 w-24 rounded-full bg-[#FF6B00]" />
            </section>

            {/* Pickup Information Card matching Mockup 1 */}
            <section className="rounded-[22px] border border-[#FFE5D0] bg-[#FFF8F2] p-4 shadow-sm">
              <div className="flex items-start gap-2.5">
                <MapPin size={22} className="mt-0.5 shrink-0 text-[#FF6B00]" />
                <div>
                  <h3 className="text-sm font-extrabold text-[#4A1E0A]">Pickup Information</h3>
                  <p className="text-xs text-[#6B4423]/75">Where should we collect your parcel?</p>
                </div>
              </div>
              <div className="mt-3 flex gap-2">
                <input
                  required
                  value={form.pickupAddress}
                  onChange={(e) => setForm((f) => ({ ...f, pickupAddress: e.target.value }))}
                  onBlur={() => { if (form.pickupAddress.trim().length > 4 && !form.pickupLat) searchAddress("pickup"); }}
                  placeholder="Enter pickup address"
                  className="h-11 flex-1 rounded-2xl border border-[#FFE3CC] bg-white px-3.5 text-sm outline-none focus:border-[#FF6B00]"
                />
                <button
                  type="button"
                  onClick={() => searchAddress("pickup")}
                  className="rounded-2xl border border-[#FFD6B5] bg-white px-3 text-xs font-extrabold text-[#4A1E0A]"
                >
                  {searchingSide === "pickup" ? <Loader2 size={15} className="animate-spin" /> : "Find"}
                </button>
                <button
                  type="button"
                  onClick={() => useGps("pickup")}
                  title="Use current GPS"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[#FFD6B5] bg-white text-[#4A1E0A]"
                >
                  <LocateFixed size={18} />
                </button>
              </div>
              {pickupMatches.length > 0 && (
                <div className="mt-2 overflow-hidden rounded-2xl border border-[#FFE3CC] bg-white shadow">
                  {pickupMatches.map((m, idx) => (
                    <button
                      type="button"
                      key={idx}
                      onClick={() => {
                        setForm((f) => ({ ...f, pickupAddress: m.addressLine, pickupLat: String(m.coordinates.lat), pickupLng: String(m.coordinates.lng) }));
                        setPickupMatches([]);
                      }}
                      className="block w-full border-b border-[#FFF3E8] px-3.5 py-2.5 text-left text-xs font-semibold text-[#4A1E0A] hover:bg-[#FFF8F2]"
                    >
                      {m.addressLine}
                    </button>
                  ))}
                </div>
              )}
              {form.pickupLat && (
                <p className="mt-1.5 text-[11px] font-bold text-emerald-700">✓ Pickup location pinned</p>
              )}
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  required
                  value={form.senderName}
                  onChange={(e) => setForm((f) => ({ ...f, senderName: e.target.value }))}
                  placeholder="Sender's name *"
                  className="h-10 rounded-xl border border-[#FFE3CC] bg-white px-3 text-xs outline-none focus:border-[#FF6B00]"
                />
                <input
                  required
                  value={form.senderPhone}
                  onChange={(e) => setForm((f) => ({ ...f, senderPhone: e.target.value }))}
                  placeholder="Sender's phone *"
                  className="h-10 rounded-xl border border-[#FFE3CC] bg-white px-3 text-xs outline-none focus:border-[#FF6B00]"
                />
              </div>
              <input
                value={form.pickupInstructions}
                onChange={(e) => setForm((f) => ({ ...f, pickupInstructions: e.target.value }))}
                placeholder="Pickup instructions (optional)"
                className="mt-2 h-10 w-full rounded-xl border border-[#FFE3CC] bg-white px-3 text-xs outline-none focus:border-[#FF6B00]"
              />
            </section>

            {/* Delivery Information Card matching Mockup 1 */}
            <section className="rounded-[22px] border border-[#FFE5D0] bg-[#FFF8F2] p-4 shadow-sm">
              <div className="flex items-start gap-2.5">
                <MapPin size={22} className="mt-0.5 shrink-0 text-red-600" />
                <div>
                  <h3 className="text-sm font-extrabold text-[#4A1E0A]">Delivery Information</h3>
                  <p className="text-xs text-[#6B4423]/75">Where should we deliver it?</p>
                </div>
              </div>
              <div className="mt-3 flex gap-2">
                <input
                  required
                  value={form.destinationAddress}
                  onChange={(e) => setForm((f) => ({ ...f, destinationAddress: e.target.value }))}
                  onBlur={() => { if (form.destinationAddress.trim().length > 4 && !form.destinationLat) searchAddress("destination"); }}
                  placeholder="Enter delivery address"
                  className="h-11 flex-1 rounded-2xl border border-[#FFE3CC] bg-white px-3.5 text-sm outline-none focus:border-[#FF6B00]"
                />
                <button
                  type="button"
                  onClick={() => searchAddress("destination")}
                  className="rounded-2xl border border-[#FFD6B5] bg-white px-3 text-xs font-extrabold text-[#4A1E0A]"
                >
                  {searchingSide === "destination" ? <Loader2 size={15} className="animate-spin" /> : "Find"}
                </button>
                <button
                  type="button"
                  onClick={() => useGps("destination")}
                  title="Use current GPS"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[#FFD6B5] bg-white text-[#4A1E0A]"
                >
                  <LocateFixed size={18} />
                </button>
              </div>
              {destMatches.length > 0 && (
                <div className="mt-2 overflow-hidden rounded-2xl border border-[#FFE3CC] bg-white shadow">
                  {destMatches.map((m, idx) => (
                    <button
                      type="button"
                      key={idx}
                      onClick={() => {
                        setForm((f) => ({ ...f, destinationAddress: m.addressLine, destinationLat: String(m.coordinates.lat), destinationLng: String(m.coordinates.lng) }));
                        setDestMatches([]);
                      }}
                      className="block w-full border-b border-[#FFF3E8] px-3.5 py-2.5 text-left text-xs font-semibold text-[#4A1E0A] hover:bg-[#FFF8F2]"
                    >
                      {m.addressLine}
                    </button>
                  ))}
                </div>
              )}
              {form.destinationLat && (
                <p className="mt-1.5 text-[11px] font-bold text-emerald-700">✓ Delivery destination pinned</p>
              )}
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  required
                  value={form.recipientName}
                  onChange={(e) => setForm((f) => ({ ...f, recipientName: e.target.value }))}
                  placeholder="Recipient's name *"
                  className="h-10 rounded-xl border border-[#FFE3CC] bg-white px-3 text-xs outline-none focus:border-[#FF6B00]"
                />
                <input
                  required
                  value={form.recipientPhone}
                  onChange={(e) => setForm((f) => ({ ...f, recipientPhone: e.target.value }))}
                  placeholder="Recipient's phone *"
                  className="h-10 rounded-xl border border-[#FFE3CC] bg-white px-3 text-xs outline-none focus:border-[#FF6B00]"
                />
              </div>
              <input
                value={form.deliveryInstructions}
                onChange={(e) => setForm((f) => ({ ...f, deliveryInstructions: e.target.value }))}
                placeholder="Delivery instructions (optional)"
                className="mt-2 h-10 w-full rounded-xl border border-[#FFE3CC] bg-white px-3 text-xs outline-none focus:border-[#FF6B00]"
              />
            </section>

            {/* Parcel Details Card matching Mockup 1 */}
            <section className="rounded-[22px] border border-[#FFE5D0] bg-[#FFF8F2] p-4 shadow-sm">
              <div className="flex items-start gap-2.5">
                <Box size={22} className="mt-0.5 shrink-0 text-[#4A1E0A]" />
                <div>
                  <h3 className="text-sm font-extrabold text-[#4A1E0A]">Parcel Details</h3>
                  <p className="text-xs text-[#6B4423]/75">Tell us about your parcel</p>
                </div>
              </div>
              <div className="mt-3 flex gap-2.5">
                <textarea
                  required
                  rows={2}
                  value={form.parcelDescription}
                  onChange={(e) => setForm((f) => ({ ...f, parcelDescription: e.target.value }))}
                  placeholder="e.g. Documents, electronics, clothes..."
                  className="flex-1 rounded-2xl border border-[#FFE3CC] bg-white p-3 text-xs outline-none focus:border-[#FF6B00]"
                />
                <label className="flex h-20 w-24 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-2xl border-2 border-dashed border-[#FFD6B5] bg-white text-[11px] font-bold text-[#4A1E0A]">
                  {form.image ? (
                    <img src={form.image} alt="Parcel" className="h-full w-full object-cover" />
                  ) : (
                    <>
                      <Camera size={18} className="text-[#4A1E0A]" />
                      <span>Add Photo</span>
                    </>
                  )}
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handlePhoto(e.target.files?.[0])} />
                </label>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2">
                <div className="rounded-2xl border border-[#FFE3CC] bg-white p-2.5 text-center">
                  <Scale size={16} className="mx-auto text-[#4A1E0A]" />
                  <p className="mt-1 text-[10px] font-bold text-[#6B4423]">Est. Weight (kg)</p>
                  <input
                    required
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={form.weightKg}
                    onChange={(e) => setForm((f) => ({ ...f, weightKg: e.target.value }))}
                    className="mt-1 w-full rounded-lg bg-[#FFF8F2] py-1 text-center text-xs font-extrabold outline-none"
                  />
                </div>
                <div className="rounded-2xl border border-[#FFE3CC] bg-white p-2.5 text-center">
                  <Box size={16} className="mx-auto text-[#4A1E0A]" />
                  <p className="mt-1 text-[10px] font-bold text-[#6B4423]">Parcel Size</p>
                  <select
                    value={form.parcelSize}
                    onChange={(e) => selectSize(e.target.value)}
                    className="mt-1 w-full rounded-lg bg-[#FFF8F2] py-1 text-center text-xs font-extrabold outline-none"
                  >
                    <option value="small">Small</option>
                    <option value="medium">Medium</option>
                    <option value="large">Large</option>
                  </select>
                </div>
                <div className="rounded-2xl border border-[#FFE3CC] bg-white p-2.5 text-center">
                  <Info size={16} className="mx-auto text-[#4A1E0A]" />
                  <p className="mt-1 text-[10px] font-bold text-[#6B4423]">Handling</p>
                  <input
                    value={form.specialHandling}
                    onChange={(e) => setForm((f) => ({ ...f, specialHandling: e.target.value }))}
                    placeholder="Fragile..."
                    className="mt-1 w-full rounded-lg bg-[#FFF8F2] px-1 py-1 text-center text-xs outline-none"
                  />
                </div>
              </div>
            </section>

            {/* Parcel Policy Banner matching Mockup 1 */}
            <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[#FFE3CC] bg-[#FFF5E6] p-3.5 text-xs">
              <input
                type="checkbox"
                checked={form.acceptRestrictions}
                onChange={(e) => setForm((f) => ({ ...f, acceptRestrictions: e.target.checked }))}
                className="mt-0.5 h-4 w-4 accent-[#FF6B00]"
              />
              <span className="text-[#4A1E0A]">
                Only permitted items are allowed. I confirm this parcel complies with our{" "}
                <button
                  type="button"
                  onClick={(e) => { e.preventDefault(); setPolicyOpen(true); }}
                  className="font-extrabold text-[#FF6B00] underline"
                >
                  parcel policy
                </button>.
              </span>
            </label>

            {/* Primary Orange CTA matching Mockup 1 */}
            <button
              type="submit"
              disabled={busy}
              className="flex h-13 w-full items-center justify-center gap-2 rounded-full bg-[#FF6B00] text-sm font-extrabold text-white shadow-lg shadow-[#FF6B00]/25 transition hover:bg-[#e55f00] disabled:opacity-50"
            >
              {busy ? <Loader2 size={18} className="animate-spin" /> : null}
              Get Delivery Quote <ArrowRight size={17} />
            </button>
          </form>
        ) : (
          /* STEP 2: YOUR DELIVERY QUOTE matching Mockup 2 */
          <div className="space-y-4">
            <section className="rounded-[24px] border border-[#FFE3CC] bg-gradient-to-r from-[#FFF3E8] via-[#FFF8F2] to-[#FFE8D1] p-5 shadow-sm">
              <h2 className="text-2xl font-extrabold leading-tight text-[#4A1E0A] sm:text-3xl">
                Your Delivery <span className="text-[#FF6B00]">Quote</span>
              </h2>
              <p className="mt-1.5 text-xs font-medium text-[#6B4423]">
                Fast, affordable and reliable delivery.
              </p>
              <div className="mt-2.5 h-1 w-24 rounded-full bg-[#FF6B00]" />
            </section>

            {/* Pickup & Destination Card matching Mockup 2 */}
            <section className="divide-y divide-[#FFE5D0] rounded-[22px] border border-[#FFE5D0] bg-white p-4 shadow-sm">
              <div className="flex items-start gap-3 pb-3">
                <MapPin size={20} className="mt-0.5 shrink-0 text-[#FF6B00]" />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#4A1E0A]">Pickup Location</p>
                  <p className="mt-0.5 text-xs font-semibold text-[#4A1E0A]">{form.pickupAddress}</p>
                  <p className="mt-0.5 text-[11px] text-[#6B4423]/75">
                    Sender: {form.senderName} · {form.senderPhone}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 pt-3">
                <MapPin size={20} className="mt-0.5 shrink-0 text-red-600" />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#4A1E0A]">Delivery Destination</p>
                  <p className="mt-0.5 text-xs font-semibold text-[#4A1E0A]">{form.destinationAddress}</p>
                  <p className="mt-0.5 text-[11px] text-[#6B4423]/75">
                    Recipient: {form.recipientName} · {form.recipientPhone}
                  </p>
                </div>
              </div>
            </section>

            {/* Parcel Details Summary matching Mockup 2 */}
            <section className="overflow-hidden rounded-[22px] border border-[#FFE5D0] bg-[#FFF8F2] shadow-sm">
              <div className="flex items-center gap-2 border-b border-[#FFE5D0] bg-[#FFF3E8] px-4 py-2.5">
                <Box size={16} className="text-[#FF6B00]" />
                <h3 className="text-xs font-extrabold text-[#4A1E0A]">Parcel Details</h3>
              </div>
              <div className="flex items-center gap-3.5 p-4">
                <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-white shadow-sm">
                  {form.image ? (
                    <img src={form.image} alt="Parcel" className="h-full w-full object-cover" />
                  ) : (
                    <Box size={28} className="text-[#FFA500]" />
                  )}
                </div>
                <div className="text-xs">
                  <p className="font-extrabold text-[#4A1E0A]">Parcel Description</p>
                  <p className="text-[#6B4423]">{form.parcelDescription}</p>
                  <p className="mt-1 text-[11px] text-[#6B4423]/80">
                    Estimated Weight: {form.weightKg} kg · Size: {SIZE_PRESETS[form.parcelSize]?.label || form.parcelSize}
                  </p>
                </div>
              </div>
            </section>

            {/* Delivery Quote Highlight Card matching Mockup 2 */}
            <section className="rounded-[22px] border-2 border-[#FFD6B5] bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#FFF3E8] text-[#FF6B00]">
                  <Truck size={26} />
                </div>
                <div className="text-center">
                  <p className="text-xs font-bold text-[#6B4423]">Delivery Quote</p>
                  <p className="text-3xl font-black tracking-tight text-[#4A1E0A]">{naira(quote?.totalKobo)}</p>
                </div>
                <div className="rounded-2xl bg-[#FFF3E8] px-3 py-2 text-center">
                  <Clock size={14} className="mx-auto text-[#FF6B00]" />
                  <p className="mt-0.5 text-[10px] font-bold text-[#6B4423]">Est. Delivery</p>
                  <p className="text-[11px] font-extrabold text-[#4A1E0A]">30–45 min</p>
                </div>
              </div>
              <p className="mt-3 text-center text-[11px] font-semibold text-[#6B4423]/80">
                Includes: Base Fee ({naira(quote?.breakdown?.baseFeeKobo)}) + Distance Fee ({naira(quote?.breakdown?.distanceChargeKobo)}) + Service Fee ({naira(quote?.serviceFeeKobo)})
              </p>
            </section>

            {/* Important Information Checklist matching Mockup 2 */}
            <section className="rounded-[22px] border border-[#FFE5D0] bg-white p-4">
              <p className="flex items-center gap-1.5 text-xs font-extrabold text-[#4A1E0A]">
                <AlertCircle size={15} className="text-[#FF6B00]" /> Important Information
              </p>
              <ul className="mt-2.5 space-y-2 text-xs text-[#6B4423]">
                <li className="flex items-center gap-2"><CheckCircle2 size={15} className="shrink-0 text-[#FF6B00]" /> Ensure the parcel contains no prohibited items.</li>
                <li className="flex items-center gap-2"><CheckCircle2 size={15} className="shrink-0 text-[#FF6B00]" /> A valid pickup code will be provided after a rider is assigned.</li>
                <li className="flex items-center gap-2"><CheckCircle2 size={15} className="shrink-0 text-[#FF6B00]" /> Track your delivery in real-time and confirm handover with your delivery code.</li>
              </ul>
            </section>

            {/* Payment Method Selector */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPaymentMethod("paystack")}
                className={`flex items-center gap-2 rounded-2xl border p-3 text-left text-xs font-bold transition ${
                  paymentMethod === "paystack" ? "border-[#FF6B00] bg-[#FFF3E8] text-[#4A1E0A]" : "border-[#FFE5D0] bg-white text-[#6B4423]"
                }`}
              >
                <CreditCard size={16} className="text-[#FF6B00]" />
                <div>
                  <p>Paystack</p>
                  <p className="text-[10px] font-normal">Card / Transfer</p>
                </div>
                {paymentMethod === "paystack" && <Check size={14} className="ml-auto text-[#FF6B00]" />}
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod("wallet")}
                className={`flex items-center gap-2 rounded-2xl border p-3 text-left text-xs font-bold transition ${
                  paymentMethod === "wallet" ? "border-[#FF6B00] bg-[#FFF3E8] text-[#4A1E0A]" : "border-[#FFE5D0] bg-white text-[#6B4423]"
                }`}
              >
                <Wallet size={16} className="text-[#FF6B00]" />
                <div>
                  <p>Wallet</p>
                  <p className="text-[10px] font-normal">{walletKobo != null ? naira(walletKobo) : "MelaChow Wallet"}</p>
                </div>
                {paymentMethod === "wallet" && <Check size={14} className="ml-auto text-[#FF6B00]" />}
              </button>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={proceedToPayment}
              className="flex h-13 w-full items-center justify-center gap-2 rounded-full bg-[#FF6B00] text-sm font-extrabold text-white shadow-lg shadow-[#FF6B00]/25 transition hover:bg-[#e55f00] disabled:opacity-50"
            >
              {busy ? <Loader2 size={18} className="animate-spin" /> : <Wallet size={17} />}
              Proceed to Payment <ArrowRight size={17} />
            </button>

            <p className="flex items-center justify-center gap-1.5 text-center text-[11px] font-medium text-[#6B4423]/75">
              <ShieldCheck size={14} className="text-[#4A1E0A]" /> Your payment is secure and protected
            </p>
          </div>
        )}
      </div>

      {/* Parcel Policy Modal */}
      {policyOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#4A1E0A]">MelaChow Go Parcel Policy</h3>
              <button type="button" onClick={() => setPolicyOpen(false)} className="grid h-8 w-8 place-items-center rounded-full bg-[#FFF3E8]">
                <X size={16} />
              </button>
            </div>
            <div className="mt-3 space-y-3 text-xs text-[#6B4423]">
              <p>Maximum parcel weight: <strong>{policy?.maximumWeightGrams ? `${(policy.maximumWeightGrams / 1000).toFixed(1)} kg` : "30 kg"}</strong>.</p>
              <div>
                <p className="font-extrabold text-[#4A1E0A]">Prohibited Items (Never Accepted)</p>
                <p className="mt-1">{(policy?.prohibitedItems || []).join(", ") || "Illegal goods, weapons, explosives, flammable liquids, cash, live animals, hazardous chemicals."}</p>
              </div>
              <div>
                <p className="font-extrabold text-[#4A1E0A]">Restricted Items (Require Manual Review)</p>
                <p className="mt-1">{(policy?.restrictedItems || []).join(", ") || "Prescription medicines, fragile high-value electronics, perishable cold-chain goods."}</p>
              </div>
              <p>Failed pickups or deliveries due to unavailable sender/recipient are logged for Operations &amp; Finance return/refund review.</p>
            </div>
            <button
              type="button"
              onClick={() => { setForm((f) => ({ ...f, acceptRestrictions: true })); setPolicyOpen(false); }}
              className="mt-5 h-11 w-full rounded-full bg-[#FF6B00] text-xs font-extrabold text-white"
            >
              I Understand &amp; Accept
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
