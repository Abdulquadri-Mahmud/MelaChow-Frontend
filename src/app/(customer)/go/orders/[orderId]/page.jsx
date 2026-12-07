"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import {
  AlertTriangle,
  ArrowLeft,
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
  Truck,
  X,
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
  { key: "confirmed", label: "Payment Confirmed", subtitle: "Your order has been received" },
  { key: "assigned", label: "Shopper Assigned", subtitle: "A personal shopper has accepted your order" },
  { key: "shopping", label: "Shopping in Progress", subtitle: "Selecting your items at the hub" },
  { key: "awaiting_customer_approval", label: "Approval Check", subtitle: "Reviewing any item updates" },
  { key: "shopping_complete", label: "Shopping Complete", subtitle: "Items packed and ready for rider" },
  { key: "rider_assigned", label: "Rider Assigned", subtitle: "A Samka rider is heading for pickup" },
  { key: "picked_up", label: "Picked Up", subtitle: "Rider has collected your items" },
  { key: "in_transit", label: "Out for Delivery", subtitle: "On the way to your delivery address" },
  { key: "delivered", label: "Delivered", subtitle: "Order completed" },
];

const SEND_STEPS = [
  { key: "confirmed", label: "Payment Confirmed", subtitle: "Parcel request confirmed" },
  { key: "rider_assigned", label: "Rider Assigned", subtitle: "Rider heading to pickup point" },
  { key: "picked_up", label: "Parcel Picked Up", subtitle: "Rider verified pickup code" },
  { key: "in_transit", label: "Out for Delivery", subtitle: "On the way to recipient" },
  { key: "delivered", label: "Delivered", subtitle: "Parcel delivered safely" },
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
  const [deliveryCode, setDeliveryCode] = useState(null);
  const [pickupCode, setPickupCode] = useState(null);
  const [busy, setBusy] = useState("");
  const [cancelModal, setCancelModal] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!orderId) return;
    try {
      const res = type === "send" ? await goApi.sendOrder(orderId) : await goApi.shopOrder(orderId);
      setOrder(res.order);
      setError("");
    } catch (err) {
      setError(err.response?.data?.message || "Could not load this Go order.");
    }
  }, [orderId, type]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 15000);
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
    setBusy(approvalId);
    setError("");
    try {
      const result = await goApi.respondApproval(approvalId, decision);
      if (result.paymentRequired && result.payment?.authorizationUrl) {
        window.location.href = result.payment.authorizationUrl;
        return;
      }
      const msg = decision === "approved" ? "Change approved." : "Change rejected.";
      setNotice(msg);
      toast.success(msg);
      await load();
    } catch (err) {
      setError(err.response?.data?.message || "Could not submit your decision.");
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

  const copyText = async (value) => {
    try {
      await navigator.clipboard.writeText(String(value));
      toast.success("Code copied to clipboard.");
    } catch {}
  };

  const steps = type === "send" ? SEND_STEPS : SHOP_STEPS;
  const currentIdx = order ? steps.findIndex((s) => s.key === order.status) : -1;
  const isDelivered = order?.status === "delivered";
  const isCancelled = ["cancelled", "failed", "refunded"].includes(order?.status);
  const canCancel =
    order &&
    (type === "shop"
      ? ["pending_payment", "confirmed", "assigned", "shopping", "awaiting_customer_approval", "shopping_complete"].includes(order.status)
      : ["pending_payment", "confirmed"].includes(order.status));
  const showDeliveryCodeSection =
    order && order.paymentStatus === "paid" && ["rider_assigned", "picked_up", "in_transit"].includes(order.status);
  const showSendPickupSection =
    type === "send" && order && order.paymentStatus === "paid" && order.status === "rider_assigned" && !order.pickupVerifiedAt;

  return (
    <main className="min-h-screen bg-zinc-50 pb-28 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      {/* Sticky Header matching Food Track Order */}
      <header className="sticky top-0 z-20 border-b border-zinc-200/80 bg-white/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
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
              className="grid h-9 w-9 place-items-center rounded-full bg-zinc-100 text-zinc-900 transition hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-100"
            >
              <ArrowLeft size={17} />
            </button>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-orange-600">
                MelaChow Go · {type === "send" ? "Send Parcel" : "Shop"}
              </p>
              <h1 className="text-sm font-extrabold leading-tight text-zinc-900 dark:text-white">
                {order?.orderReference || "Track Order"}
              </h1>
            </div>
          </div>
          <button
            type="button"
            onClick={load}
            aria-label="Refresh order"
            className="grid h-9 w-9 place-items-center rounded-full border border-zinc-200 bg-white text-zinc-700 transition hover:border-orange-400 hover:text-orange-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <RefreshCw size={15} />
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-2xl space-y-4 px-4 pt-4">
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
          <div className="space-y-3">
            <div className="h-40 animate-pulse rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900" />
            <div className="h-32 animate-pulse rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900" />
            <div className="h-32 animate-pulse rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900" />
          </div>
        ) : (
          <>
            {/* Live Order Status Hero Card (matching TrackOrder.jsx) */}
            <section className="rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                        isDelivered
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                          : isCancelled
                            ? "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                            : "bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isDelivered ? "bg-emerald-500" : isCancelled ? "bg-rose-500" : "animate-pulse bg-orange-500"
                        }`}
                      />
                      {isDelivered ? "Delivery confirmed" : isCancelled ? "Order closed" : "Live updates enabled"}
                    </span>
                  </div>
                  <h2 className="mt-2 text-xl font-extrabold capitalize tracking-tight text-zinc-900 dark:text-white">
                    {formatStatus(order.status)}
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    Placed {order.createdAt ? new Date(order.createdAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" }) : ""}
                  </p>
                </div>
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-bold capitalize ${
                    order.paymentStatus === "paid"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
                      : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
                  }`}
                >
                  Payment: {formatStatus(order.paymentStatus)}
                </span>
              </div>

              {/* Awaiting Paystack Verification Card (exact match to Food TrackOrder.jsx) */}
              {order.paymentStatus !== "paid" && !isCancelled && (
                <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 p-4 dark:border-amber-500/30 dark:bg-amber-500/10 sm:flex-row sm:items-center sm:justify-between">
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
                </div>
              )}

              {/* Vertical Progress Timeline (matching TrackOrder.jsx) */}
              {!EXCEPTION_STATUSES.has(order.status) && (
                <div className="mt-5 border-t border-zinc-100 pt-4 dark:border-zinc-800">
                  <ol className="space-y-3">
                    {steps.map((stepItem, idx) => {
                      const completed = currentIdx >= 0 && idx < currentIdx;
                      const active = idx === currentIdx;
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
                </div>
              )}
            </section>

            {/* Pending Customer Approvals (Shop) */}
            {type === "shop" && (order.approvals || []).some((a) => a.customerDecision === "pending") && (
              <section className="space-y-3 rounded-2xl border-2 border-orange-400 bg-orange-50/70 p-4 shadow-xs dark:border-orange-500/40 dark:bg-orange-500/10">
                <div className="flex items-center gap-2">
                  <AlertTriangle size={18} className="text-orange-600" />
                  <h2 className="text-sm font-extrabold text-zinc-900 dark:text-white">
                    Action Required: Approve Shopping Changes
                  </h2>
                </div>
                {(order.approvals || [])
                  .filter((a) => a.customerDecision === "pending")
                  .map((a) => {
                    const prevTotal = Number(a.previousValue?.actualTotalKobo || 0);
                    const nextTotal = Number(a.proposedValue?.actualTotalKobo || 0);
                    const delta = nextTotal - prevTotal;
                    const currentItemsTotal = (order.items || []).reduce(
                      (sum, item) => sum + (item.id === a.shoppingOrderItemId ? nextTotal : Number(item.actualTotal || 0)),
                      0
                    );
                    const topUpNeeded = Math.max(0, currentItemsTotal - Number(order.authorisedShoppingBudget || 0));
                    return (
                      <div key={a.id} className="rounded-xl border border-zinc-200 bg-white p-3.5 text-xs dark:border-zinc-800 dark:bg-zinc-900">
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-full bg-orange-50 px-2.5 py-0.5 text-[10px] font-bold uppercase text-orange-700 dark:bg-orange-500/15 dark:text-orange-300">
                            {formatStatus(a.approvalType)}
                          </span>
                          {a.expiryAt && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                              <Clock size={12} /> Expires {new Date(a.expiryAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            </span>
                          )}
                        </div>
                        <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                          <div className="rounded-xl bg-zinc-50 p-2.5 dark:bg-zinc-800">
                            <p className="text-[10px] font-bold uppercase text-zinc-400">Original</p>
                            <p className="font-bold text-zinc-900 dark:text-white">{a.previousValue?.itemName}</p>
                            <p className="text-zinc-500">
                              Qty {safeQty(a.previousValue?.purchasedQuantity)} · Unit {naira(a.previousValue?.actualUnitPriceKobo)}
                            </p>
                          </div>
                          <div className="rounded-xl bg-orange-50 p-2.5 dark:bg-orange-500/10">
                            <p className="text-[10px] font-bold uppercase text-orange-600">Proposed</p>
                            <p className="font-bold text-zinc-900 dark:text-white">{a.proposedValue?.itemName}</p>
                            <p className="text-zinc-600 dark:text-zinc-300">
                              Qty {safeQty(a.proposedValue?.purchasedQuantity)} · Unit {naira(a.proposedValue?.actualUnitPriceKobo)} (Total {naira(nextTotal)})
                            </p>
                          </div>
                        </div>
                        <p className="mt-2 font-bold text-zinc-900 dark:text-white">
                          Financial impact: {delta >= 0 ? `+${naira(delta)}` : `-${naira(Math.abs(delta))}`}
                        </p>
                        {topUpNeeded > 0 && (
                          <p className="mt-1 rounded-xl bg-amber-50 px-2.5 py-1.5 font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                            Approving this change requires an additional top-up payment of {naira(topUpNeeded)} via Paystack.
                          </p>
                        )}
                        <div className="mt-3 flex gap-2">
                          <button
                            type="button"
                            disabled={busy === a.id}
                            onClick={() => handleRespondApproval(a.id, "approved")}
                            className="flex-1 rounded-xl bg-orange-600 py-2.5 text-xs font-bold text-white hover:bg-orange-700 disabled:opacity-50"
                          >
                            {topUpNeeded > 0 ? `Approve & Pay ${naira(topUpNeeded)}` : "Approve Change"}
                          </button>
                          <button
                            type="button"
                            disabled={busy === a.id}
                            onClick={() => handleRespondApproval(a.id, "rejected")}
                            className="rounded-xl border border-zinc-200 px-4 py-2.5 text-xs font-bold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200"
                          >
                            Reject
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

            {/* Delivery Confirmation Code (OTP) Card */}
            {showDeliveryCodeSection && (
              <section className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-xs dark:border-emerald-500/30 dark:bg-emerald-500/10">
                <div className="flex items-center gap-2">
                  <KeyRound size={17} className="text-emerald-600 dark:text-emerald-400" />
                  <h2 className="text-sm font-extrabold text-zinc-900 dark:text-white">Delivery Confirmation Code</h2>
                </div>
                <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">
                  Share this 6-digit code with the rider only after you have received your package.
                </p>
                {deliveryCode?.code ? (
                  <div className="mt-3 flex items-center justify-between rounded-xl bg-white p-3.5 shadow-xs dark:bg-zinc-900">
                    <div>
                      <p className="text-2xl font-black tracking-[0.28em] text-zinc-900 dark:text-white">{deliveryCode.code}</p>
                      {deliveryCode.expiresAt && (
                        <p className="text-[11px] text-zinc-500">Expires {new Date(deliveryCode.expiresAt).toLocaleTimeString()}</p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => copyText(deliveryCode.code)}
                        className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-zinc-800"
                      >
                        <Copy size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={fetchDeliveryCode}
                        disabled={busy === "delivery-code"}
                        className="rounded-xl border border-emerald-200 px-3 py-1.5 text-xs font-bold text-emerald-700 dark:border-emerald-500/30 dark:text-emerald-300"
                      >
                        Refresh
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busy === "delivery-code"}
                    onClick={fetchDeliveryCode}
                    className="mt-3 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    {busy === "delivery-code" ? <Loader2 size={14} className="animate-spin" /> : null}
                    Show Delivery Code
                  </button>
                )}
              </section>
            )}

            {/* Shopping Items / Parcel Route Card */}
            {type === "shop" ? (
              <section className="rounded-2xl border border-zinc-200/90 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex items-center gap-2">
                  <ShoppingBag size={16} className="text-orange-600" />
                  <h2 className="text-sm font-extrabold text-zinc-900 dark:text-white">
                    Order Items ({order.items?.length || 0})
                  </h2>
                </div>
                <div className="mt-3 divide-y divide-zinc-100 dark:divide-zinc-800">
                  {(order.items || []).map((item) => {
                    const qty = safeQty(item.purchasedQuantity ?? item.requestedQuantity);
                    const estTotal =
                      item.actualTotal != null
                        ? Number(item.actualTotal)
                        : item.estimatedUnitPrice != null
                          ? Number(item.estimatedUnitPrice) * (qty || 1)
                          : null;
                    return (
                      <div key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-xs first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <p className="font-bold text-zinc-900 dark:text-white">
                            {qty}× {item.itemName}
                            {item.itemType === "CUSTOM_REQUEST" && (
                              <span className="ml-1.5 rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-bold text-orange-700 dark:bg-orange-500/15 dark:text-orange-300">
                                Custom
                              </span>
                            )}
                          </p>
                          <p className="mt-0.5 text-[11px] capitalize text-zinc-500 dark:text-zinc-400">
                            {formatStatus(item.availabilityStatus || "available")}
                          </p>
                        </div>
                        <span className="shrink-0 font-bold text-zinc-900 dark:text-white tabular-nums">
                          {estTotal != null ? naira(estTotal) : "Custom"}
                        </span>
                      </div>
                    );
                  })}
                </div>
                {order.deliveryAddress?.addressLine && (
                  <div className="mt-3 flex items-start gap-2 border-t border-zinc-100 pt-3 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
                    <MapPin size={14} className="mt-0.5 shrink-0 text-orange-600" />
                    <span>{order.deliveryAddress.addressLine}</span>
                  </div>
                )}
              </section>
            ) : (
              <section className="space-y-3 rounded-2xl border border-zinc-200/90 bg-white p-4 text-xs shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex items-center gap-2">
                  <Package size={16} className="text-orange-600" />
                  <h2 className="text-sm font-extrabold text-zinc-900 dark:text-white">Parcel &amp; Route Details</h2>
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
            <section className="rounded-2xl border border-zinc-200/90 bg-white p-4 text-xs shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="text-sm font-extrabold text-zinc-900 dark:text-white">Payment Summary</h2>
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
                    <div className="flex justify-between border-t border-dashed border-zinc-200 pt-2.5 text-sm font-extrabold dark:border-zinc-800">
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
                    <div className="flex justify-between border-t border-dashed border-zinc-200 pt-2.5 text-sm font-extrabold dark:border-zinc-800">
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

            {canCancel && (
              <button
                type="button"
                onClick={() => setCancelModal(true)}
                className="w-full rounded-2xl border border-rose-200 bg-rose-50 py-3 text-xs font-bold text-rose-700 transition hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
              >
                Cancel Go Order
              </button>
            )}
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
