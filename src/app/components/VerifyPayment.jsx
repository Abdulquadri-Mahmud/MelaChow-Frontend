"use client";

import { useRouter, useSearchParams } from "next/navigation";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { verifyPaymentV2 } from "../lib/orderService";
import { goApi } from "../../lib/api/go";
import { useCart } from "../context/CartContext";
import { ANALYTICS_EVENTS, trackEvent } from "../lib/analytics/posthog";
import { extractCoarseDeliveryArea, toNumericAmount } from "../lib/analytics/events";
import toast from "react-hot-toast";
import Header2 from "./App_Header/Header2";
import { motion } from "framer-motion";
import { Check, XCircle, Loader2, MapPin, Receipt, ArrowRight, Home, AlertTriangle, RefreshCw } from "lucide-react";

export default function VerifyPayment() {
  const searchParams = useSearchParams();
  const [status, setStatus] = useState("verifying");
  const [order, setOrder] = useState(null);
  const [goService, setGoService] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [retryMessage, setRetryMessage] = useState("");
  const [retryCount, setRetryCount] = useState(0);
  const retryTimeoutRef = useRef(null);
  const didVerify = useRef(false);
  const verifyPaymentRef = useRef(null);
  const retryCountRef = useRef(0);
  const inFlightRef = useRef(false);

  const router = useRouter();
  const queryClient = useQueryClient();
  const { clearCart } = useCart();
  const clearCartRef = useRef(clearCart);

  useEffect(() => {
    clearCartRef.current = clearCart;
  }, [clearCart]);

  const reference = searchParams.get("reference") || searchParams.get("trxref");
  const formatMoney = (value) => `₦${Number(value || 0).toLocaleString()}`;
  const promoWaivedDelivery =
    Number(order?.deliveryFee || 0) === 0 &&
    Number(order?.freeDeliveryPromo?.originalDeliveryFee || order?.vendorDeliveryPromo?.originalDeliveryFee || 0) > 0;

  const scheduleRetry = useCallback((delay = 5000) => {
    if (retryTimeoutRef.current) {
      clearTimeout(retryTimeoutRef.current);
    }

    retryTimeoutRef.current = setTimeout(() => {
      retryTimeoutRef.current = null;
      if (typeof navigator === "undefined" || navigator.onLine) verifyPaymentRef.current?.();
    }, delay);
  }, []);

  const verifyPayment = useCallback(async () => {
    if (!reference || inFlightRef.current) return;
    inFlightRef.current = true;
    if (retryTimeoutRef.current) {
      clearTimeout(retryTimeoutRef.current);
      retryTimeoutRef.current = null;
    }

    try {
      setErrorMessage("");
      setRetryMessage("");
      setStatus("verifying");

      let goResult;
      try { goResult = await goApi.verifyUnifiedPayment(reference); }
      catch (goError) {
        if (![401, 403].includes(Number(goError.response?.status))) throw goError;
        goResult = { isGo: false };
      }
      if (goResult.isGo) {
        const svc = String(goResult.service || "SHOP").toLowerCase();
        setGoService(svc);
        if (svc === "shop" && typeof window !== "undefined") {
          try { window.localStorage.removeItem("melachow-go-shop-cart-v1"); } catch {}
        }
        setOrder({ ...goResult.order, orderId: goResult.order?.id, total: Number(goResult.order?.totalPaid || goResult.order?.quotedTotal || 0) / 100, paymentStatus: goResult.order?.paymentStatus });
        setStatus("success");
        window.__melachowPaymentVerified?.(reference);
        queryClient.invalidateQueries({ queryKey: ["userWallet"] });
        return;
      }
      const res = await verifyPaymentV2(reference);
      console.log("V2 Payment Verification Response:", res);

      const paymentStatus = String(res.order?.paymentStatus || res.payment?.status || "").toLowerCase();
      const explicitlyPending = res.paymentPending || res.success === false || ["pending", "processing", "ongoing", "unpaid"].includes(paymentStatus);
      if (explicitlyPending) {
        throw Object.assign(new Error(res.message || "Paystack is still confirming this payment."), {
          paymentPending: true,
          status: 202,
          paystack: res.paystack || null,
        });
      }

      if (!res.order) {
        const msg = "Payment verified but order was not created.";
        setStatus("failed");
        trackEvent(
          ANALYTICS_EVENTS.CHECKOUT_PAYMENT_FAILED,
          {
            payment_reference: reference,
            failure_stage: "verification",
            failure_reason_category: "order_missing_after_verify",
          },
          { dedupeKey: `checkout_verify_missing_order:${reference}`, dedupeWindowMs: 5000 }
        );
        setErrorMessage(msg);
        toast.error(msg);
        return;
      }

      if (paymentStatus && !["paid", "success", "fulfilled"].includes(paymentStatus)) {
        throw Object.assign(new Error("We’re still waiting for Paystack to confirm this payment."), { paymentPending: true, status: 202 });
      }

      setOrder(res.order);
      setStatus("success");
      queryClient.invalidateQueries({ queryKey: ["userWallet"] });
      clearCartRef.current?.({ reason: "order_completed" });
      const verifiedWalletAmt = Number(res.order?.walletAmount || 0);
      const verifiedPaystackAmt = Number(res.order?.paystackAmount || 0);
      const verifiedMethod =
        verifiedWalletAmt > 0 && verifiedPaystackAmt > 0
          ? "wallet_paystack_split"
          : verifiedWalletAmt > 0
            ? "wallet"
            : "paystack";
      trackEvent(
        ANALYTICS_EVENTS.CHECKOUT_COMPLETED,
        {
          order_id: res.order?.orderId || res.order?._id,
          payment_reference: reference,
          payment_method: verifiedMethod,
          cart_subtotal: toNumericAmount(res.order?.subtotal),
          delivery_fee: toNumericAmount(res.order?.deliveryFee),
          service_fee: toNumericAmount(res.order?.serviceFee),
          total_amount: toNumericAmount(res.order?.total),
          wallet_amount: toNumericAmount(verifiedWalletAmt),
          paystack_amount: toNumericAmount(verifiedPaystackAmt),
          use_wallet: verifiedWalletAmt > 0,
          is_split_payment: verifiedWalletAmt > 0 && verifiedPaystackAmt > 0,
          ...extractCoarseDeliveryArea(res.order?.deliveryAddress),
        },
        { dedupeKey: `checkout_completed:${reference}`, dedupeWindowMs: 60000 }
      );
      retryCountRef.current = 0;
      setRetryCount(0);
      window.__melachowPaymentVerified?.(reference);
      setRetryMessage("");
      toast.success(res.message || "Payment verified successfully!");

      localStorage.setItem("has_placed_order", "true");
      sessionStorage.removeItem("pendingOrderId");

      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current);
        retryTimeoutRef.current = null;
      }
    } catch (error) {
      const online = typeof navigator === "undefined" || navigator.onLine;
      const statusCode = error.status || error.response?.status;
      const paystackStatus = String(error.paystack?.status || "").toLowerCase();
      const paymentStillSettling = error.paymentPending || ["pending", "processing", "ongoing"].includes(paystackStatus);
      const transient = !online || !statusCode || [408, 425, 429].includes(statusCode) || statusCode >= 500;
      // Older API deployments return a generic 400 for a Paystack transaction
      // that has not settled yet. Give that ambiguous response a short grace window.
      const legacyUnconfirmed = error.code === "PAYMENT_FAILED" && !paystackStatus && retryCountRef.current < 3;
      const canRetry = paymentStillSettling || transient || legacyUnconfirmed;
      const maxRetries = paymentStillSettling || transient ? 12 : 3;

      if (canRetry && retryCountRef.current < maxRetries) {
        const nextCount = retryCountRef.current + 1;
        retryCountRef.current = nextCount;
        setRetryCount(nextCount);
        const retryDelays = [1500, 2500, 3500, 5000, 8000, 10000, 12000, 15000, 15000, 20000, 20000, 30000];
        const delay = retryDelays[Math.min(nextCount - 1, retryDelays.length - 1)];

        // Keep the calm "Verifying Payment" state during the first 3 silent checks
        // (~7.5s) while Paystack finishes settling after browser return.
        if (online && nextCount <= 3) {
          setStatus("verifying");
          setRetryMessage("Confirming your payment with Paystack...");
          scheduleRetry(delay);
          return;
        }

        setStatus("retrying");
        setRetryMessage(!online
          ? "You’re offline. Verification will resume when your connection returns."
          : paymentStillSettling || legacyUnconfirmed
          ? "Paystack is still confirming your transaction. We’ll check again shortly."
          : "Verification is taking a little longer than usual. We’ll retry automatically.");
        if (online) scheduleRetry(delay);
        return;
      }

      setStatus("failed");
      window.__melachowPaymentVerified?.(reference);
      trackEvent(
        ANALYTICS_EVENTS.CHECKOUT_PAYMENT_FAILED,
        {
          payment_reference: reference,
          failure_stage: "verification",
          failure_reason_category: !online ? "offline" : error.code || "verification_failed",
          retry_count: retryCountRef.current,
        },
        { dedupeKey: `checkout_verify_failed:${reference}:${retryCountRef.current}`, dedupeWindowMs: 5000 }
      );
      const msg = !online
        ? "You’re offline. Reconnect and retry verification."
        : error.message || "Something went wrong while verifying your payment.";
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      inFlightRef.current = false;
    }
  }, [queryClient, reference, scheduleRetry]);

  const retryNow = () => {
    retryCountRef.current = 0;
    setRetryCount(0);
    verifyPaymentRef.current?.();
  };

  useEffect(() => {
    verifyPaymentRef.current = verifyPayment;
  }, [verifyPayment]);

  useEffect(() => {
    if (!reference || didVerify.current) return;
    didVerify.current = true;
    // On mobile APK, give the Android WebView network stack and Paystack
    // callback a brief 700ms settle window before firing the first verify call.
    const initialDelay = process.env.NEXT_PUBLIC_MOBILE_BUILD === "true" ? 700 : 0;
    if (initialDelay > 0) {
      scheduleRetry(initialDelay);
    } else {
      verifyPayment();
    }

    const handleOnline = () => {
      setRetryMessage("Connection restored. Retrying payment verification now...");
      setStatus("retrying");
      retryCountRef.current = 0;
      setRetryCount(0);
      scheduleRetry(250);
    };

    const handleOffline = () => {
      setRetryMessage("You are offline. We will retry automatically when your device reconnects.");
      setStatus("retrying");
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current);
      }
    };
  }, [reference, verifyPayment, scheduleRetry]);

  // Animation variants
  const containerVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.5 } }
  };

  // 1. Verifying / Retrying State
  if (status === "verifying" || status === "retrying") {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 flex flex-col transition-colors duration-300">
        <Header2 />
        <div className="flex-1 flex items-center justify-center p-4">
          <motion.div
            initial="hidden"
            animate="visible"
            variants={containerVariants}
            className="bg-white dark:bg-zinc-900 rounded-2xl p-5 max-w-xs w-full text-center shadow-lg border border-slate-100 dark:border-zinc-800"
          >
            <div className="flex justify-center mb-6">
              <div className="relative w-14 h-14 flex items-center justify-center">
                <div className="w-14 h-14 border-[3px] border-orange-100 dark:border-orange-500/15 rounded-full" />
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ repeat: Infinity, duration: 0.95, ease: "linear" }}
                  className="w-14 h-14 border-[3px] border-orange-500 rounded-full border-t-transparent border-l-transparent absolute inset-0"
                />
                <motion.span
                  animate={{ rotate: -360 }}
                  transition={{ repeat: Infinity, duration: 1.6, ease: "linear" }}
                  className="absolute inset-0 flex items-center justify-center"
                >
                  <Loader2 className="text-orange-500" size={20} />
                </motion.span>
              </div>
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-zinc-100 mb-1 font-display tracking-tight">
              {status === "retrying" ? "Still Confirming Payment" : "Verifying Payment"}
            </h2>
            <p className="text-sm text-slate-500 dark:text-zinc-400">
              {retryMessage || "Please wait while we confirm your secure transaction..."}
            </p>
            {status === "retrying" && retryCount > 0 && (
              <p className="text-xs text-slate-400 dark:text-zinc-500 mt-2">
                Check {retryCount} · automatic retry enabled
              </p>
            )}
            {status === "retrying" && (
              <button
                onClick={retryNow}
                className="mt-3 px-5 py-2.5 rounded-lg bg-slate-900 dark:bg-zinc-100 dark:text-zinc-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors"
              >
                Retry now
              </button>
            )}
          </motion.div>
        </div>
      </div>
    );
  }

  // 2. Failed State
  if (status === "failed") {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 flex flex-col transition-colors duration-300">
        <Header2 />
        <div className="flex-1 flex items-center justify-center p-4">
          <motion.div
            initial="hidden"
            animate="visible"
            variants={containerVariants}
            className="bg-white dark:bg-zinc-900 rounded-2xl p-5 max-w-sm w-full text-center shadow-lg border border-red-50 dark:border-red-500/10"
          >
            <div className="flex justify-center mb-6">
              <div className="w-12 h-12 bg-red-50 dark:bg-red-500/10 text-red-500 rounded-full flex items-center justify-center shadow-inner">
                <XCircle size={25} />
              </div>
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-zinc-100 mb-2 tracking-tight">Payment verification needs attention</h2>
            <div className="bg-red-50 dark:bg-red-500/5 p-3 rounded-lg mb-4">
              <p className="text-red-700 dark:text-red-400 font-medium text-sm">
                {errorMessage || "We couldn't verify your payment. Please try again."}
              </p>
            </div>

            <div className="flex flex-col gap-3">
              <button
                onClick={retryNow}
                className="w-full py-3 rounded-lg bg-slate-900 dark:bg-zinc-100 dark:text-zinc-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
              >
                <RefreshCw size={18} /> Retry Verification
              </button>
              <button
                onClick={() => router.push(String(reference || "").startsWith("GO_") ? "/go/orders" : "/checkout")}
                className="w-full py-3 rounded-lg bg-slate-100 dark:bg-zinc-800 dark:text-zinc-300 text-slate-700 text-sm font-semibold hover:bg-slate-200 transition-colors"
              >
                {String(reference || "").startsWith("GO_") ? "View Go Orders" : "Return to Checkout"}
              </button>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  // 3. Success State
  if (status === "success" && order) {
    if (goService) return (
      <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 flex flex-col pb-24 transition-colors duration-300">
        <Header2 title="Payment Confirmed" subtitle="MelaChow Go" />
        <div className="flex-1 flex flex-col items-center justify-center px-4 py-6">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="w-full max-w-md space-y-4"
          >
            {/* Celebration Badge */}
            <div className="text-center">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 320, damping: 20, delay: 0.1 }}
                className="mx-auto mb-3 grid h-16 w-16 place-items-center rounded-full bg-emerald-500 text-white"
              >
                <Check size={32} strokeWidth={3} />
              </motion.div>
              <h1 className="text-xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
                Payment Confirmed
              </h1>
              <p className="mt-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Your MelaChow Go {goService === "send" ? "Send" : "Shop"} request has been received.
              </p>
            </div>

            {/* Clean Mobile Receipt Card */}
            <div className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3 dark:border-zinc-800">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Order Reference</p>
                  <p className="mt-0.5 font-mono text-xs font-bold text-zinc-900 dark:text-white">
                    {order.orderReference}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Paid
                </span>
              </div>

              <div className="space-y-2.5 px-4 py-3.5 text-xs">
                <div className="flex items-center justify-between text-zinc-600 dark:text-zinc-300">
                  <span>Service</span>
                  <span className="font-bold text-zinc-900 dark:text-white">
                    MelaChow Go {goService === "send" ? "Send" : "Shop"}
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-zinc-100 pt-2.5 text-sm dark:border-zinc-800">
                  <span className="font-bold text-zinc-700 dark:text-zinc-300">Amount Paid</span>
                  <span className="text-base font-black text-zinc-900 dark:text-white tabular-nums">
                    ₦{Number(order.total || 0).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            {/* Simple Step-by-Step Guide (tailored for Go Send vs Go Shop) */}
            <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                What happens next
              </p>
              {goService === "send" ? (
                <ol className="mt-2.5 space-y-2.5 text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-zinc-900 text-[10px] font-black text-white dark:bg-white dark:text-zinc-900">
                      1
                    </span>
                    <span>
                      <strong>At Pickup:</strong> When the rider gets to you, hand over your package and give the rider your <strong>Pickup Code</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#FF6B00] text-[10px] font-black text-white">
                      2
                    </span>
                    <span>
                      <strong>At Delivery:</strong> Once the rider reaches the receiver, share your <strong>Delivery Code</strong> with the receiver so they can give it to the rider after collecting the package.
                    </span>
                  </li>
                </ol>
              ) : (
                <ol className="mt-2.5 space-y-2.5 text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-zinc-900 text-[10px] font-black text-white dark:bg-white dark:text-zinc-900">
                      1
                    </span>
                    <span>
                      <strong>Packing Your Order:</strong> Your items are being packed and handed over to a rider.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#FF6B00] text-[10px] font-black text-white">
                      2
                    </span>
                    <span>
                      <strong>At Delivery:</strong> When the rider arrives, check your package and share your <strong>Delivery Code</strong> to complete delivery.
                    </span>
                  </li>
                </ol>
              )}
            </div>

            {/* Mobile Action Buttons */}
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => router.replace(`/go/orders/${order.id}?type=${goService}`)}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#FF6B00] px-5 text-sm font-extrabold text-white transition hover:bg-[#e55f00]"
              >
                <span>Track My Order</span>
                <ArrowRight size={17} />
              </button>
              <button
                type="button"
                onClick={() => router.replace("/home")}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-full border border-zinc-200 bg-white px-5 text-xs font-bold text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
              >
                <Home size={15} />
                <span>Back to Home</span>
              </button>
            </div>
          </motion.div>
        </div>
      </div>
    );
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 flex flex-col pb-12 transition-colors duration-300">
        <Header2 />
        <div className="flex-1 flex flex-col items-center justify-center p-4">
          <motion.div
            initial="hidden"
            animate="visible"
            variants={containerVariants}
            className="w-full max-w-md"
          >
            {/* Celebration Header */}
            <div className="text-center mb-4">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", delay: 0.2 }}
                className="w-14 h-14 bg-green-500 text-white rounded-full flex items-center justify-center mx-auto mb-2 shadow-md shadow-green-500/20"
              >
                <Check size={30} strokeWidth={3} />
              </motion.div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-zinc-100 mb-1 tracking-tight">Order confirmed</h1>
              <p className="text-sm text-slate-500 dark:text-zinc-400">Thank you for your purchase.</p>
            </div>

            {/* Receipt Card */}
            <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-lg overflow-hidden border border-slate-100 dark:border-zinc-800 mb-4 relative">
              {/* Receipt Top Pattern */}
              <div className="h-1.5 bg-gradient-to-r from-orange-400 to-orange-600" />

              <div className="p-4">
                {/* Header Info */}
                <div className="flex justify-between items-start mb-3 pb-3 border-b border-slate-100 dark:border-zinc-800">
                  <div>
                    <p className="text-xs font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">Order ID</p>
                    <p className="font-mono text-sm font-bold text-slate-900 dark:text-zinc-200">#{order.orderId}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">Status</p>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-green-50 dark:bg-green-500/10 text-green-700 dark:text-green-400 text-xs font-bold rounded-full border border-green-100 dark:border-green-500/20">
                      <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
                      {["success", "paid", "fulfilled"].includes(String(order.paymentStatus).toLowerCase()) ? 'Paid' : order.paymentStatus}
                    </span>
                  </div>
                </div>

                {/* Amount */}
                <div className="text-center py-2.5 bg-slate-50 dark:bg-zinc-800/50 rounded-xl mb-4 border border-slate-100 dark:border-zinc-800">
                  <p className="text-xs font-medium text-slate-500 dark:text-zinc-400 mb-0.5">Total amount paid</p>
                  <p className="text-xl font-bold text-slate-900 dark:text-zinc-100">{formatMoney(order.total)}</p>
                </div>

                {/* Details List */}
                <div className="space-y-3">
                  {/* Delivery Info */}
                  <div className="flex gap-3">
                    <div className="w-8 h-8 rounded-full bg-orange-50 dark:bg-orange-500/10 flex items-center justify-center shrink-0 text-orange-500">
                      <MapPin size={16} />
                    </div>
                    <div>
                      <p className="font-bold text-slate-900 dark:text-zinc-200 text-sm">Delivery Address</p>
                      <p className="text-slate-500 dark:text-zinc-400 text-sm leading-relaxed">
                        {order.deliveryAddress.addressLine}
                      </p>
                      <p className="text-slate-500 dark:text-zinc-400 text-sm">
                        {order.deliveryAddress.city}, {order.deliveryAddress.state}
                      </p>
                      <p className="text-xs font-bold text-slate-400 dark:text-zinc-500 mt-1 uppercase tracking-wider">{order.deliveryAddress.label}</p>
                    </div>
                  </div>

                  {/* Payment Info */}
                  <div className="flex gap-3">
                    <div className="w-8 h-8 rounded-full bg-blue-50 dark:bg-blue-500/10 flex items-center justify-center shrink-0 text-blue-500">
                      <Receipt size={16} />
                    </div>
                    <div className="flex-1">
                      <p className="font-bold text-slate-900 dark:text-zinc-200 text-sm">Payment Details</p>
                      <div className="flex justify-between text-sm mt-1">
                        <span className="text-slate-500 dark:text-zinc-400">Subtotal</span>
                        <span className="font-medium text-slate-900 dark:text-zinc-200">{formatMoney(order.subtotal)}</span>
                      </div>
                      <div className="flex justify-between text-sm mt-0.5">
                        <span className="text-slate-500 dark:text-zinc-400">Delivery Fee</span>
                        <span className={`font-medium ${Number(order.deliveryFee || 0) === 0 ? "text-green-600 dark:text-green-400" : "text-slate-900 dark:text-zinc-200"}`}>
                          {Number(order.deliveryFee || 0) === 0 ? (promoWaivedDelivery ? "Free (promo)" : "Free") : formatMoney(order.deliveryFee)}
                        </span>
                      </div>

                      {/* Promo Rejection Note */}
                      {Number(order.deliveryFee || 0) > 0 && order.freeDeliveryPromo?.reason && (
                        <div className="mt-1 p-2 bg-amber-50 dark:bg-amber-500/5 rounded-lg border border-amber-100 dark:border-amber-500/10">
                          <p className="text-[10px] text-amber-700 dark:text-amber-400 font-medium">
                            <span className="font-bold uppercase mr-1">Note:</span>
                            {order.freeDeliveryPromo.reason === 'ip_threshold_exceeded'
                              ? "Free delivery promo limit reached for this network/device."
                              : order.freeDeliveryPromo.reason === 'not_first_order'
                              ? "This promo is only for your first order."
                              : "Delivery promo could not be applied."}
                          </p>
                        </div>
                      )}

                      {Number(order.freeDeliveryPromo?.originalDeliveryFee || order.vendorDeliveryPromo?.originalDeliveryFee || 0) > 0 && Number(order.deliveryFee || 0) === 0 && (
                        <div className="flex justify-between text-sm mt-0.5">
                          <span className="text-green-600 dark:text-green-400">Delivery Promo Saved</span>
                          <span className="font-medium text-green-600 dark:text-green-400">
                            -{formatMoney(order.freeDeliveryPromo?.originalDeliveryFee || order.vendorDeliveryPromo?.originalDeliveryFee)}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between text-sm mt-0.5">
                        <span className="text-slate-500 dark:text-zinc-400">Service Fee</span>
                        <span className="font-medium text-slate-900 dark:text-zinc-200">{formatMoney(order.serviceFee)}</span>
                      </div>
                      <div className="flex justify-between text-sm mt-2 pt-2 border-t border-slate-100 dark:border-zinc-800">
                        <span className="font-bold text-slate-900 dark:text-zinc-200">Total Paid</span>
                        <span className="font-bold text-slate-900 dark:text-zinc-100">{formatMoney(order.total)}</span>
                      </div>
                      {Number(order.walletAmount || 0) > 0 && (
                        <div className="mt-2 pt-2 border-t border-dashed border-slate-100 dark:border-zinc-800 space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="text-orange-600 dark:text-orange-400 font-medium">Paid via Wallet</span>
                            <span className="font-semibold text-orange-600 dark:text-orange-400">{formatMoney(order.walletAmount)}</span>
                          </div>
                          {Number(order.paystackAmount || 0) > 0 && (
                            <div className="flex justify-between text-xs">
                              <span className="text-slate-500 dark:text-zinc-400 font-medium">Paid via Paystack</span>
                              <span className="font-semibold text-slate-900 dark:text-zinc-200">{formatMoney(order.paystackAmount)}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="bg-slate-50 dark:bg-zinc-800/50 p-3 flex flex-col sm:flex-row gap-2">
                <button
                  onClick={() => router.push(`/track-orders/${order.orderId}`)}
                  className="flex-1 py-3 px-4 rounded-lg bg-orange-500 text-white text-sm font-semibold hover:bg-orange-600 transition-all shadow-md shadow-orange-500/20 active:scale-[0.98] flex items-center justify-center gap-2"
                >
                  Track Order <ArrowRight size={18} />
                </button>
                <button
                  onClick={() => router.replace("/home")}
                  className="flex-1 py-3.5 px-6 rounded-xl bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700 font-bold hover:bg-slate-50 dark:hover:bg-zinc-700 transition-all active:scale-[0.98] flex items-center justify-center gap-2"
                >
                  <Home size={16} /> Continue Shopping
                </button>
              </div>
            </div>

            <p className="text-center text-[11px] text-slate-400 dark:text-zinc-500">
              A confirmation email has been sent to your registered email address.
            </p>
          </motion.div>
        </div>
      </div>
    );
  }

  return null;
}
