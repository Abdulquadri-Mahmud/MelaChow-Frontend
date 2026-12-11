"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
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
import { sanitizeNigerianPhoneInput, validateNigerianPhone } from "@/lib/nigerianPhone";
import { useUserStorage } from "@/app/hooks/useUserStorage";
import { useModalBackHandler } from "@/app/hooks/useModalBackHandler";
import { useLocationStore } from "@/app/store/userLocationStore";
import {
  getDeliveryPosition,
  reverseGeocodeWithOpenStreetMap,
  searchOpenStreetMapAddress,
} from "@/app/lib/deliveryGeolocation";

const naira = (kobo) => `₦${Math.round(Number(kobo || 0) / 100).toLocaleString()}`;
const formatTime12h = (hhmm) => {
  if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(String(hhmm || ""))) return "";
  const [hStr, mStr] = String(hhmm).split(":");
  let h = Number(hStr);
  const suffix = h >= 12 ? "pm" : "am";
  h = h % 12 || 12;
  return `${h}:${mStr}${suffix}`;
};
const SIZE_PRESETS = {
  small: { label: "Small", lengthCm: 25, widthCm: 20, heightCm: 15 },
  medium: { label: "Medium", lengthCm: 45, widthCm: 35, heightCm: 25 },
  large: { label: "Large", lengthCm: 70, widthCm: 50, heightCm: 40 },
};

export default function GoSendPage() {
  const router = useRouter();
  const { user: profileUser } = useUserStorage();
  const { userLocation } = useLocationStore();
  const [step, setStep] = useState("form");
  const [policy, setPolicy] = useState(null);
  const [policyOpen, setPolicyOpen] = useState(false);
  useModalBackHandler(policyOpen, () => setPolicyOpen(false), "go-send-policy");
  useModalBackHandler(step === "quote", () => setStep("form"), "go-send-quote");
  const [walletKobo, setWalletKobo] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState("paystack");
  const [pickupMatches, setPickupMatches] = useState([]);
  const [destMatches, setDestMatches] = useState([]);
  const [searchingSide, setSearchingSide] = useState("");
  const [locatingSide, setLocatingSide] = useState("");
  const pickupTimerRef = useRef(null);
  const destTimerRef = useRef(null);

  const defaultSavedAddress = useMemo(() => {
    const list = Array.isArray(profileUser?.addresses) ? profileUser.addresses : [];
    const preferred = list.find((a) => a.isDefault) || list[0];
    if (!preferred) return null;
    const lat = preferred.coordinates?.lat ?? preferred.latitude;
    const lng = preferred.coordinates?.lng ?? preferred.longitude;
    if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return null;
    return {
      addressLine: preferred.addressLine || preferred.address || "",
      lat: String(lat),
      lng: String(lng),
    };
  }, [profileUser]);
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
  const SEND_DRAFT_KEY = "melachow-go-send-draft-v1";
  const draftHydratedRef = useRef(false);
  const [quote, setQuote] = useState(null);
  const [busy, setBusy] = useState(false);

  const operatingStatus = policy?.operatingStatus || null;
  const isSendClosed = Boolean(
    policy && (!policy.pricingEnabled || (operatingStatus && !operatingStatus.isOpen))
  );
  const operatingWindowText =
    operatingStatus?.openTime && operatingStatus?.closeTime
      ? `${formatTime12h(operatingStatus.openTime)} – ${formatTime12h(operatingStatus.closeTime)} WAT`
      : null;

  const setError = (msg) => {
    if (msg) toast.error(msg);
  };

  // Restore saved pickup/delivery addresses & draft fields on mount (and resume quote if returning from login)
  useEffect(() => {
    let restored = null;
    try {
      const raw = window.localStorage.getItem(SEND_DRAFT_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved && typeof saved === "object") {
          restored = { ...saved, image: "" };
          setForm((prev) => ({ ...prev, ...restored }));
        }
      }
    } catch {}
    draftHydratedRef.current = true;

    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("resumeQuote") === "1") {
        params.delete("resumeQuote");
        const clean = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ""}`;
        window.history.replaceState({}, "", clean);

        if (
          restored &&
          Number.isFinite(Number(restored.pickupLat)) &&
          Number.isFinite(Number(restored.pickupLng)) &&
          Number.isFinite(Number(restored.destinationLat)) &&
          Number.isFinite(Number(restored.destinationLng)) &&
          restored.pickupAddress &&
          restored.destinationAddress &&
          restored.parcelDescription
        ) {
          const payload = {
            pickupAddress: String(restored.pickupAddress).trim(),
            pickupLatitude: Number(restored.pickupLat),
            pickupLongitude: Number(restored.pickupLng),
            senderName: String(restored.senderName || "").trim(),
            senderPhone: String(restored.senderPhone || "").trim(),
            pickupInstructions: String(restored.pickupInstructions || "").trim(),
            destinationAddress: String(restored.destinationAddress).trim(),
            destinationLatitude: Number(restored.destinationLat),
            destinationLongitude: Number(restored.destinationLng),
            recipientName: String(restored.recipientName || "").trim(),
            recipientPhone: String(restored.recipientPhone || "").trim(),
            deliveryInstructions: String(restored.deliveryInstructions || "").trim(),
            parcelDescription: String(restored.parcelDescription).trim(),
            parcelWeightGrams: Math.round(Number(restored.weightKg || 1) * 1000),
            parcelDimensions: {
              lengthCm: Number(restored.lengthCm || 25),
              widthCm: Number(restored.widthCm || 20),
              heightCm: Number(restored.heightCm || 15),
            },
            specialHandling: String(restored.specialHandling || "").trim(),
            acceptRestrictions: Boolean(restored.acceptRestrictions),
          };
          setBusy(true);
          goApi
            .quoteSend(payload)
            .then((res) => {
              if (res?.quote) {
                setQuote(res.quote);
                setStep("quote");
              }
            })
            .catch(() => null)
            .finally(() => setBusy(false));
        }
      }
    } catch {}
  }, []);

  // Persist pickup/delivery addresses & draft fields whenever updated
  useEffect(() => {
    if (!draftHydratedRef.current) return;
    try {
      const { image: _skipImage, ...persistable } = form;
      window.localStorage.setItem(SEND_DRAFT_KEY, JSON.stringify(persistable));
    } catch {}
  }, [form]);

  useEffect(() => {
    goApi.sendPolicy().then((res) => setPolicy(res.policy)).catch(() => null);
    goApi.myWallet().then((res) => {
      const bal = res?.balance ?? res?.data?.balance ?? res?.wallet?.balance;
      if (bal != null && Number.isFinite(Number(bal))) setWalletKobo(Number(bal));
    }).catch(() => null);
  }, []);

  useEffect(() => {
    if (!draftHydratedRef.current) return;
    if (
      !form.pickupAddress &&
      !form.pickupLat &&
      userLocation?.addressLine &&
      Number.isFinite(Number(userLocation?.lat)) &&
      Number.isFinite(Number(userLocation?.lng))
    ) {
      setForm((f) => ({
        ...f,
        pickupAddress: userLocation.addressLine,
        pickupLat: String(userLocation.lat),
        pickupLng: String(userLocation.lng),
      }));
    }
  }, [userLocation, form.pickupAddress, form.pickupLat]);

  const searchAddress = async (side, overrideQuery = null) => {
    const query = (overrideQuery != null ? overrideQuery : side === "pickup" ? form.pickupAddress : form.destinationAddress) || "";
    if (query.trim().length < 3) {
      if (side === "pickup") setPickupMatches([]);
      else setDestMatches([]);
      return;
    }
    setSearchingSide(side);
    if (overrideQuery == null) setError("");
    try {
      const results = await searchOpenStreetMapAddress(query.trim());
      if (side === "pickup") setPickupMatches(results);
      else setDestMatches(results);
      if (!results.length && overrideQuery == null) {
        setError(`Could not find "${query}". Add a street/area or tap the GPS pin.`);
      }
    } catch {
      if (overrideQuery == null) {
        setError("Address search is temporarily unavailable. Use the GPS pin button or try a clearer street name.");
      }
    } finally {
      setSearchingSide("");
    }
  };

  const handleDynamicAddressInput = (side, value) => {
    if (side === "pickup") {
      setForm((f) => ({ ...f, pickupAddress: value, pickupLat: "", pickupLng: "" }));
      if (pickupTimerRef.current) clearTimeout(pickupTimerRef.current);
      if (value.trim().length < 3) {
        setPickupMatches([]);
        return;
      }
      pickupTimerRef.current = setTimeout(() => {
        searchAddress("pickup", value);
      }, 450);
    } else {
      setForm((f) => ({ ...f, destinationAddress: value, destinationLat: "", destinationLng: "" }));
      if (destTimerRef.current) clearTimeout(destTimerRef.current);
      if (value.trim().length < 3) {
        setDestMatches([]);
        return;
      }
      destTimerRef.current = setTimeout(() => {
        searchAddress("destination", value);
      }, 450);
    }
  };

  useEffect(() => {
    return () => {
      if (pickupTimerRef.current) clearTimeout(pickupTimerRef.current);
      if (destTimerRef.current) clearTimeout(destTimerRef.current);
    };
  }, []);

  const useGps = async (side) => {
    setLocatingSide(side);
    setError("");
    try {
      const { coords } = await getDeliveryPosition();
      const lat = Number(coords.latitude.toFixed(6));
      const lng = Number(coords.longitude.toFixed(6));
      let resolvedLine = "";
      try {
        const resolved = await reverseGeocodeWithOpenStreetMap({ lat, lng });
        resolvedLine = resolved?.addressLine || "";
      } catch {}
      if (side === "pickup") {
        setPickupMatches([]);
        setForm((f) => ({
          ...f,
          pickupLat: String(lat),
          pickupLng: String(lng),
          pickupAddress: resolvedLine || f.pickupAddress || `Current Location (${lat}, ${lng})`,
        }));
      } else {
        setDestMatches([]);
        setForm((f) => ({
          ...f,
          destinationLat: String(lat),
          destinationLng: String(lng),
          destinationAddress: resolvedLine || f.destinationAddress || `Pinned Location (${lat}, ${lng})`,
        }));
      }
    } catch (err) {
      setError(err?.message || "Could not read your GPS coordinates. Please allow location access or search the address.");
    } finally {
      setLocatingSide("");
    }
  };

  const handlePhoto = (file) => {
    if (!file) return;
    if (file.size > 10_000_000) {
      setError("Parcel photo must be under 10MB.");
      return;
    }
    setError("");
    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = String(reader.result || "");
      const img = new window.Image();
      img.onload = () => {
        try {
          const maxDim = 1024;
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressed = canvas.toDataURL("image/jpeg", 0.72);
          setForm((f) => ({ ...f, image: compressed }));
        } catch {
          setForm((f) => ({ ...f, image: rawDataUrl }));
        }
      };
      img.onerror = () => setForm((f) => ({ ...f, image: rawDataUrl }));
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  };

  const selectSize = (sizeKey) => {
    const preset = SIZE_PRESETS[sizeKey] || SIZE_PRESETS.small;
    setForm((f) => ({ ...f, parcelSize: sizeKey, lengthCm: preset.lengthCm, widthCm: preset.widthCm, heightCm: preset.heightCm }));
  };

  const senderPhoneCheck = useMemo(() => validateNigerianPhone(form.senderPhone), [form.senderPhone]);
  const recipientPhoneCheck = useMemo(() => validateNigerianPhone(form.recipientPhone), [form.recipientPhone]);

  const buildPayload = () => ({
    pickup: { address: form.pickupAddress.trim(), latitude: Number(form.pickupLat), longitude: Number(form.pickupLng) },
    destination: { address: form.destinationAddress.trim(), latitude: Number(form.destinationLat), longitude: Number(form.destinationLng) },
    senderName: form.senderName.trim(),
    senderPhone: senderPhoneCheck.normalized || form.senderPhone.trim(),
    pickupInstructions: form.pickupInstructions.trim(),
    recipientName: form.recipientName.trim(),
    recipientPhone: recipientPhoneCheck.normalized || form.recipientPhone.trim(),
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
    if (isSendClosed) {
      setError(`MelaChow Go Send is currently closed.${operatingStatus?.nextOpenText ? ` ${operatingStatus.nextOpenText}.` : ""}`);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (!form.pickupLat || !form.pickupLng) {
      setError("Please select a pickup address suggestion or tap the GPS icon to pin pickup coordinates.");
      return;
    }
    if (!form.destinationLat || !form.destinationLng) {
      setError("Please select a delivery address suggestion or tap the GPS icon to pin delivery coordinates.");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (!senderPhoneCheck.valid) {
      setError("Please enter a valid 11-digit Nigerian sender phone number (e.g. 08012345678).");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (!recipientPhoneCheck.valid) {
      setError("Please enter a valid 11-digit Nigerian recipient phone number (e.g. 08012345678).");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (!form.image) {
      setError("Please upload a photo of your parcel before requesting a delivery quote.");
      window.scrollTo({ top: 0, behavior: "smooth" });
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
      toast.success("Delivery quote ready!");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      const errStatus = err.response?.data?.operatingStatus;
      if (errStatus) {
        setPolicy((prev) => ({ ...(prev || {}), operatingStatus: errStatus }));
      }
      setError(err.response?.data?.message || "Could not calculate a delivery quote.");
    } finally {
      setBusy(false);
    }
  };

  const proceedToPayment = async () => {
    if (isSendClosed) {
      setError(`MelaChow Go Send is currently closed.${operatingStatus?.nextOpenText ? ` ${operatingStatus.nextOpenText}.` : ""}`);
      return;
    }
    if (!profileUser) {
      const returnPath = "/go/send?resumeQuote=1";
      try { window.sessionStorage.setItem("melachow_post_login_redirect", returnPath); } catch {}
      router.push(`/auth/signin?redirect=${encodeURIComponent(returnPath)}`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const created = await goApi.createSendOrder(buildPayload());
      const orderId = created.order?.id;
      if (!orderId) throw new Error("Send order could not be created.");
      const pay = await goApi.initializeSendPayment(orderId, { paymentMethod });
      if (pay.payment?.authorizationUrl) {
        try { window.localStorage.removeItem(SEND_DRAFT_KEY); } catch {}
        window.location.href = pay.payment.authorizationUrl;
        return;
      }
      if (pay.payment?.paid) {
        try { window.localStorage.removeItem(SEND_DRAFT_KEY); } catch {}
        router.push(`/go/orders/${orderId}?type=send`);
      }
    } catch (err) {
      if ([401, 403].includes(Number(err?.response?.status))) {
        const returnPath = "/go/send?resumeQuote=1";
        try { window.sessionStorage.setItem("melachow_post_login_redirect", returnPath); } catch {}
        router.push(`/auth/signin?redirect=${encodeURIComponent(returnPath)}`);
        return;
      }
      const errData = err.response?.data;
      if (errData?.operatingStatus) {
        setPolicy((prev) => ({ ...(prev || {}), operatingStatus: errData.operatingStatus }));
      }
      setError(errData?.message || err.message || "Could not start payment.");
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-zinc-50 pb-28 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
        <div className="mx-auto flex max-w-lg items-center justify-between px-3 py-2.5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                if (step === "quote") {
                  setStep("form");
                } else if (typeof window !== "undefined" && window.history.length > 1) {
                  router.back();
                } else {
                  router.push("/home");
                }
              }}
              className="grid h-8 w-8 place-items-center rounded-full bg-zinc-100 text-zinc-900 transition hover:bg-[#FFE3CC] dark:bg-zinc-800 dark:text-zinc-100"
              aria-label="Back"
            >
              <ArrowLeft size={16} />
            </button>
            <div>
              <p className="text-[10px] font-bold text-[#FF6B00]">MelaChow Go</p>
              <h1 className="text-base font-extrabold leading-tight">Send</h1>
            </div>
          </div>
          <Link
            href="/go/orders"
            className="grid h-8 w-8 place-items-center rounded-full bg-[#FF6B00] text-white"
            aria-label="My Go Orders"
          >
            <ShoppingBag size={15} />
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-lg px-3 pt-3">
        {step === "form" ? (
          <form onSubmit={requestQuote} className="space-y-3">
            {/* Hero Banner with real /go/send-hero.jpg artwork */}
            <section className="relative isolate overflow-hidden rounded-2xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="absolute inset-y-0 right-0 -z-20 w-[52%]">
                <Image src="/go/send-hero.jpg" alt="Send Anything Anywhere" fill priority sizes="(max-width: 640px) 55vw, 320px" className="object-cover object-center" />
              </div>
              <div className="absolute inset-0 -z-10 bg-gradient-to-r from-white via-white/95 to-transparent dark:from-zinc-900 dark:via-zinc-900/92 dark:to-transparent" />
              <div className="max-w-[60%]">
                <h2 className="text-lg font-extrabold leading-tight text-zinc-900 dark:text-white sm:text-2xl">
                  Send Anything <span className="text-[#FF6B00]">Anywhere!</span>
                </h2>
                <p className="mt-1 text-[11px] font-medium text-[#6B4423] dark:text-zinc-300">
                  From one location to another, with ease.
                </p>
                <div className="mt-2 h-1 w-16 rounded-full bg-[#FF6B00]" />
              </div>
            </section>

            {/* Go Send Operating Hours Banner */}
            {isSendClosed ? (
              <section className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50/90 p-3 text-xs text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/35 dark:text-rose-200">
                <Clock size={17} className="mt-0.5 shrink-0 text-rose-600 dark:text-rose-400" />
                <div className="min-w-0 flex-1">
                  <p className="font-extrabold">Go Send is currently closed</p>
                  <p className="mt-0.5 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                    {operatingStatus?.nextOpenText || "Parcel dispatch is unavailable right now."}
                    {operatingWindowText && operatingStatus?.enforceOperatingHours !== false ? ` · Hours: ${operatingWindowText}` : ""}
                  </p>
                </div>
              </section>
            ) : operatingStatus ? (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-2 text-[11px] font-semibold text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-300">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span>{operatingStatus.statusLabel || "Open now"}</span>
                </span>
                <span className="tabular-nums text-[10px] font-bold opacity-85">
                  {operatingStatus.enforceOperatingHours === false ? "Available 24/7" : operatingWindowText || operatingStatus.nextOpenText}
                </span>
              </div>
            ) : null}

            {/* Pickup Information */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <MapPin size={20} className="mt-0.5 shrink-0 text-orange-600" />
                  <div>
                    <h3 className="text-sm font-extrabold">Pickup Information</h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">Start typing a street/area or tap the GPS pin.</p>
                  </div>
                </div>
                {defaultSavedAddress && (
                  <button
                    type="button"
                    onClick={() => {
                      setPickupMatches([]);
                      setForm((f) => ({
                        ...f,
                        pickupAddress: defaultSavedAddress.addressLine,
                        pickupLat: defaultSavedAddress.lat,
                        pickupLng: defaultSavedAddress.lng,
                      }));
                    }}
                    className="shrink-0 rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 text-[10px] font-bold text-orange-700 hover:bg-orange-100 dark:border-orange-900/50 dark:bg-orange-950/40 dark:text-orange-300"
                  >
                    Use Saved
                  </button>
                )}
              </div>
              <div className="mt-3 flex items-center gap-2">
                <input
                  required
                  value={form.pickupAddress}
                  onChange={(e) => handleDynamicAddressInput("pickup", e.target.value)}
                  placeholder="Type pickup street or area..."
                  className="h-11 min-w-0 flex-1 rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 text-sm outline-none focus:border-orange-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800"
                />
                <button
                  type="button"
                  onClick={() => searchAddress("pickup")}
                  className="flex h-11 shrink-0 items-center justify-center rounded-2xl border border-zinc-200 bg-white px-3 text-xs font-bold text-zinc-700 hover:border-orange-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                >
                  {searchingSide === "pickup" ? <Loader2 size={15} className="animate-spin text-orange-600" /> : "Find"}
                </button>
                <button
                  type="button"
                  disabled={locatingSide === "pickup"}
                  onClick={() => useGps("pickup")}
                  title="Use current GPS"
                  aria-label="Use current GPS for pickup"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 hover:border-orange-400 hover:text-orange-600 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                >
                  {locatingSide === "pickup" ? <Loader2 size={17} className="animate-spin text-orange-600" /> : <LocateFixed size={18} />}
                </button>
              </div>
              {pickupMatches.length > 0 && (
                <div className="mt-2 overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-800">
                  {pickupMatches.map((m, idx) => (
                    <button
                      type="button"
                      key={idx}
                      onClick={() => {
                        setForm((f) => ({ ...f, pickupAddress: m.addressLine, pickupLat: String(m.coordinates.lat), pickupLng: String(m.coordinates.lng) }));
                        setPickupMatches([]);
                      }}
                      className="flex w-full items-start gap-2 border-b border-zinc-100 px-3.5 py-2.5 text-left text-xs font-medium text-zinc-700 last:border-0 hover:bg-orange-50/60 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-700"
                    >
                      <MapPin size={13} className="mt-0.5 shrink-0 text-orange-500" />
                      <span>{m.addressLine}</span>
                    </button>
                  ))}
                  <p className="bg-zinc-50 px-3.5 py-1 text-[10px] text-zinc-400 dark:bg-zinc-900">Results via OpenStreetMap</p>
                </div>
              )}
              {form.pickupLat && <p className="mt-1.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">✓ Pickup coordinates pinned</p>}
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input required value={form.senderName} onChange={(e) => setForm((f) => ({ ...f, senderName: e.target.value }))} placeholder="Sender's name *" className="h-10 rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs outline-none focus:border-orange-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800" />
                <div>
                  <div className={`flex h-10 items-center gap-1.5 rounded-xl border px-2.5 transition ${
                    form.senderPhone && !senderPhoneCheck.valid
                      ? "border-rose-400 bg-rose-50/40 dark:border-rose-500/60 dark:bg-rose-950/20"
                      : senderPhoneCheck.valid
                        ? "border-emerald-400 bg-white dark:border-emerald-500/60 dark:bg-zinc-800"
                        : "border-zinc-200 bg-zinc-50 focus-within:border-orange-500 focus-within:bg-white dark:border-zinc-700 dark:bg-zinc-800"
                  }`}>
                    <span className="shrink-0 text-xs font-bold text-zinc-500">🇳🇬</span>
                    <input
                      required
                      type="tel"
                      inputMode="tel"
                      maxLength={14}
                      value={form.senderPhone}
                      onChange={(e) => setForm((f) => ({ ...f, senderPhone: sanitizeNigerianPhoneInput(e.target.value) }))}
                      placeholder="08012345678 *"
                      className="min-w-0 flex-1 bg-transparent text-xs font-semibold outline-none tabular-nums"
                    />
                    {senderPhoneCheck.valid ? (
                      <CheckCircle2 size={14} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : form.senderPhone ? (
                      <span className="shrink-0 text-[10px] font-bold text-zinc-400 tabular-nums">{senderPhoneCheck.digitCount}/11</span>
                    ) : null}
                  </div>
                  {form.senderPhone && !senderPhoneCheck.valid && senderPhoneCheck.error && (
                    <p className="mt-1 px-1 text-[10px] font-semibold text-rose-600 dark:text-rose-400">{senderPhoneCheck.error}</p>
                  )}
                </div>
              </div>
              <input value={form.pickupInstructions} onChange={(e) => setForm((f) => ({ ...f, pickupInstructions: e.target.value }))} placeholder="Pickup instructions (optional)" className="mt-2 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs outline-none focus:border-orange-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800" />
            </section>

            {/* Delivery Information */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <MapPin size={20} className="mt-0.5 shrink-0 text-red-600" />
                  <div>
                    <h3 className="text-sm font-extrabold">Delivery Information</h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">Start typing a street/area or tap the GPS pin.</p>
                  </div>
                </div>
                {defaultSavedAddress && (
                  <button
                    type="button"
                    onClick={() => {
                      setDestMatches([]);
                      setForm((f) => ({
                        ...f,
                        destinationAddress: defaultSavedAddress.addressLine,
                        destinationLat: defaultSavedAddress.lat,
                        destinationLng: defaultSavedAddress.lng,
                      }));
                    }}
                    className="shrink-0 rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 text-[10px] font-bold text-orange-700 hover:bg-orange-100 dark:border-orange-900/50 dark:bg-orange-950/40 dark:text-orange-300"
                  >
                    Use Saved
                  </button>
                )}
              </div>
              <div className="mt-3 flex items-center gap-2">
                <input
                  required
                  value={form.destinationAddress}
                  onChange={(e) => handleDynamicAddressInput("destination", e.target.value)}
                  placeholder="Type delivery street or area..."
                  className="h-11 min-w-0 flex-1 rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 text-sm outline-none focus:border-orange-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800"
                />
                <button
                  type="button"
                  onClick={() => searchAddress("destination")}
                  className="flex h-11 shrink-0 items-center justify-center rounded-2xl border border-zinc-200 bg-white px-3 text-xs font-bold text-zinc-700 hover:border-orange-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                >
                  {searchingSide === "destination" ? <Loader2 size={15} className="animate-spin text-orange-600" /> : "Find"}
                </button>
                <button
                  type="button"
                  disabled={locatingSide === "destination"}
                  onClick={() => useGps("destination")}
                  title="Use current GPS"
                  aria-label="Use current GPS for delivery"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 hover:border-orange-400 hover:text-orange-600 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                >
                  {locatingSide === "destination" ? <Loader2 size={17} className="animate-spin text-orange-600" /> : <LocateFixed size={18} />}
                </button>
              </div>
              {destMatches.length > 0 && (
                <div className="mt-2 overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-800">
                  {destMatches.map((m, idx) => (
                    <button
                      type="button"
                      key={idx}
                      onClick={() => {
                        setForm((f) => ({ ...f, destinationAddress: m.addressLine, destinationLat: String(m.coordinates.lat), destinationLng: String(m.coordinates.lng) }));
                        setDestMatches([]);
                      }}
                      className="flex w-full items-start gap-2 border-b border-zinc-100 px-3.5 py-2.5 text-left text-xs font-medium text-zinc-700 last:border-0 hover:bg-orange-50/60 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-700"
                    >
                      <MapPin size={13} className="mt-0.5 shrink-0 text-red-500" />
                      <span>{m.addressLine}</span>
                    </button>
                  ))}
                  <p className="bg-zinc-50 px-3.5 py-1 text-[10px] text-zinc-400 dark:bg-zinc-900">Results via OpenStreetMap</p>
                </div>
              )}
              {form.destinationLat && <p className="mt-1.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">✓ Delivery destination pinned</p>}
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input required value={form.recipientName} onChange={(e) => setForm((f) => ({ ...f, recipientName: e.target.value }))} placeholder="Recipient's name *" className="h-10 rounded-xl border border-zinc-200 bg-white px-3 text-xs outline-none focus:border-[#FF6B00] dark:border-zinc-700 dark:bg-zinc-800" />
                <div>
                  <div className={`flex h-10 items-center gap-1.5 rounded-xl border px-2.5 transition ${
                    form.recipientPhone && !recipientPhoneCheck.valid
                      ? "border-rose-400 bg-rose-50/40 dark:border-rose-500/60 dark:bg-rose-950/20"
                      : recipientPhoneCheck.valid
                        ? "border-emerald-400 bg-white dark:border-emerald-500/60 dark:bg-zinc-800"
                        : "border-zinc-200 bg-white focus-within:border-[#FF6B00] dark:border-zinc-700 dark:bg-zinc-800"
                  }`}>
                    <span className="shrink-0 text-xs font-bold text-zinc-500">🇳🇬</span>
                    <input
                      required
                      type="tel"
                      inputMode="tel"
                      maxLength={14}
                      value={form.recipientPhone}
                      onChange={(e) => setForm((f) => ({ ...f, recipientPhone: sanitizeNigerianPhoneInput(e.target.value) }))}
                      placeholder="08012345678 *"
                      className="min-w-0 flex-1 bg-transparent text-xs font-semibold outline-none tabular-nums"
                    />
                    {recipientPhoneCheck.valid ? (
                      <CheckCircle2 size={14} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : form.recipientPhone ? (
                      <span className="shrink-0 text-[10px] font-bold text-zinc-400 tabular-nums">{recipientPhoneCheck.digitCount}/11</span>
                    ) : null}
                  </div>
                  {form.recipientPhone && !recipientPhoneCheck.valid && recipientPhoneCheck.error && (
                    <p className="mt-1 px-1 text-[10px] font-semibold text-rose-600 dark:text-rose-400">{recipientPhoneCheck.error}</p>
                  )}
                </div>
              </div>
              <input value={form.deliveryInstructions} onChange={(e) => setForm((f) => ({ ...f, deliveryInstructions: e.target.value }))} placeholder="Delivery instructions (optional)" className="mt-2 h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs outline-none focus:border-[#FF6B00] dark:border-zinc-700 dark:bg-zinc-800" />
            </section>

            {/* Parcel Details */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-start gap-2.5">
                <Box size={22} className="mt-0.5 shrink-0 text-zinc-900 dark:text-orange-300" />
                <div>
                  <h3 className="text-sm font-extrabold">Parcel Details</h3>
                  <p className="text-xs text-[#6B4423]/75 dark:text-zinc-400">Tell us about your parcel</p>
                </div>
              </div>
              <div className="mt-3 flex gap-2.5">
                <textarea
                  required
                  rows={2}
                  value={form.parcelDescription}
                  onChange={(e) => setForm((f) => ({ ...f, parcelDescription: e.target.value }))}
                  placeholder="e.g. Documents, electronics, clothes..."
                  className="flex-1 rounded-2xl border border-zinc-200 bg-white p-3 text-xs outline-none focus:border-[#FF6B00] dark:border-zinc-700 dark:bg-zinc-800"
                />
                <label className={`flex h-20 w-24 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-2xl border-2 border-dashed bg-white text-[11px] font-bold dark:bg-zinc-800 ${
                  form.image ? "border-emerald-400 dark:border-emerald-500/60" : "border-zinc-300 dark:border-zinc-700"
                }`}>
                  {form.image ? (
                    <img src={form.image} alt="Parcel" className="h-full w-full object-cover" />
                  ) : (
                    <>
                      <Camera size={18} />
                      <span>Photo *</span>
                    </>
                  )}
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handlePhoto(e.target.files?.[0])} />
                </label>
              </div>

              <div className="mt-2.5 grid grid-cols-3 gap-2">
                <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 px-2 py-1.5 text-center dark:border-zinc-700 dark:bg-zinc-800">
                  <p className="flex items-center justify-center gap-1 text-[10px] font-bold text-zinc-600 dark:text-zinc-300">
                    <Scale size={11} /> Weight (kg)
                  </p>
                  <input required type="number" step="0.1" min="0.1" value={form.weightKg} onChange={(e) => setForm((f) => ({ ...f, weightKg: e.target.value }))} className="mt-1 h-7 w-full rounded-lg border border-zinc-200 bg-white text-center text-xs font-extrabold outline-none focus:border-[#FF6B00] dark:border-zinc-700 dark:bg-zinc-900" />
                </div>
                <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 px-2 py-1.5 text-center dark:border-zinc-700 dark:bg-zinc-800">
                  <p className="flex items-center justify-center gap-1 text-[10px] font-bold text-zinc-600 dark:text-zinc-300">
                    <Box size={11} /> Size
                  </p>
                  <select value={form.parcelSize} onChange={(e) => selectSize(e.target.value)} className="mt-1 h-7 w-full rounded-lg border border-zinc-200 bg-white text-center text-xs font-extrabold outline-none focus:border-[#FF6B00] dark:border-zinc-700 dark:bg-zinc-900">
                    <option value="small">Small</option>
                    <option value="medium">Medium</option>
                    <option value="large">Large</option>
                  </select>
                </div>
                <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 px-2 py-1.5 text-center dark:border-zinc-700 dark:bg-zinc-800">
                  <p className="flex items-center justify-center gap-1 text-[10px] font-bold text-zinc-600 dark:text-zinc-300">
                    <Info size={11} /> Care
                  </p>
                  <select
                    value={form.specialHandling || ""}
                    onChange={(e) => setForm((f) => ({ ...f, specialHandling: e.target.value }))}
                    className="mt-1 h-7 w-full rounded-lg border border-zinc-200 bg-white px-1 text-center text-[11px] font-bold outline-none focus:border-[#FF6B00] dark:border-zinc-700 dark:bg-zinc-900"
                  >
                    <option value="">Normal</option>
                    <option value="Breakable / Handle carefully">Breakable</option>
                    <option value="Keep upright / Do not tilt">Keep Upright</option>
                    <option value="Food / Perishable">Perishable</option>
                  </select>
                </div>
              </div>
            </section>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-zinc-200 bg-white p-3 text-xs dark:border-zinc-800 dark:bg-zinc-900">
              <input type="checkbox" checked={form.acceptRestrictions} onChange={(e) => setForm((f) => ({ ...f, acceptRestrictions: e.target.checked }))} className="mt-0.5 h-4 w-4 accent-[#FF6B00]" />
              <span>
                Only permitted items are allowed. I confirm this parcel complies with our{" "}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setPolicyOpen(true);
                  }}
                  className="font-extrabold text-[#FF6B00] underline"
                >
                  parcel policy
                </button>.
              </span>
            </label>

            <button
              type="submit"
              disabled={busy || isSendClosed}
              className="flex h-13 w-full items-center justify-center gap-2 rounded-full bg-[#FF6B00] text-sm font-extrabold text-white transition hover:bg-[#e55f00] disabled:cursor-not-allowed disabled:bg-zinc-300 disabled:text-zinc-600 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-400"
            >
              {busy ? <Loader2 size={18} className="animate-spin" /> : isSendClosed ? <Clock size={17} /> : null}
              {isSendClosed ? (operatingStatus?.nextOpenText || "Go Send Currently Closed") : "Get Delivery Quote"}
              {!isSendClosed && <ArrowRight size={17} />}
            </button>
          </form>
        ) : (
          <div className="space-y-3">
            {/* Quote Hero with real /go/send-quote-hero.jpg artwork */}
            <section className="relative isolate flex min-h-[124px] items-center overflow-hidden rounded-2xl border border-zinc-200 bg-white px-5 py-6 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="absolute inset-y-0 right-0 -z-20 w-[52%]">
                <Image src="/go/send-quote-hero.jpg" alt="Your Delivery Quote" fill priority sizes="(max-width: 640px) 55vw, 320px" className="object-cover object-center" />
              </div>
              <div className="absolute inset-0 -z-10 bg-gradient-to-r from-white via-white/95 to-transparent dark:from-zinc-900 dark:via-zinc-900/92 dark:to-transparent" />
              <div className="max-w-[62%]">
                <h2 className="text-xl font-extrabold leading-tight text-zinc-900 dark:text-white sm:text-2xl">
                  Your Delivery <span className="text-[#FF6B00]">Quote</span>
                </h2>
                <p className="mt-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300">
                  Fast, affordable and reliable delivery.
                </p>
                <div className="mt-2.5 h-1 w-16 rounded-full bg-[#FF6B00]" />
              </div>
            </section>

            <section className="divide-y divide-zinc-100 rounded-2xl border border-zinc-200 bg-white px-3.5 py-2.5 dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-start gap-2.5 pb-2">
                <MapPin size={17} className="mt-0.5 shrink-0 text-[#FF6B00]" />
                <div className="min-w-0">
                  <p className="text-[11px] font-extrabold text-zinc-900 dark:text-white">Pickup Location</p>
                  <p className="text-xs font-medium text-zinc-700 dark:text-zinc-200">{form.pickupAddress}</p>
                  <p className="text-[10px] text-zinc-500 dark:text-zinc-400">Sender: {form.senderName} · {form.senderPhone}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 pt-2">
                <MapPin size={17} className="mt-0.5 shrink-0 text-red-600" />
                <div className="min-w-0">
                  <p className="text-[11px] font-extrabold text-zinc-900 dark:text-white">Delivery Destination</p>
                  <p className="text-xs font-medium text-zinc-700 dark:text-zinc-200">{form.destinationAddress}</p>
                  <p className="text-[10px] text-zinc-500 dark:text-zinc-400">Recipient: {form.recipientName} · {form.recipientPhone}</p>
                </div>
              </div>
            </section>

            <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center gap-2 border-b border-zinc-100 bg-zinc-50 px-3.5 py-2 dark:border-zinc-800 dark:bg-zinc-800/70">
                <Box size={14} className="text-[#FF6B00]" />
                <h3 className="text-xs font-extrabold">Parcel Details</h3>
              </div>
              <div className="flex items-center gap-3 px-3.5 py-2.5">
                <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-800">
                  {form.image ? <img src={form.image} alt="Parcel" className="h-full w-full object-cover" /> : <Box size={22} className="text-[#FFA500]" />}
                </div>
                <div className="min-w-0 text-xs">
                  <p className="truncate font-bold text-zinc-900 dark:text-white">{form.parcelDescription}</p>
                  <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                    {form.weightKg} kg · {SIZE_PRESETS[form.parcelSize]?.label || form.parcelSize}
                    {form.specialHandling ? ` · ${form.specialHandling}` : ""}
                  </p>
                </div>
              </div>
            </section>

            <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between gap-2 border-b border-zinc-100 bg-zinc-50 px-3.5 py-2 dark:border-zinc-800 dark:bg-zinc-800/70">
                <div className="flex items-center gap-1.5">
                  <Truck size={14} className="text-[#FF6B00]" />
                  <h3 className="text-xs font-extrabold text-zinc-900 dark:text-white">Order Summary</h3>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-zinc-600 border border-zinc-200 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                  <Clock size={11} className="text-[#FF6B00]" /> Est. 30–45 min
                </span>
              </div>
              <div className="space-y-1.5 px-3.5 py-2.5 text-xs">
                <div className="flex items-center justify-between text-zinc-600 dark:text-zinc-300">
                  <span>Delivery Fee</span>
                  <span className="font-semibold text-zinc-900 dark:text-white tabular-nums">{naira(quote?.deliveryFeeKobo)}</span>
                </div>
                <div className="flex items-center justify-between text-zinc-600 dark:text-zinc-300">
                  <span>Service Fee</span>
                  <span className="font-semibold text-zinc-900 dark:text-white tabular-nums">{naira(quote?.serviceFeeKobo)}</span>
                </div>
                <div className="flex items-center justify-between border-t border-zinc-100 pt-2 text-sm font-black text-zinc-900 dark:border-zinc-800 dark:text-white">
                  <span>Total</span>
                  <span className="tabular-nums">{naira(quote?.totalKobo)}</span>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
              <p className="flex items-center gap-1.5 text-[11px] font-extrabold text-zinc-900 dark:text-white">
                <AlertCircle size={13} className="text-[#FF6B00]" /> Important Information
              </p>
              <ul className="mt-1.5 space-y-1 text-[11px] leading-snug text-zinc-600 dark:text-zinc-300">
                <li className="flex items-center gap-1.5"><CheckCircle2 size={12} className="shrink-0 text-[#FF6B00]" /> Ensure the parcel contains no prohibited items.</li>
                <li className="flex items-center gap-1.5"><CheckCircle2 size={12} className="shrink-0 text-[#FF6B00]" /> A valid pickup code will be provided after a rider is assigned.</li>
                <li className="flex items-center gap-1.5"><CheckCircle2 size={12} className="shrink-0 text-[#FF6B00]" /> Track your delivery in real-time and confirm handover with your delivery code.</li>
              </ul>
            </section>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPaymentMethod("paystack")}
                className={`flex items-center gap-2 rounded-2xl border p-3 text-left text-xs font-bold transition ${paymentMethod === "paystack" ? "border-[#FF6B00] bg-zinc-100 dark:bg-orange-950/40" : "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
                  }`}
              >
                <CreditCard size={16} className="text-[#FF6B00]" />
                <div>
                  <p>Paystack</p>
                  <p className="text-[10px] font-normal opacity-75">Card / Transfer</p>
                </div>
                {paymentMethod === "paystack" && <Check size={14} className="ml-auto text-[#FF6B00]" />}
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod("wallet")}
                className={`flex items-center gap-2 rounded-2xl border p-3 text-left text-xs font-bold transition ${paymentMethod === "wallet" ? "border-[#FF6B00] bg-zinc-100 dark:bg-orange-950/40" : "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
                  }`}
              >
                <Wallet size={16} className="text-[#FF6B00]" />
                <div>
                  <p>Wallet</p>
                  <p className="text-[10px] font-normal opacity-75">{walletKobo != null ? naira(walletKobo) : "MelaChow Wallet"}</p>
                </div>
                {paymentMethod === "wallet" && <Check size={14} className="ml-auto text-[#FF6B00]" />}
              </button>
            </div>

            {isSendClosed && (
              <section className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50/90 p-3 text-xs text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/35 dark:text-rose-200">
                <Clock size={17} className="mt-0.5 shrink-0 text-rose-600 dark:text-rose-400" />
                <div className="min-w-0 flex-1">
                  <p className="font-extrabold">Go Send just closed</p>
                  <p className="mt-0.5 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                    {operatingStatus?.nextOpenText || "Parcel dispatch is currently unavailable."}
                  </p>
                </div>
              </section>
            )}

            <button
              type="button"
              disabled={busy || isSendClosed}
              onClick={proceedToPayment}
              className="flex h-13 w-full items-center justify-center gap-2 rounded-full bg-[#FF6B00] text-sm font-extrabold text-white transition hover:bg-[#e55f00] disabled:cursor-not-allowed disabled:bg-zinc-300 disabled:text-zinc-600 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-400"
            >
              {busy ? <Loader2 size={18} className="animate-spin" /> : isSendClosed ? <Clock size={17} /> : <Wallet size={17} />}
              {isSendClosed ? (operatingStatus?.nextOpenText || "Go Send Currently Closed") : "Proceed to Payment"}
              {!isSendClosed && <ArrowRight size={17} />}
            </button>

            <p className="flex items-center justify-center gap-1.5 text-center text-[11px] font-medium text-[#6B4423]/75 dark:text-zinc-400">
              <ShieldCheck size={14} /> Your payment is secure and protected
            </p>
          </div>
        )}
      </div>

      {policyOpen && (
        <div className="fixed inset-0 z-[10005] flex h-[100dvh] flex-col bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
          {/* Sticky Top Bar with Exit Icon */}
          <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 bg-white/95 px-4 py-3 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#FF6B00]">MelaChow Go Send</p>
              <h3 className="text-sm font-extrabold sm:text-base">Parcel Delivery Policy &amp; Terms of Service</h3>
            </div>
            <button
              type="button"
              onClick={() => setPolicyOpen(false)}
              aria-label="Close parcel policy"
              className="grid h-9 w-9 place-items-center rounded-full bg-zinc-100 text-zinc-900 transition hover:bg-[#FF6B00] hover:text-white dark:bg-zinc-800 dark:text-zinc-100"
            >
              <X size={18} />
            </button>
          </div>

          {/* Scrollable Policy Body */}
          <div className="flex-1 overflow-y-auto px-4 py-4">
            <div className="mx-auto max-w-2xl space-y-3.5 text-xs leading-relaxed text-[#6B4423] dark:text-zinc-300">
              <p className="rounded-2xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
                By creating a Send request and completing payment, you agree to MelaChow&apos;s Parcel Delivery Policy. MelaChow may refuse, suspend, or cancel any request that presents a safety, legal, or operational concern.
              </p>

              <section className="rounded-2xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
                <h4 className="text-xs font-extrabold text-zinc-900 dark:text-white">1. Weight &amp; Size Requirements</h4>
                <ul className="mt-1.5 list-disc space-y-1 pl-4">
                  <li>Maximum weight: <strong>{policy?.maximumWeightGrams ? `${(policy.maximumWeightGrams / 1000).toFixed(0)} kg` : "30 kg"} per parcel</strong>.</li>
                  <li>Must be securely packaged and suitable for handling by an individual rider (excessively bulky or awkward parcels may be declined even under 30 kg).</li>
                  <li>Estimated weight, size, and contents must be declared honestly at booking.</li>
                </ul>
              </section>

              <section className="rounded-2xl border border-red-200 bg-red-50/60 p-3.5 dark:border-red-900/50 dark:bg-red-950/20">
                <h4 className="text-xs font-extrabold text-red-700 dark:text-red-300">2. Prohibited Items (Never Accepted)</h4>
                <ul className="mt-1.5 list-disc space-y-1 pl-4">
                  <li><strong>Illegal goods:</strong> Illegal drugs, controlled substances, stolen or unlawful counterfeit goods, or anything prohibited under Nigerian law.</li>
                  <li><strong>Weapons &amp; hazards:</strong> Firearms, ammunition, explosives, fireworks, weapons, flammable liquids, toxic/corrosive/hazardous chemicals, and radioactive materials.</li>
                  <li><strong>Other prohibited items:</strong> Cash/currency, live animals or insects, human remains, infectious/biological materials, and perishables requiring specialised refrigeration.</li>
                  {Array.isArray(policy?.prohibitedItems) && policy.prohibitedItems.length > 0 && (
                    <li><strong>System list:</strong> {policy.prohibitedItems.join(", ")}.</li>
                  )}
                </ul>
              </section>

              <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3.5 dark:border-amber-900/50 dark:bg-amber-950/20">
                <h4 className="text-xs font-extrabold text-amber-800 dark:text-amber-300">3. Restricted Items (Manual Review Required)</h4>
                <ul className="mt-1.5 list-disc space-y-1 pl-4">
                  <li><strong>Medicines &amp; pharmaceuticals:</strong> Prescription or special storage medications (MelaChow does not guarantee temperature controlled transport).</li>
                  <li><strong>Fragile / high value electronics:</strong> Laptops, phones, tablets, cameras, monitors, and delicate devices (value must be declared; standard fees do not include full value insurance).</li>
                  <li><strong>Special handling:</strong> Fragile glassware, ceramics, or perishables. Explicit approval is required before handing over to a rider.</li>
                </ul>
              </section>

              <section className="rounded-2xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
                <h4 className="text-xs font-extrabold text-zinc-900 dark:text-white">4. Customer Responsibilities &amp; Packaging</h4>
                <p className="mt-1">
                  Provide accurate pickup and delivery addresses, valid sender &amp; recipient phone numbers, honest declarations, and protective leak proof packaging. Ensure sender and recipient are available. Customers are responsible for damage from inadequate packaging or false declarations.
                </p>
              </section>

              <section className="rounded-2xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
                <h4 className="text-xs font-extrabold text-zinc-900 dark:text-white">5. Pricing, Payments &amp; Verification Codes</h4>
                <ul className="mt-1.5 list-disc space-y-1 pl-4">
                  <li>Quotes cover base, distance, and service charges and are paid upfront before dispatch. Never make unofficial payments to riders.</li>
                  <li><strong>Pickup Code:</strong> Provided to the sender to confirm handover to the assigned rider.</li>
                  <li><strong>Delivery Code:</strong> Separate 6 digit code shared by the recipient <em>only after</em> receiving the parcel. Never share codes with strangers.</li>
                </ul>
              </section>

              <section className="rounded-2xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
                <h4 className="text-xs font-extrabold text-zinc-900 dark:text-white">6. Failed Pickups, Failed Deliveries &amp; Cancellations</h4>
                <ul className="mt-1.5 list-disc space-y-1 pl-4">
                  <li>Failed pickups or deliveries (unavailable sender or recipient, wrong address, prohibited or unsafe parcel) are logged and referred to Operations &amp; Finance for reattempt, return, or refund review.</li>
                  <li>Refunds are not automatic and depend on delivery stage and costs incurred. Cancellations before rider assignment are eligible for refund; post collection returns may attract return charges.</li>
                </ul>
              </section>

              <section className="rounded-2xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
                <h4 className="text-xs font-extrabold text-zinc-900 dark:text-white">7. Inspection, Complaints, Privacy &amp; Conduct</h4>
                <p className="mt-1">
                  MelaChow reserves the right to verify or refuse unsafe or misdeclared parcels and has zero tolerance for fraud or abuse. Delivery times are estimates. Report damage or loss promptly to MelaChow Support with your order reference and photos. Personal info is used strictly for delivery fulfilment and support.
                </p>
                <p className="mt-2 text-[11px] font-bold text-[#FF6B00]">MelaChow Go Send · Good Food, Delivered. Powered by SamkaTech.</p>
              </section>
            </div>
          </div>

          {/* Sticky Bottom Accept Bar */}
          <div className="shrink-0 border-t border-zinc-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-zinc-800 dark:bg-zinc-950">
            <div className="mx-auto flex max-w-2xl gap-2.5">
              <button
                type="button"
                onClick={() => setPolicyOpen(false)}
                className="h-11 rounded-full border border-zinc-200 px-5 text-xs font-extrabold text-zinc-900 dark:border-zinc-700 dark:text-zinc-200"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => { setForm((f) => ({ ...f, acceptRestrictions: true })); setPolicyOpen(false); }}
                className="h-11 flex-1 rounded-full bg-[#FF6B00] text-xs font-extrabold text-white transition hover:bg-[#e55f00]"
              >
                I Understand &amp; Accept Policy
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
