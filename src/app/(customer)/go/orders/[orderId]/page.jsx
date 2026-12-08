"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import toast from "react-hot-toast";
import {
  AlertTriangle,
  ArrowLeft,
  Bike,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  Loader2,
  MapPin,
  Package,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
  X,
  XCircle,
} from "lucide-react";
import { goApi } from "@/lib/api/go";

const naira = (kobo) => `₦${Math.round(Number(kobo || 0) / 100).toLocaleString("en-NG")}`;
const formatStatus = (status = "") => String(status).replaceAll("_", " ");

const safeQty = (v) => {
  if (v == null) return 0;
  if (typeof v === "object") {
    if (Array.isArray(v.d)) {
      const sign = v.s === -1 ? -1 : 1;
      const digits = v.d.join("");
      const exp = Number(v.e || 0);
      if (!digits.length) return 0;
      const num = Number(`${digits[0]}.${digits.slice(1)}e${exp}`);
      return Number.isFinite(num) ? sign * num : 0;
    }
    return 0;
  }
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const SHOP_STEPS = [
  { key: "confirmed", label: "Payment Confirmed", subtitle: "Your order has been received", description: "We've received your payment and queued your order at your nearest MelaChow Go hub.", icon: CheckCircle2 },
  { key: "assigned", label: "Shopper Assigned", subtitle: "A personal shopper has accepted your order", description: "Your personal shopper has been assigned and is getting ready to pick your items.", icon: ShoppingBag },
  { key: "shopping", label: "Shopping in Progress", subtitle: "Selecting your items at the hub", description: "Your personal shopper is hand-picking your fresh items right now.", icon: ShoppingBag },
  { key: "awaiting_customer_approval", label: "Approval Check", subtitle: "Reviewing item updates", description: "Your shopper proposed a quick update on an item. Please review below.", icon: AlertTriangle },
  { key: "shopping_complete", label: "Shopping Complete", subtitle: "Items packed and ready for rider", description: "Shopping is done and your order is packed for rider pickup.", icon: Package },
  { key: "rider_assigned", label: "Rider Assigned", subtitle: "A Samka rider is heading for pickup", description: "A delivery rider has been assigned and is heading to the hub to pick up your order.", icon: Bike },
  { key: "picked_up", label: "Picked Up", subtitle: "Rider has collected your items", description: "Your rider has picked up your order from the fulfilment hub.", icon: Bike },
  { key: "in_transit", label: "Out for Delivery", subtitle: "On the way to your delivery address", description: "Your order is on the way! Keep your 6-digit delivery code ready.", icon: Truck },
  { key: "delivered", label: "Delivered", subtitle: "Order completed", description: "Your MelaChow Go order has been delivered. Enjoy!", icon: CheckCircle2 },
];

const SEND_STEPS = [
  { key: "confirmed", label: "Payment Confirmed", subtitle: "Parcel request confirmed", description: "Your parcel request is confirmed and we are assigning a Samka rider.", icon: CheckCircle2 },
  { key: "rider_assigned", label: "Rider Assigned", subtitle: "Rider heading to pickup point", description: "Your rider is on the way to collect the parcel. Keep your pickup code ready.", icon: Bike },
  { key: "picked_up", label: "Parcel Picked Up", subtitle: "Rider verified pickup code", description: "Your parcel has been picked up and is heading to the dropoff location.", icon: Package },
  { key: "in_transit", label: "Out for Delivery", subtitle: "On the way to recipient", description: "Your parcel is in transit to the recipient.", icon: Truck },
  { key: "delivered", label: "Delivered", subtitle: "Parcel delivered safely", description: "Your parcel has been delivered safely.", icon: CheckCircle2 },
];

const EXCEPTION_STATUSES = new Set([
  "pending_payment",
  "cancelled",
  "failed",
  "refund_pending",
  "refunded",
  "failed_pickup",
  "failed_delivery",
  "return_pending",
  "returned",
  "manual_review",
]);

export default function GoOrderDetailPage() {
  const router = useRouter();
  const routeParams = useParams();
  const orderId = Array.isArray(routeParams?.orderId) ? routeParams.orderId[0] : routeParams?.orderId;
  const search = useSearchParams();
  const type = search.get("type") === "send" ? "send" : "shop";
  const [order, setOrder] = useState(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deliveryCode, setDeliveryCode] = useState(null);
  const [loadingDeliveryCode, setLoadingDeliveryCode] = useState(false);
  const [pickupCode, setPickupCode] = useState(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const [busy, setBusy] = useState("");
  const [cancelModal, setCancelModal] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async (attempt = 0, { manual = false } = {}) => {
    const retryAttempt = typeof attempt === "number" ? attempt : 0;
    if (!orderId) {
      setInitialLoading(false);
      setRefreshing(false);
      setError("Order reference is missing. Please go back to your Go orders list.");
      return;
    }
    const startedAt = Date.now();
    if (manual) setRefreshing(true);
    try {
      const res = type === "send" ? await goApi.sendOrder(orderId) : await goApi.shopOrder(orderId);
      setOrder(res.order);
      setError("");
      setInitialLoading(false);
    } catch (err) {
      const status = err?.response?.status;
      const isTransient = !status || status >= 500 || err?.code === "ECONNABORTED" || err?.code === "ERR_NETWORK";
      if (isTransient && retryAttempt < 2) {
        setTimeout(() => load(retryAttempt + 1, { manual }), 1500 * (retryAttempt + 1));
        return;
      }
      setError(err.response?.data?.message || "Could not load this Go order. Please check your connection and try again.");
      setInitialLoading(false);
    } finally {
      if (manual) {
        const elapsed = Date.now() - startedAt;
        const remaining = Math.max(0, 450 - elapsed);
        setTimeout(() => setRefreshing(false), remaining);
      }
    }
  }, [orderId, type]);

  const handleManualRefresh = () => {
    if (refreshing) return;
    load(0, { manual: true });
  };

  useEffect(() => {
    load(0);
    const timer = setInterval(() => load(0), 15000);
    return () => clearInterval(timer);
  }, [load]);

  const handleVerifyPayment = async () => {
    if (!orderId) return;
    setBusy("verify-payment");
    setError("");
    setNotice("");
    try {
      const res =
        type === "send"
          ? await goApi.verifySendOrderPayment(orderId)
          : await goApi.verifyShopOrderPayment(orderId);
      const msg = res?.alreadyPaid
        ? "Payment is already confirmed!"
        : "Payment verified and your order is now confirmed!";
      setNotice(msg);
      toast.success(msg);
      await load();
    } catch (err) {
      const msg = err.response?.data?.message || "Payment has not been confirmed by Paystack yet.";
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy("");
    }
  };

  const handleRespondApproval = async (approvalId, decision) => {
    setBusy(`${approvalId}:${decision}`);
    setError("");
    try {
      const result = await goApi.respondApproval(approvalId, decision);
      if (result.paymentRequired && result.payment?.authorizationUrl) {
        window.location.href = result.payment.authorizationUrl;
        return;
      }
      const msg = result.orderCancelled
        ? `Order closed (Action of Customer). Full payment (${naira(result.refundedKobo)}) has been refunded to your MelaChow Wallet.`
        : decision === "approved"
          ? "Change approved. Your shopper will continue."
          : "Item rejected and skipped. Your shopper will buy your remaining items and this item will be refunded.";
      setNotice(msg);
      toast.success(msg);
      await load();
    } catch (err) {
      const msg = err.response?.data?.message || "Could not submit your decision.";
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy("");
    }
  };

  const fetchDeliveryCode = async () => {
    setBusy("delivery-code");
    setError("");
    try {
      const res = type === "send" ? await goApi.sendDeliveryCode(orderId) : await goApi.shopDeliveryCode(orderId);
      setDeliveryCode(res);
    } catch (err) {
      setError(err.response?.data?.message || "Could not fetch delivery confirmation code.");
    } finally {
      setBusy("");
    }
  };

  const fetchSendPickupCode = async () => {
    if (type !== "send") return;
    setBusy("pickup-code");
    setError("");
    try {
      const res = await goApi.sendPickupCode(orderId);
      setPickupCode(res);
    } catch (err) {
      setError(err.response?.data?.message || "Could not fetch pickup confirmation code.");
    } finally {
      setBusy("");
    }
  };

  const confirmCancel = async () => {
    setBusy("cancel");
    setError("");
    try {
      if (type === "send") await goApi.cancelSendOrder(orderId);
      else await goApi.cancelShopOrder(orderId);
      setCancelModal(false);
      setNotice("Order cancelled. Any eligible unspent funds are refunded to your wallet.");
      toast.success("Order cancelled.");
      await load();
    } catch (err) {
      setError(err.response?.data?.message || "This order cannot be cancelled at its current stage.");
    } finally {
      setBusy("");
    }
  };

  const copyText = async (value, isOrderRef = false) => {
    try {
      await navigator.clipboard.writeText(String(value));
      if (isOrderRef) {
        setCopiedRef(true);
        setTimeout(() => setCopiedRef(false), 1800);
      }
      toast.success(isOrderRef ? "Order reference copied." : "Code copied to clipboard.");
    } catch {}
  };

  const steps = type === "send" ? SEND_STEPS : SHOP_STEPS;
  const rawIdx = order ? steps.findIndex((s) => s.key === order.status) : -1;
  const currentStepIndex = rawIdx >= 0 ? rawIdx : 0;
  const currentStep = steps[currentStepIndex] || steps[0];
  const isDelivered = order?.status === "delivered";
  const isCancelled = ["cancelled", "failed", "refunded"].includes(order?.status);
  const isPendingPayment = order?.status === "pending_payment";
  const HeroIcon = isCancelled ? XCircle : isPendingPayment ? Clock : currentStep.icon;
  const progressPercent = isCancelled || isPendingPayment
    ? 0
    : Math.round((currentStepIndex / Math.max(1, steps.length - 1)) * 100);

  const statusTagline = isCancelled
    ? "Order Cancelled"
    : isPendingPayment
      ? "Awaiting Payment"
      : isDelivered
        ? "Order Completed"
        : order?.status === "in_transit"
          ? "Arriving Shortly"
          : order?.status === "rider_assigned"
            ? "Rider En Route"
            : "Tracking Active";

  const isActionOfCustomer = order?.deliveryAddress?.cancellationReason === "action_of_customer";
  const heroTitle = isCancelled
    ? isActionOfCustomer
      ? "Closed (Action of Customer)"
      : "Order Cancelled"
    : isPendingPayment
      ? "Pending Payment"
      : currentStep.label;

  const heroDescription = isCancelled
    ? isActionOfCustomer
      ? "You rejected all updated items on this order. Your full payment has been refunded to your MelaChow Wallet."
      : "This order was cancelled. Any eligible payment is refunded automatically to your MelaChow wallet."
    : isPendingPayment
      ? "This order is awaiting Paystack confirmation. If you already paid, tap Verify Payment below."
      : currentStep.description;

  const originLabel =
    type === "send"
      ? order?.pickupAddress?.address || "Pickup Point"
      : order?.branch?.name || "MelaChow Go Hub";
  const destinationLabel =
    type === "send"
      ? order?.destinationAddress?.address || "Dropoff Address"
      : order?.deliveryAddress?.addressLine || "Delivery Address";

  const orderPlacedAt = order?.createdAt
    ? new Date(order.createdAt).toLocaleString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Just now";

  const canCancel =
    order &&
    (type === "shop"
      ? ["pending_payment", "confirmed", "assigned", "shopping", "awaiting_customer_approval", "shopping_complete"].includes(order.status)
      : ["pending_payment", "confirmed"].includes(order.status));
  const showDeliveryCodeSection =
    order && order.paymentStatus === "paid" && !isDelivered && !isCancelled;

  // Auto-load the customer's 6-digit Delivery Confirmation Code immediately for paid active orders
  useEffect(() => {
    if (!showDeliveryCodeSection || deliveryCode?.code || !orderId) return;
    let active = true;
    setLoadingDeliveryCode(true);
    const fn = type === "send" ? goApi.sendDeliveryCode : goApi.shopDeliveryCode;
    fn(orderId)
      .then((res) => {
        if (active && res?.code) setDeliveryCode(res);
      })
      .catch(() => null)
      .finally(() => {
        if (active) setLoadingDeliveryCode(false);
      });
    return () => {
      active = false;
    };
  }, [showDeliveryCodeSection, orderId, type, deliveryCode?.code]);

  const deliveryOtpDigits = deliveryCode?.code ? String(deliveryCode.code).slice(0, 6).split("") : [];
  const showSendPickupSection =
    type === "send" && order && order.paymentStatus === "paid" && order.status === "rider_assigned" && !order.pickupVerifiedAt;

  return (
    <main className="min-h-screen bg-zinc-50 font-display pb-28 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      {/* Compact Sticky Top Nav matching Food App Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/95 text-white backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== "undefined" && window.history.length > 1) {
                  router.back();
                } else {
                  router.push("/go/orders");
                }
              }}
              aria-label="Go back"
              className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
            >
              <ArrowLeft size={17} />
            </button>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-orange-400">
                MelaChow Go · {type === "send" ? "Send Parcel" : "Shop"}
              </p>
              <h1 className="text-sm font-bold leading-tight text-white">
                Track Order
              </h1>
            </div>
          </div>
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={refreshing}
            aria-label="Refresh order"
            className="grid h-9 w-9 place-items-center rounded-full border border-white/10 bg-white/5 text-zinc-200 transition hover:bg-white/15 disabled:opacity-70"
          >
            <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
          </button>
        </div>
      </header>

      {/* ─── Hero Skeleton Matching Live Delivery Status Hero ─── */}
      {!order && initialLoading && (
        <section className="relative overflow-hidden border-b border-zinc-800/80 bg-zinc-950 text-white">
          <div className="relative mx-auto max-w-3xl px-4 pb-10 pt-4 sm:px-6 sm:pb-12 sm:pt-6">
            <div className="flex items-center justify-between gap-2">
              <div className="h-6 w-36 animate-pulse rounded-full bg-white/10" />
              <div className="h-6 w-24 animate-pulse rounded-full bg-white/10" />
            </div>
            <div className="mt-5 flex items-start gap-4">
              <div className="h-14 w-14 shrink-0 animate-pulse rounded-2xl bg-white/10 sm:h-16 sm:w-16" />
              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="h-3 w-32 animate-pulse rounded bg-white/10" />
                <div className="h-7 w-56 animate-pulse rounded bg-white/15" />
                <div className="h-3.5 w-full max-w-md animate-pulse rounded bg-white/10" />
              </div>
            </div>
            <div className="mt-6 space-y-3">
              <div className="h-2 w-full animate-pulse rounded-full bg-white/10" />
              <div className="flex items-center justify-between border-t border-white/[0.07] pt-2.5">
                <div className="h-3.5 w-36 animate-pulse rounded bg-white/10" />
                <div className="h-4 w-28 animate-pulse rounded-full bg-white/10" />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ─── Premium Live Delivery Status Hero (1-for-1 match with Food TrackOrder.jsx) ─── */}
      {order && (
        <section className="relative overflow-hidden border-b border-zinc-800/80 bg-zinc-950 text-white">
          {/* Subtle architectural street-grid & ambient warm highlight */}
          <div className="pointer-events-none absolute inset-0">
            <div
              className="absolute inset-0 opacity-[0.06]"
              style={{
                backgroundImage:
                  "linear-gradient(to right, rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.6) 1px, transparent 1px)",
                backgroundSize: "36px 36px",
              }}
            />
            <div
              className={`absolute -right-20 -top-24 h-72 w-72 rounded-full blur-3xl ${
                isCancelled
                  ? "bg-red-500/15"
                  : isDelivered
                    ? "bg-emerald-500/15"
                    : "bg-orange-500/20"
              }`}
            />
            <div className="absolute -bottom-24 -left-16 h-60 w-60 rounded-full bg-amber-500/10 blur-3xl" />
          </div>

          <div className="relative mx-auto max-w-3xl px-4 pb-10 pt-4 sm:px-6 sm:pb-12 sm:pt-6">
            {/* Top Telemetry & Actions Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-medium backdrop-blur-md ${
                  isCancelled
                    ? "border-red-500/30 bg-red-500/15 text-red-200"
                    : isDelivered
                      ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-200"
                      : "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                }`}
              >
                {!isCancelled && !isDelivered ? (
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                  </span>
                ) : isDelivered ? (
                  <CheckCircle2 size={12} className="text-emerald-400" />
                ) : (
                  <XCircle size={12} className="text-red-400" />
                )}
                <span>
                  {isCancelled
                    ? "Order cancelled"
                    : isDelivered
                      ? "Delivery confirmed"
                      : "Live updates enabled"}
                </span>
              </div>

              {canCancel && (
                <button
                  type="button"
                  onClick={() => setCancelModal(true)}
                  className="rounded-full border border-red-400/30 bg-red-500/15 px-3 py-1 text-[11px] font-semibold text-red-200 transition hover:bg-red-500/25"
                >
                  Cancel Order
                </button>
              )}
            </div>

            {/* Primary Stage Display */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
              className="mt-5 flex items-start gap-4"
            >
              <div className="relative shrink-0">
                {!isCancelled && !isDelivered && (
                  <span className="absolute -inset-1 rounded-2xl bg-orange-500/20 blur-md" />
                )}
                <div
                  className={`relative flex h-14 w-14 items-center justify-center rounded-2xl border shadow-lg sm:h-16 sm:w-16 ${
                    isCancelled
                      ? "border-red-500/30 bg-red-500/15 text-red-400"
                      : isDelivered
                        ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-400"
                        : "border-orange-400/40 bg-gradient-to-br from-orange-500 to-orange-600 text-white shadow-orange-500/25"
                  }`}
                >
                  <HeroIcon size={26} strokeWidth={2} />
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-orange-400">
                    {statusTagline}
                  </span>
                  {!isCancelled && !isPendingPayment && (
                    <span className="text-[11px] text-zinc-500">
                      • Step {currentStepIndex + 1} of {steps.length}
                    </span>
                  )}
                </div>

                <h2 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  {heroTitle}
                </h2>

                <p className="mt-1 text-xs leading-relaxed text-zinc-400 sm:text-sm">
                  {heroDescription}
                </p>
              </div>
            </motion.div>

            {/* Live Route Progress Tray */}
            <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 backdrop-blur-md sm:p-4">
              <div className="flex items-center justify-between gap-3 text-[11px]">
                <div className="flex min-w-0 items-center gap-1.5 text-zinc-200">
                  <Store size={13} className="shrink-0 text-orange-400" />
                  <span className="truncate font-medium">{originLabel}</span>
                </div>
                <div className="flex min-w-0 items-center gap-1.5 text-zinc-300">
                  <span className="truncate text-right font-medium">{destinationLabel}</span>
                  <MapPin size={13} className="shrink-0 text-emerald-400" />
                </div>
              </div>

              {/* Progress Track with Active Node */}
              <div className="relative my-2 flex h-8 items-center">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${progressPercent}%` }}
                    transition={{ duration: 0.7, ease: "easeOut" }}
                    className={`h-full rounded-full ${
                      isCancelled
                        ? "bg-red-500"
                        : isDelivered
                          ? "bg-gradient-to-r from-emerald-500 to-emerald-400"
                          : "bg-gradient-to-r from-orange-500 via-orange-400 to-amber-400"
                    }`}
                  />
                </div>

                {!isCancelled && !isPendingPayment && (
                  <motion.div
                    initial={{ left: "14px", x: "-50%", y: "-50%" }}
                    animate={{
                      left: `clamp(14px, ${progressPercent}%, calc(100% - 14px))`,
                      x: "-50%",
                      y: "-50%",
                    }}
                    transition={{ duration: 0.7, ease: "easeOut" }}
                    className={`absolute top-1/2 z-10 flex h-7 w-7 items-center justify-center rounded-full border-2 border-zinc-950 shadow-md ${
                      isDelivered ? "bg-emerald-500 text-white" : "bg-orange-500 text-white"
                    }`}
                  >
                    {isDelivered ? (
                      <Check size={13} strokeWidth={3} />
                    ) : currentStepIndex >= (type === "send" ? 1 : 5) ? (
                      <Bike size={14} strokeWidth={2.3} />
                    ) : (
                      <span className="h-2.5 w-2.5 rounded-full bg-white" />
                    )}
                  </motion.div>
                )}
              </div>

              {/* Bottom Reference & Timestamp Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-2.5 text-[11px] text-zinc-400">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-medium text-zinc-200">
                    #{order.orderReference}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(order.orderReference, true)}
                    className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-medium text-zinc-200 transition hover:bg-white/10 active:scale-95"
                    aria-label="Copy order reference"
                  >
                    {copiedRef ? (
                      <>
                        <Check size={11} className="text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy size={11} />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <span>{orderPlacedAt}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${
                      order.paymentStatus === "paid"
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-amber-500/15 text-amber-300"
                    }`}
                  >
                    {formatStatus(order.paymentStatus)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Main Content Cards */}
      <div className="relative z-10 mx-auto max-w-3xl space-y-4 px-4 pt-5 sm:px-6">
        {notice && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice("")} aria-label="Dismiss notice">
              <X size={14} />
            </button>
          </div>
        )}
        {error && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            <span>{error}</span>
            <button type="button" onClick={() => setError("")} aria-label="Dismiss error">
              <X size={14} />
            </button>
          </div>
        )}

        {!order ? (
          initialLoading ? (
            <div className="space-y-4">
              {/* Verification / Code Card Skeleton */}
              <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex items-center justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="h-3 w-28 animate-pulse rounded bg-zinc-200/80 dark:bg-zinc-800" />
                    <div className="h-4 w-44 animate-pulse rounded bg-zinc-200 dark:bg-zinc-700" />
                  </div>
                  <div className="h-9 w-28 animate-pulse rounded-xl bg-zinc-200/80 dark:bg-zinc-800" />
                </div>
              </div>

              {/* Order Timeline Card Skeleton */}
              <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="mb-4 h-4 w-36 animate-pulse rounded bg-zinc-200 dark:bg-zinc-700" />
                <div className="space-y-4">
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <div key={idx} className="flex items-start gap-3">
                      <div className="h-8 w-8 shrink-0 animate-pulse rounded-full bg-zinc-200/80 dark:bg-zinc-800" />
                      <div className="flex-1 space-y-1.5 pt-0.5">
                        <div className="h-3.5 w-36 animate-pulse rounded bg-zinc-200 dark:bg-zinc-700" />
                        <div className="h-2.5 w-52 animate-pulse rounded bg-zinc-200/70 dark:bg-zinc-800" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Items / Parcel Details Card Skeleton */}
              <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="mb-3 h-4 w-32 animate-pulse rounded bg-zinc-200 dark:bg-zinc-700" />
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {Array.from({ length: 3 }).map((_, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="space-y-1.5">
                        <div className="h-3.5 w-40 animate-pulse rounded bg-zinc-200 dark:bg-zinc-700" />
                        <div className="h-2.5 w-24 animate-pulse rounded bg-zinc-200/70 dark:bg-zinc-800" />
                      </div>
                      <div className="h-3.5 w-16 animate-pulse rounded bg-zinc-200 dark:bg-zinc-700" />
                    </div>
                  ))}
                </div>
              </div>

              {/* Payment Summary Card Skeleton */}
              <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="mb-3 h-4 w-32 animate-pulse rounded bg-zinc-200 dark:bg-zinc-700" />
                <div className="space-y-2.5">
                  <div className="flex justify-between">
                    <div className="h-3 w-28 animate-pulse rounded bg-zinc-200/80 dark:bg-zinc-800" />
                    <div className="h-3 w-16 animate-pulse rounded bg-zinc-200/80 dark:bg-zinc-800" />
                  </div>
                  <div className="flex justify-between">
                    <div className="h-3 w-24 animate-pulse rounded bg-zinc-200/80 dark:bg-zinc-800" />
                    <div className="h-3 w-14 animate-pulse rounded bg-zinc-200/80 dark:bg-zinc-800" />
                  </div>
                  <div className="flex justify-between border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
                    <div className="h-4 w-20 animate-pulse rounded bg-zinc-200 dark:bg-zinc-700" />
                    <div className="h-4 w-20 animate-pulse rounded bg-zinc-200 dark:bg-zinc-700" />
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-zinc-200/80 bg-white p-8 text-center shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
              <AlertTriangle size={28} className="mx-auto text-orange-500" />
              <h2 className="mt-3 text-sm font-bold text-zinc-900 dark:text-white">Could not load order details</h2>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                {error || "The request took longer than expected. Tap below to retry."}
              </p>
              <button
                type="button"
                onClick={() => {
                  setInitialLoading(true);
                  setError("");
                  load(0);
                }}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-orange-700"
              >
                <RefreshCw size={14} /> Try Again
              </button>
            </div>
          )
        ) : (
          <>
            {/* Secure Delivery Confirmation Code (OTP) Card — 1-for-1 match with Food TrackOrder.jsx */}
            {showDeliveryCodeSection && (
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="flex flex-col items-center text-center sm:flex-row sm:justify-between sm:text-left">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400">
                      <ShieldCheck size={20} />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-zinc-900 dark:text-white">
                        Delivery Confirmation Code
                      </p>
                      <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                        Share this PIN with your rider only after receiving your order.
                      </p>
                    </div>
                  </div>

                  {deliveryOtpDigits.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => copyText(deliveryCode.code)}
                      title="Tap to copy code"
                      className="mt-3 flex items-center gap-1.5 sm:mt-0"
                    >
                      {deliveryOtpDigits.map((digit, i) => (
                        <span
                          key={i}
                          className="flex h-11 w-10 items-center justify-center rounded-xl border border-orange-200 bg-orange-50/70 font-mono text-xl font-bold text-zinc-900 dark:border-orange-500/30 dark:bg-zinc-800 dark:text-white"
                        >
                          {digit}
                        </span>
                      ))}
                    </button>
                  ) : loadingDeliveryCode ? (
                    <div className="mt-3 flex items-center gap-1.5 sm:mt-0">
                      {[0, 1, 2, 3, 4, 5].map((i) => (
                        <span
                          key={i}
                          className="h-11 w-10 animate-pulse rounded-xl border border-zinc-200 bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800"
                        />
                      ))}
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busy === "delivery-code"}
                      onClick={fetchDeliveryCode}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700 sm:mt-0"
                    >
                      {busy === "delivery-code" ? <Loader2 size={14} className="animate-spin" /> : null}
                      Show PIN
                    </button>
                  )}
                </div>
              </motion.div>
            )}

            {/* Awaiting Paystack Confirmation Card (exact match to Food TrackOrder.jsx) */}
            {order.paymentStatus !== "paid" && !isCancelled && (
              <section className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 p-4 shadow-xs dark:border-amber-500/30 dark:bg-amber-500/10 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck size={18} className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div>
                    <p className="text-xs font-bold text-zinc-900 dark:text-white">
                      Awaiting Paystack Confirmation
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                      This order is awaiting final Paystack confirmation. Tap retry to verify and refresh your status.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleVerifyPayment}
                  disabled={busy === "verify-payment"}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RefreshCw size={14} className={busy === "verify-payment" ? "animate-spin" : ""} />
                  <span>{busy === "verify-payment" ? "Verifying..." : "Verify Payment"}</span>
                </button>
              </section>
            )}

            {/* Vertical Progress Timeline Card */}
            {!EXCEPTION_STATUSES.has(order.status) && (
              <section className="rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-white">Delivery Timeline</h3>
                <ol className="mt-4 space-y-3">
                  {steps.map((stepItem, idx) => {
                    const completed = rawIdx >= 0 && idx < rawIdx;
                    const active = idx === rawIdx;
                    return (
                      <li key={stepItem.key} className="flex items-start gap-3">
                        <div className="flex flex-col items-center">
                          <span
                            className={`grid h-6 w-6 place-items-center rounded-full border text-xs transition ${
                              active
                                ? "border-orange-600 bg-orange-600 text-white shadow-sm shadow-orange-600/30"
                                : completed
                                  ? "border-emerald-500 bg-emerald-500 text-white"
                                  : "border-zinc-200 bg-zinc-50 text-zinc-400 dark:border-zinc-700 dark:bg-zinc-800"
                            }`}
                          >
                            <CheckCircle2 size={13} />
                          </span>
                          {idx < steps.length - 1 && (
                            <span
                              className={`mt-1 h-4 w-0.5 rounded-full ${
                                completed ? "bg-emerald-400" : "bg-zinc-200 dark:bg-zinc-800"
                              }`}
                            />
                          )}
                        </div>
                        <div className="min-w-0 pt-0.5">
                          <p
                            className={`text-xs font-bold leading-none ${
                              active
                                ? "text-orange-600"
                                : completed
                                  ? "text-zinc-900 dark:text-white"
                                  : "text-zinc-400 dark:text-zinc-500"
                            }`}
                          >
                            {stepItem.label}
                          </p>
                          <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">{stepItem.subtitle}</p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            )}

            {/* Pending Customer Approvals (Shop) */}
            {type === "shop" && (order.approvals || []).some((a) => a.customerDecision === "pending") && (
              <section className="space-y-3 rounded-2xl border-2 border-orange-400 bg-orange-50/70 p-4 shadow-xs dark:border-orange-500/40 dark:bg-orange-500/10">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-orange-600 text-white">
                    <AlertTriangle size={16} />
                  </span>
                  <div>
                    <h2 className="text-sm font-extrabold text-zinc-900 dark:text-white">
                      Your shopper needs your approval
                    </h2>
                    <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-300">
                      Please review the market update below so your shopper can continue buying your items.
                    </p>
                  </div>
                </div>
                {(order.approvals || [])
                  .filter((a) => a.customerDecision === "pending")
                  .map((a) => {
                    const prevQty = safeQty(a.previousValue?.purchasedQuantity) || 1;
                    const nextQty = safeQty(a.proposedValue?.purchasedQuantity) || 0;
                    const prevUnit = Number(a.previousValue?.actualUnitPriceKobo || 0);
                    const nextUnit = Number(a.proposedValue?.actualUnitPriceKobo || 0);
                    const prevTotal =
                      a.previousValue?.actualTotalKobo != null && Number(a.previousValue.actualTotalKobo) > 0
                        ? Number(a.previousValue.actualTotalKobo)
                        : Math.round(prevUnit * prevQty);
                    const nextTotal =
                      a.proposedValue?.actualTotalKobo != null
                        ? Number(a.proposedValue.actualTotalKobo)
                        : Math.round(nextUnit * nextQty);
                    const delta = nextTotal - prevTotal;
                    const currentItemsTotal = (order.items || []).reduce((sum, item) => {
                      if (item.id === a.shoppingOrderItemId) return sum + nextTotal;
                      const itemFallback =
                        item.actualTotal != null
                          ? Number(item.actualTotal)
                          : Number(item.estimatedUnitPrice || 0) * (safeQty(item.requestedQuantity) || 1);
                      return sum + itemFallback;
                    }, 0);
                    const topUpNeeded = Math.max(0, currentItemsTotal - Number(order.authorisedShoppingBudget || 0));

                    const otherBuyableCount = (order.items || []).filter((item) => {
                      if (item.id === a.shoppingOrderItemId) return false;
                      if (item.productSnapshot?.customerRejected === true) return false;
                      if (item.availabilityStatus === "unavailable" && safeQty(item.purchasedQuantity) === 0) return false;
                      return true;
                    }).length;
                    const willCancelOrder = otherBuyableCount === 0;

                    const plainSummary =
                      a.approvalType === "price_change"
                        ? delta > 0
                          ? `The market price of ${a.previousValue?.itemName || "this item"} went up from ${naira(prevUnit)} to ${naira(nextUnit)} each (${naira(delta)} extra for ${nextQty}).`
                          : `Good news! The market price of ${a.previousValue?.itemName || "this item"} dropped from ${naira(prevUnit)} to ${naira(nextUnit)} each.`
                        : a.approvalType === "substitution"
                          ? `Your shopper wants to replace "${a.previousValue?.itemName}" with "${a.proposedValue?.itemName}".`
                          : a.approvalType === "unavailable_item"
                            ? `"${a.previousValue?.itemName}" is currently out of stock at the market.`
                            : `Your shopper updated the quantity of "${a.previousValue?.itemName}" from ${prevQty} to ${nextQty}.`;

                    return (
                      <div key={a.id} className="rounded-xl border border-zinc-200 bg-white p-4 text-xs shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="rounded-full bg-orange-50 px-2.5 py-0.5 text-[10.5px] font-bold text-orange-700 dark:bg-orange-500/15 dark:text-orange-300">
                            {a.approvalType === "price_change"
                              ? "Market Price Update"
                              : a.approvalType === "substitution"
                                ? "Item Replacement"
                                : a.approvalType === "unavailable_item"
                                  ? "Item Out of Stock"
                                  : "Quantity Update"}
                          </span>
                          {a.expiryAt && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500">
                              <Clock size={12} /> Reply before {new Date(a.expiryAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            </span>
                          )}
                        </div>

                        <p className="mt-2.5 text-xs font-semibold leading-relaxed text-zinc-800 dark:text-zinc-200">
                          {plainSummary}
                        </p>

                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          <div className="rounded-xl border border-zinc-100 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-800/70">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">What You Ordered</p>
                            <p className="mt-0.5 text-xs font-extrabold text-zinc-900 dark:text-white">{a.previousValue?.itemName}</p>
                            <p className="mt-0.5 text-[11px] text-zinc-600 dark:text-zinc-300">
                              {prevQty} × {naira(prevUnit)} = <strong>{naira(prevTotal)}</strong>
                            </p>
                          </div>
                          <div className="rounded-xl border border-orange-200/80 bg-orange-50/70 p-3 dark:border-orange-500/25 dark:bg-orange-500/10">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-orange-600">New Market Price</p>
                            <p className="mt-0.5 text-xs font-extrabold text-zinc-900 dark:text-white">{a.proposedValue?.itemName}</p>
                            <p className="mt-0.5 text-[11px] text-zinc-700 dark:text-zinc-200">
                              {nextQty} × {naira(nextUnit)} = <strong>{naira(nextTotal)}</strong>
                            </p>
                          </div>
                        </div>

                        <div
                          className={`mt-3 rounded-xl px-3 py-2 text-xs font-bold ${
                            delta > 0
                              ? "bg-amber-50 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200"
                              : "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
                          }`}
                        >
                          {delta > 0 ? (
                            topUpNeeded > 0 ? (
                              <>Extra to pay: <strong>+{naira(delta)}</strong>. Tap <strong>Approve &amp; Pay {naira(topUpNeeded)}</strong> to include this item, or reject it below.</>
                            ) : (
                              <>Price difference: <strong>+{naira(delta)}</strong> (covered by your current order budget, no extra payment needed).</>
                            )
                          ) : delta < 0 ? (
                            <>You save <strong>{naira(Math.abs(delta))}</strong>. The extra money will be refunded to your MelaChow Wallet.</>
                          ) : (
                            <>No change to your total price.</>
                          )}
                        </div>

                        <p className="mt-2 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                          {willCancelOrder
                            ? "If you reject this item, the entire order will be closed (Action of Customer) and your full payment will be refunded to your MelaChow Wallet."
                            : `If you reject this item, your shopper will skip it, buy your other ${otherBuyableCount} item${otherBuyableCount === 1 ? "" : "s"}, and refund this item's money to your wallet.`}
                        </p>

                        <div className="mt-3 flex gap-2">
                          <button
                            type="button"
                            disabled={busy === `${a.id}:approved` || busy === `${a.id}:rejected`}
                            onClick={() => handleRespondApproval(a.id, "approved")}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-orange-600 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-orange-700 disabled:opacity-50"
                          >
                            {busy === `${a.id}:approved` ? (
                              <>
                                <Loader2 size={14} className="animate-spin" />
                                <span>{topUpNeeded > 0 ? "Preparing Payment..." : "Approving..."}</span>
                              </>
                            ) : (
                              <span>{topUpNeeded > 0 ? `Approve & Pay ${naira(topUpNeeded)}` : "Yes, Approve"}</span>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={busy === `${a.id}:approved` || busy === `${a.id}:rejected`}
                            onClick={() => handleRespondApproval(a.id, "rejected")}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 px-3.5 py-2.5 text-xs font-bold text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200"
                          >
                            {busy === `${a.id}:rejected` ? (
                              <>
                                <Loader2 size={14} className="animate-spin" />
                                <span>Rejecting...</span>
                              </>
                            ) : (
                              <span>{willCancelOrder ? "Reject & Full Refund" : "Reject & Skip Item"}</span>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </section>
            )}

            {/* Sender Pickup Code (Send) */}
            {showSendPickupSection && (
              <section className="rounded-2xl border border-orange-200 bg-orange-50/70 p-4 shadow-xs dark:border-orange-500/30 dark:bg-orange-500/10">
                <div className="flex items-center gap-2">
                  <KeyRound size={17} className="text-orange-600" />
                  <h2 className="text-sm font-extrabold text-zinc-900 dark:text-white">Sender Pickup Verification Code</h2>
                </div>
                <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">
                  Share this 6-digit code with the assigned Samka rider only when handing over your parcel.
                </p>
                {pickupCode?.code ? (
                  <div className="mt-3 flex items-center justify-between rounded-xl bg-white p-3.5 shadow-xs dark:bg-zinc-900">
                    <div>
                      <p className="text-2xl font-black tracking-[0.28em] text-zinc-900 dark:text-white">{pickupCode.code}</p>
                      {pickupCode.expiresAt && (
                        <p className="text-[11px] text-zinc-500">Expires {new Date(pickupCode.expiresAt).toLocaleTimeString()}</p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => copyText(pickupCode.code)}
                        className="grid h-9 w-9 place-items-center rounded-xl bg-orange-50 text-orange-600 dark:bg-zinc-800"
                      >
                        <Copy size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={fetchSendPickupCode}
                        disabled={busy === "pickup-code"}
                        className="rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-bold dark:border-zinc-700"
                      >
                        Refresh
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busy === "pickup-code"}
                    onClick={fetchSendPickupCode}
                    className="mt-3 inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-orange-700"
                  >
                    {busy === "pickup-code" ? <Loader2 size={14} className="animate-spin" /> : null}
                    Show Pickup Code
                  </button>
                )}
              </section>
            )}

            {/* Shopping Items / Parcel Route Card */}
            {type === "shop" ? (() => {
              const rejectedItemsList = (order.items || []).filter(
                (item) =>
                  item.productSnapshot?.customerRejected === true ||
                  (order.approvals || []).some((a) => a.shoppingOrderItemId === item.id && a.customerDecision === "rejected")
              );
              const rejectedIds = new Set(rejectedItemsList.map((it) => it.id));
              return (
                <section className="rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
                  <div className="flex items-center gap-2">
                    <ShoppingBag size={16} className="text-orange-600" />
                    <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
                      Order Items ({order.items?.length || 0})
                    </h2>
                  </div>

                  {rejectedItemsList.length > 0 && !isCancelled && (
                    <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                      <p className="font-bold">Skipped Item Refund Notice</p>
                      <p className="mt-0.5">
                        You rejected <strong>{rejectedItemsList.map((i) => i.itemName).join(", ")}</strong>. Your shopper will skip {rejectedItemsList.length === 1 ? "it" : "them"} and purchase your remaining items, and the money for the skipped item{rejectedItemsList.length === 1 ? "" : "s"} will be automatically refunded to your MelaChow Wallet once shopping is complete.
                      </p>
                    </div>
                  )}

                  <div className="mt-3 divide-y divide-zinc-100 dark:divide-zinc-800">
                    {(order.items || []).map((item) => {
                      const isRejected = rejectedIds.has(item.id);
                      const qty = safeQty(item.purchasedQuantity ?? item.requestedQuantity);
                      const estTotal = isRejected
                        ? 0
                        : item.actualTotal != null
                          ? Number(item.actualTotal)
                          : item.estimatedUnitPrice != null
                            ? Number(item.estimatedUnitPrice) * (qty || 1)
                            : null;
                      return (
                        <div key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-xs first:pt-0 last:pb-0">
                          <div className="min-w-0">
                            <p className={`font-bold ${isRejected ? "text-zinc-400 line-through" : "text-zinc-900 dark:text-white"}`}>
                              {safeQty(item.requestedQuantity)}× {item.itemName}
                              {item.itemType === "CUSTOM_REQUEST" && (
                                <span className="ml-1.5 rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-bold text-orange-700 dark:bg-orange-500/15 dark:text-orange-300">
                                  Custom
                                </span>
                              )}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                              {isRejected ? (
                                <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                                  Rejected by you · Skipped (Refunded to wallet)
                                </span>
                              ) : (
                                <span className="text-[11px] capitalize text-zinc-500 dark:text-zinc-400">
                                  {formatStatus(item.availabilityStatus || "available")}
                                </span>
                              )}
                            </div>
                          </div>
                          <span className={`shrink-0 font-bold tabular-nums ${isRejected ? "text-zinc-400" : "text-zinc-900 dark:text-white"}`}>
                            {estTotal != null ? naira(estTotal) : "Custom"}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })() : (
              <section className="space-y-3 rounded-2xl border border-zinc-200/90 bg-white p-5 text-xs shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex items-center gap-2">
                  <Package size={16} className="text-orange-600" />
                  <h2 className="text-sm font-bold text-zinc-900 dark:text-white">Parcel &amp; Route Details</h2>
                </div>
                <div className="flex items-start gap-2.5">
                  <MapPin size={15} className="mt-0.5 shrink-0 text-orange-600" />
                  <div>
                    <p className="font-bold text-zinc-900 dark:text-white">Pickup: {order.pickupAddress?.address}</p>
                    <p className="text-zinc-500 dark:text-zinc-400">
                      {order.senderName} · {order.senderPhone}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Truck size={15} className="mt-0.5 shrink-0 text-emerald-600" />
                  <div>
                    <p className="font-bold text-zinc-900 dark:text-white">Delivery: {order.destinationAddress?.address}</p>
                    <p className="text-zinc-500 dark:text-zinc-400">
                      {order.recipientName} · {order.recipientPhone}
                    </p>
                  </div>
                </div>
                <div className="rounded-xl bg-zinc-50 p-3 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  <strong>Parcel:</strong> {order.parcelDescription} ({order.parcelSize}, {(Number(order.weightGrams || 0) / 1000).toFixed(1)} kg)
                </div>
              </section>
            )}

            {/* Payment Summary Card */}
            <section className="rounded-2xl border border-zinc-200/90 bg-white p-5 text-xs shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="text-sm font-bold text-zinc-900 dark:text-white">Payment Summary</h2>
              <div className="mt-3 space-y-2">
                {type === "shop" ? (
                  <>
                    <div className="flex justify-between text-zinc-600 dark:text-zinc-300">
                      <span>Items Budget</span>
                      <span className="font-bold text-zinc-900 dark:text-white tabular-nums">{naira(order.authorisedShoppingBudget)}</span>
                    </div>
                    {Number(order.actualPurchaseAmount || 0) > 0 && (
                      <div className="flex justify-between text-zinc-600 dark:text-zinc-300">
                        <span>Actual Purchase Amount</span>
                        <span className="font-bold text-zinc-900 dark:text-white tabular-nums">{naira(order.actualPurchaseAmount)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-zinc-600 dark:text-zinc-300">
                      <span>Shopping Service Fee</span>
                      <span className="font-bold text-zinc-900 dark:text-white tabular-nums">{naira(order.serviceFee)}</span>
                    </div>
                    <div className="flex justify-between text-zinc-600 dark:text-zinc-300">
                      <span>Delivery Fee</span>
                      <span className="font-bold text-zinc-900 dark:text-white tabular-nums">{naira(order.deliveryFee)}</span>
                    </div>
                    <div className="flex justify-between border-t border-zinc-200 pt-2.5 text-sm font-extrabold dark:border-zinc-800">
                      <span>{order.paymentStatus === "paid" ? "Total Paid" : "Total Payable"}</span>
                      <span className="text-orange-600 tabular-nums">
                        {naira(
                          order.paymentStatus === "paid"
                            ? order.totalPaid
                            : Number(order.authorisedShoppingBudget || 0) + Number(order.serviceFee || 0) + Number(order.deliveryFee || 0)
                        )}
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex justify-between text-zinc-600 dark:text-zinc-300">
                      <span>Delivery Fee</span>
                      <span className="font-bold text-zinc-900 dark:text-white tabular-nums">{naira(order.deliveryFee)}</span>
                    </div>
                    <div className="flex justify-between text-zinc-600 dark:text-zinc-300">
                      <span>Service Fee</span>
                      <span className="font-bold text-zinc-900 dark:text-white tabular-nums">{naira(order.serviceFee)}</span>
                    </div>
                    <div className="flex justify-between border-t border-zinc-200 pt-2.5 text-sm font-extrabold dark:border-zinc-800">
                      <span>Total</span>
                      <span className="text-orange-600 tabular-nums">{naira(order.quotedTotal)}</span>
                    </div>
                  </>
                )}
              </div>
              {Number(order.amountRefunded || 0) > 0 && (
                <div className="mt-3 flex justify-between rounded-xl bg-emerald-50 px-3 py-2 font-bold text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
                  <span>Refunded to Wallet</span>
                  <span className="tabular-nums">{naira(order.amountRefunded)}</span>
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {/* Cancel Order Confirmation Modal */}
      {cancelModal && (
        <div className="fixed inset-0 z-[10005] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-sm rounded-3xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <h3 className="text-base font-extrabold text-zinc-900 dark:text-white">Cancel this order?</h3>
            <p className="mt-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              Any unspent paid funds (excluding verified receipt purchases already made) will be refunded automatically to your MelaChow wallet.
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setCancelModal(false)}
                className="flex-1 rounded-full border border-zinc-200 py-2.5 text-xs font-bold text-zinc-700 dark:border-zinc-700 dark:text-zinc-200"
              >
                Keep Order
              </button>
              <button
                type="button"
                disabled={busy === "cancel"}
                onClick={confirmCancel}
                className="flex-1 rounded-full bg-rose-600 py-2.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {busy === "cancel" ? "Cancelling..." : "Confirm Cancel"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
