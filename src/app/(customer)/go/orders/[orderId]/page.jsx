"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  Loader2,
  MapPin,
  RefreshCw,
  X,
} from "lucide-react";
import { goApi } from "@/lib/api/go";

const naira = (kobo) => `₦${Math.round(Number(kobo || 0) / 100).toLocaleString()}`;
const formatStatus = (status = "") => String(status).replaceAll("_", " ");

const SHOP_STEPS = [
  { key: "confirmed", label: "Payment confirmed" },
  { key: "assigned", label: "Agent assigned" },
  { key: "shopping", label: "Shopping in progress" },
  { key: "awaiting_customer_approval", label: "Customer approval" },
  { key: "shopping_complete", label: "Shopping completed" },
  { key: "rider_assigned", label: "Rider assigned" },
  { key: "picked_up", label: "Picked up" },
  { key: "in_transit", label: "On the way" },
  { key: "delivered", label: "Delivered" },
];

const SEND_STEPS = [
  { key: "confirmed", label: "Payment confirmed" },
  { key: "rider_assigned", label: "Rider assigned" },
  { key: "picked_up", label: "Parcel picked up" },
  { key: "in_transit", label: "On the way" },
  { key: "delivered", label: "Delivered" },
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

  const handleRespondApproval = async (approvalId, decision) => {
    setBusy(approvalId);
    setError("");
    try {
      const result = await goApi.respondApproval(approvalId, decision);
      if (result.paymentRequired && result.payment?.authorizationUrl) {
        window.location.href = result.payment.authorizationUrl;
        return;
      }
      setNotice(decision === "approved" ? "Change approved." : "Change rejected.");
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
      setError(err.response?.data?.message || "Could not fetch parcel pickup code.");
    } finally {
      setBusy("");
    }
  };

  const confirmCancel = async () => {
    setBusy("cancel");
    setError("");
    try {
      const res = type === "send" ? await goApi.cancelSendOrder(orderId) : await goApi.cancelShopOrder(orderId);
      setCancelModal(false);
      setNotice(res.refund?.amountKobo ? `Order cancelled. ${naira(res.refund.amountKobo)} refunded to your wallet.` : "Order cancelled.");
      await load();
    } catch (err) {
      setError(err.response?.data?.message || "Order could not be cancelled.");
    } finally {
      setBusy("");
    }
  };

  const copyText = (val) => {
    try {
      navigator.clipboard.writeText(String(val));
      setNotice("Code copied to clipboard.");
    } catch {}
  };

  const steps = type === "send" ? SEND_STEPS : SHOP_STEPS;
  const currentIdx = order ? steps.findIndex((s) => s.key === order.status) : -1;
  const canCancel = order && (
    type === "shop"
      ? ["pending_payment", "confirmed", "assigned", "shopping", "awaiting_customer_approval", "shopping_complete"].includes(order.status)
      : ["pending_payment", "confirmed"].includes(order.status)
  );
  const showDeliveryCodeSection = order && order.paymentStatus === "paid" && ["rider_assigned", "picked_up", "in_transit"].includes(order.status);
  const showSendPickupSection = type === "send" && order && order.paymentStatus === "paid" && order.status === "rider_assigned" && !order.pickupVerifiedAt;

  return (
    <main className="min-h-screen bg-[#FFFDFB] pb-28 text-[#4A1E0A] dark:bg-zinc-950 dark:text-zinc-100">
      <header className="sticky top-0 z-20 border-b border-[#FFE5D0] bg-white/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
        <div className="mx-auto flex max-w-xl items-center justify-between px-3 py-2.5">
          <div className="flex items-center gap-2.5">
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
              className="grid h-8 w-8 place-items-center rounded-full bg-[#FFF3E8] text-[#4A1E0A] dark:bg-zinc-800 dark:text-zinc-100"
            >
              <ArrowLeft size={16} />
            </button>
            <div>
              <p className="text-[10px] font-bold uppercase text-[#FF6B00]">MelaChow Go · {type}</p>
              <h1 className="text-sm font-extrabold leading-tight">
                {order?.orderReference || "Order Details"}
              </h1>
            </div>
          </div>
          <button type="button" onClick={load} className="grid h-8 w-8 place-items-center rounded-full bg-[#FFF3E8] text-[#4A1E0A] dark:bg-zinc-800 dark:text-zinc-100" aria-label="Refresh order">
            <RefreshCw size={15} />
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-xl space-y-3 px-3 pt-3">
        {notice && (
          <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice("")}><X size={14} /></button>
          </div>
        )}
        {error && (
          <div className="flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
            <span>{error}</span>
            <button type="button" onClick={() => setError("")}><X size={14} /></button>
          </div>
        )}

        {!order ? (
          <div className="rounded-3xl border border-[#FFE5D0] bg-white p-8 text-center text-sm font-semibold text-[#6B4423] dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
            Loading order details...
          </div>
        ) : (
          <>
            <section className="rounded-[22px] border border-[#FFE5D0] bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase text-[#6B4423] dark:text-zinc-400">Current Status</p>
                  <p className="text-lg font-extrabold capitalize">{formatStatus(order.status)}</p>
                </div>
                <span className="rounded-full bg-[#FFF3E8] px-3 py-1 text-xs font-extrabold capitalize text-[#FF6B00] dark:bg-orange-950/50">
                  Payment: {formatStatus(order.paymentStatus)}
                </span>
              </div>

              {EXCEPTION_STATUSES.has(order.status) ? (
                <div className="mt-3 flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
                  <AlertTriangle size={16} className="shrink-0" />
                  <span>
                    {order.status === "pending_payment"
                      ? "Payment has not been completed yet."
                      : `This order is currently in "${formatStatus(order.status)}" state.`}
                  </span>
                </div>
              ) : (
                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {steps.map((stepItem, idx) => {
                    const completed = currentIdx >= 0 && idx < currentIdx;
                    const active = idx === currentIdx;
                    return (
                      <div
                        key={stepItem.key}
                        className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold ${
                          active
                            ? "border-[#FF6B00] bg-[#FFF3E8] text-[#FF6B00] dark:bg-orange-950/50"
                            : completed
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                              : "border-[#F3ECE6] bg-[#FAF8F6] text-[#6B4423]/55 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-500"
                        }`}
                      >
                        <CheckCircle2 size={14} className="shrink-0" />
                        <span className="truncate">{stepItem.label}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {type === "shop" && (order.approvals || []).some((a) => a.customerDecision === "pending") && (
              <section className="space-y-3 rounded-[22px] border-2 border-[#FFA500] bg-[#FFF8EB] p-4 shadow-sm dark:border-amber-700 dark:bg-amber-950/30">
                <div className="flex items-center gap-2">
                  <AlertTriangle size={18} className="text-[#FF6B00]" />
                  <h2 className="text-sm font-extrabold">Action Required: Approve Shopping Changes</h2>
                </div>
                {(order.approvals || []).filter((a) => a.customerDecision === "pending").map((a) => {
                  const prevTotal = Number(a.previousValue?.actualTotalKobo || 0);
                  const nextTotal = Number(a.proposedValue?.actualTotalKobo || 0);
                  const delta = nextTotal - prevTotal;
                  const currentItemsTotal = (order.items || []).reduce((sum, item) => sum + (item.id === a.shoppingOrderItemId ? nextTotal : Number(item.actualTotal || 0)), 0);
                  const topUpNeeded = Math.max(0, currentItemsTotal - Number(order.authorisedShoppingBudget || 0));
                  return (
                    <div key={a.id} className="rounded-2xl border border-[#FFE3CC] bg-white p-3.5 text-xs dark:border-zinc-800 dark:bg-zinc-900">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-[#FFF3E8] px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-[#FF6B00] dark:bg-orange-950/50">
                          {formatStatus(a.approvalType)}
                        </span>
                        {a.expiryAt && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#6B4423]/75 dark:text-zinc-400">
                            <Clock size={12} /> Expires {new Date(a.expiryAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </span>
                        )}
                      </div>
                      <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                        <div className="rounded-xl bg-[#FAF8F6] p-2.5 dark:bg-zinc-800">
                          <p className="text-[10px] font-bold uppercase opacity-70">Original</p>
                          <p className="font-extrabold">{a.previousValue?.itemName}</p>
                          <p className="opacity-80">Qty {a.previousValue?.purchasedQuantity} · Unit {naira(a.previousValue?.actualUnitPriceKobo)}</p>
                        </div>
                        <div className="rounded-xl bg-[#FFF3E8] p-2.5 dark:bg-orange-950/40">
                          <p className="text-[10px] font-bold uppercase text-[#FF6B00]">Proposed</p>
                          <p className="font-extrabold">{a.proposedValue?.itemName}</p>
                          <p className="opacity-80">Qty {a.proposedValue?.purchasedQuantity} · Unit {naira(a.proposedValue?.actualUnitPriceKobo)} (Total {naira(nextTotal)})</p>
                        </div>
                      </div>
                      <p className="mt-2 font-bold">
                        Financial impact: {delta >= 0 ? `+${naira(delta)}` : `-${naira(Math.abs(delta))}`}
                      </p>
                      {topUpNeeded > 0 && (
                        <p className="mt-1 rounded-xl bg-amber-50 px-2.5 py-1.5 font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                          Approving this change requires an additional top-up payment of {naira(topUpNeeded)} via Paystack.
                        </p>
                      )}
                      <div className="mt-3 flex gap-2">
                        <button type="button" disabled={busy === a.id} onClick={() => handleRespondApproval(a.id, "approved")} className="flex-1 rounded-full bg-[#FF6B00] py-2.5 text-xs font-extrabold text-white disabled:opacity-50">
                          {topUpNeeded > 0 ? `Approve & Pay ${naira(topUpNeeded)}` : "Approve Change"}
                        </button>
                        <button type="button" disabled={busy === a.id} onClick={() => handleRespondApproval(a.id, "rejected")} className="rounded-full border border-[#FFD6B5] px-4 py-2.5 text-xs font-extrabold dark:border-zinc-700">
                          Reject
                        </button>
                      </div>
                    </div>
                  );
                })}
              </section>
            )}

            {showSendPickupSection && (
              <section className="rounded-[22px] border border-[#FFD6B5] bg-[#FFF8F2] p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex items-center gap-2">
                  <KeyRound size={18} className="text-[#FF6B00]" />
                  <h2 className="text-sm font-extrabold">Sender Pickup Verification Code</h2>
                </div>
                <p className="mt-1 text-xs text-[#6B4423] dark:text-zinc-300">
                  Share this 6-digit code with the assigned Samka rider only when handing over your parcel.
                </p>
                {pickupCode?.code ? (
                  <div className="mt-3 flex items-center justify-between rounded-2xl bg-white p-3.5 shadow-sm dark:bg-zinc-800">
                    <div>
                      <p className="text-2xl font-black tracking-[0.28em]">{pickupCode.code}</p>
                      {pickupCode.expiresAt && <p className="text-[11px] opacity-75">Expires {new Date(pickupCode.expiresAt).toLocaleTimeString()}</p>}
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => copyText(pickupCode.code)} className="grid h-9 w-9 place-items-center rounded-full bg-[#FFF3E8] text-[#FF6B00] dark:bg-zinc-700">
                        <Copy size={15} />
                      </button>
                      <button type="button" onClick={fetchSendPickupCode} disabled={busy === "pickup-code"} className="rounded-full border border-[#FFD6B5] px-3 py-1.5 text-xs font-bold dark:border-zinc-700">
                        Refresh
                      </button>
                    </div>
                  </div>
                ) : (
                  <button type="button" disabled={busy === "pickup-code"} onClick={fetchSendPickupCode} className="mt-3 inline-flex items-center gap-2 rounded-full bg-[#4A1E0A] px-5 py-2.5 text-xs font-extrabold text-white dark:bg-[#FF6B00]">
                    {busy === "pickup-code" ? <Loader2 size={14} className="animate-spin" /> : null}
                    Show Pickup Code
                  </button>
                )}
              </section>
            )}

            {showDeliveryCodeSection && (
              <section className="rounded-[22px] border border-emerald-200 bg-emerald-50/70 p-4 shadow-sm dark:border-emerald-900 dark:bg-emerald-950/30">
                <div className="flex items-center gap-2">
                  <KeyRound size={18} className="text-emerald-700 dark:text-emerald-400" />
                  <h2 className="text-sm font-extrabold text-emerald-950 dark:text-emerald-200">Delivery Confirmation Code</h2>
                </div>
                <p className="mt-1 text-xs text-emerald-900/80 dark:text-emerald-300/80">
                  Give this 6-digit code to the rider only after you have received your package.
                </p>
                {deliveryCode?.code ? (
                  <div className="mt-3 flex items-center justify-between rounded-2xl bg-white p-3.5 shadow-sm dark:bg-zinc-900">
                    <div>
                      <p className="text-2xl font-black tracking-[0.28em]">{deliveryCode.code}</p>
                      {deliveryCode.expiresAt && <p className="text-[11px] opacity-75">Expires {new Date(deliveryCode.expiresAt).toLocaleTimeString()}</p>}
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => copyText(deliveryCode.code)} className="grid h-9 w-9 place-items-center rounded-full bg-emerald-50 text-emerald-700 dark:bg-zinc-800">
                        <Copy size={15} />
                      </button>
                      <button type="button" onClick={fetchDeliveryCode} disabled={busy === "delivery-code"} className="rounded-full border border-emerald-200 px-3 py-1.5 text-xs font-bold text-emerald-800 dark:border-emerald-800 dark:text-emerald-300">
                        Refresh
                      </button>
                    </div>
                  </div>
                ) : (
                  <button type="button" disabled={busy === "delivery-code"} onClick={fetchDeliveryCode} className="mt-3 inline-flex items-center gap-2 rounded-full bg-emerald-700 px-5 py-2.5 text-xs font-extrabold text-white">
                    {busy === "delivery-code" ? <Loader2 size={14} className="animate-spin" /> : null}
                    Show Delivery Code
                  </button>
                )}
              </section>
            )}

            {type === "shop" ? (
              <section className="rounded-[22px] border border-[#FFE5D0] bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
                <h2 className="text-sm font-extrabold">Shopping Items ({order.items?.length || 0})</h2>
                <div className="mt-3 divide-y divide-[#FFF3E8] dark:divide-zinc-800">
                  {(order.items || []).map((item) => (
                    <div key={item.id} className="flex items-center justify-between py-2.5 text-xs">
                      <div>
                        <p className="font-extrabold">
                          {item.itemName}
                          {item.itemType === "CUSTOM_REQUEST" && (
                            <span className="ml-1.5 rounded-full bg-[#FFF3E8] px-2 py-0.5 text-[10px] font-bold text-[#FF6B00] dark:bg-orange-950/60">Custom</span>
                          )}
                        </p>
                        <p className="opacity-75">Qty {item.purchasedQuantity ?? item.requestedQuantity} · {item.availabilityStatus}</p>
                      </div>
                      <span className="font-extrabold">
                        {item.actualTotal != null ? naira(item.actualTotal) : item.estimatedUnitPrice != null ? `Est. ${naira(Number(item.estimatedUnitPrice) * Number(item.requestedQuantity || 1))}` : "Custom"}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            ) : (
              <section className="space-y-2.5 rounded-[22px] border border-[#FFE5D0] bg-white p-4 text-xs shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
                <h2 className="text-sm font-extrabold">Parcel &amp; Route Details</h2>
                <div className="flex items-start gap-2">
                  <MapPin size={15} className="mt-0.5 shrink-0 text-[#FF6B00]" />
                  <div>
                    <p className="font-bold">Pickup: {order.pickupAddress?.address}</p>
                    <p className="opacity-75">{order.senderName} · {order.senderPhone}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <MapPin size={15} className="mt-0.5 shrink-0 text-red-600" />
                  <div>
                    <p className="font-bold">Delivery: {order.destinationAddress?.address}</p>
                    <p className="opacity-75">{order.recipientName} · {order.recipientPhone}</p>
                  </div>
                </div>
                <p className="rounded-xl bg-[#FFF8F2] p-2.5 dark:bg-zinc-800">
                  <strong>Parcel:</strong> {order.parcelDescription} ({order.parcelSize}, {(Number(order.weightGrams || 0) / 1000).toFixed(1)} kg)
                </p>
              </section>
            )}

            <section className="space-y-1.5 rounded-[22px] border border-[#FFE5D0] bg-white p-4 text-xs shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="mb-2 text-sm font-extrabold">Payment Summary</h2>
              {type === "shop" ? (
                <>
                  <div className="flex justify-between"><span className="opacity-75">Authorised Shopping Budget</span><span className="font-bold">{naira(order.authorisedShoppingBudget)}</span></div>
                  {Number(order.actualPurchaseAmount || 0) > 0 && (
                    <div className="flex justify-between"><span className="opacity-75">Actual Purchase Amount</span><span className="font-bold">{naira(order.actualPurchaseAmount)}</span></div>
                  )}
                  <div className="flex justify-between"><span className="opacity-75">Service Fee</span><span className="font-bold">{naira(order.serviceFee)}</span></div>
                  <div className="flex justify-between"><span className="opacity-75">Delivery Fee</span><span className="font-bold">{naira(order.deliveryFee)}</span></div>
                  <div className="flex justify-between border-t border-[#FFF3E8] pt-2 text-sm font-extrabold dark:border-zinc-800"><span>Total Paid</span><span className="text-[#FF6B00]">{naira(order.totalPaid)}</span></div>
                </>
              ) : (
                <>
                  <div className="flex justify-between"><span className="opacity-75">Delivery Fee</span><span className="font-bold">{naira(order.deliveryFee)}</span></div>
                  <div className="flex justify-between"><span className="opacity-75">Service Fee</span><span className="font-bold">{naira(order.serviceFee)}</span></div>
                  <div className="flex justify-between border-t border-[#FFF3E8] pt-2 text-sm font-extrabold dark:border-zinc-800"><span>Total</span><span className="text-[#FF6B00]">{naira(order.quotedTotal)}</span></div>
                </>
              )}
              {Number(order.amountRefunded || 0) > 0 && (
                <div className="flex justify-between rounded-xl bg-emerald-50 px-3 py-2 font-extrabold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                  <span>Refunded to Wallet</span>
                  <span>{naira(order.amountRefunded)}</span>
                </div>
              )}
            </section>

            {canCancel && (
              <button type="button" onClick={() => setCancelModal(true)} className="w-full rounded-full border border-red-200 bg-red-50 py-3 text-xs font-extrabold text-red-700 transition hover:bg-red-100 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                Cancel Go Order
              </button>
            )}
          </>
        )}
      </div>

      {cancelModal && (
        <div className="fixed inset-0 z-[999] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white p-5 dark:bg-zinc-900">
            <h3 className="text-base font-extrabold">Cancel this order?</h3>
            <p className="mt-2 text-xs leading-relaxed opacity-80">
              Any unspent paid funds (excluding verified receipt purchases already made) will be refunded automatically to your MelaChow wallet.
            </p>
            <div className="mt-5 flex gap-2.5">
              <button type="button" onClick={() => setCancelModal(false)} className="flex-1 rounded-full border border-[#FFD6B5] py-2.5 text-xs font-extrabold dark:border-zinc-700">
                Keep Order
              </button>
              <button type="button" disabled={busy === "cancel"} onClick={confirmCancel} className="flex-1 rounded-full bg-red-600 py-2.5 text-xs font-extrabold text-white disabled:opacity-50">
                {busy === "cancel" ? "Cancelling..." : "Confirm Cancel"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
