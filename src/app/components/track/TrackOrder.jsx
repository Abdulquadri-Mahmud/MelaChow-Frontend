"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import {
  Clock,
  Package,
  Home,
  CheckCircle,
  Star,
  Phone,
  Bike,
  Copy,
  Check,
  RefreshCw,
  MapPin,
  CreditCard,
  ShieldCheck,
  Store,
  Headphones,
  XCircle,
  ChefHat,
  Navigation,
  Receipt,
  X,
} from "lucide-react";
import { useApi } from "@/app/context/ApiContext";
import { useParams, useRouter } from "next/navigation";
import Header2 from "../App_Header/Header2";
import OrderTrackingSkeleton from "../skeleton/OrderTrackingSkeleton";
import { motion, AnimatePresence } from "framer-motion";
import ReviewModal from "@/app/modals/ReviewModal";
import { useOrderTracking } from "@/app/hooks/useOrderTracking";
import toast from "react-hot-toast";
import { verifyPaymentV2 } from "@/app/lib/orderService";
import customerApi from "@/app/lib/customerApi";
import { useCall } from "@/app/context/CallContext";

const statusSteps = [
  {
    key: "pending",
    label: "Order Placed",
    subtitle: "Waiting for restaurant confirmation",
    description: "We've sent your order to the restaurant and are waiting for confirmation.",
    icon: Clock,
  },
  {
    key: "accepted",
    label: "Confirmed",
    subtitle: "Restaurant accepted your order",
    description: "The restaurant has confirmed your order and queued it for preparation.",
    icon: CheckCircle,
  },
  {
    key: "preparing",
    label: "Preparing",
    subtitle: "Freshly cooking in the kitchen",
    description: "The kitchen is preparing and packaging your meal with care.",
    icon: ChefHat,
  },
  {
    key: "ready_for_pickup",
    label: "Ready for Pickup",
    subtitle: "Packed and awaiting rider",
    description: "Your order is freshly packed and ready for dispatch pickup.",
    icon: Package,
  },
  {
    key: "rider_assigned",
    label: "Rider Assigned",
    subtitle: "Partner heading to restaurant",
    description: "A delivery partner has been assigned and is heading to pick up your meal.",
    icon: Bike,
  },
  {
    key: "out_for_delivery",
    label: "On the way",
    subtitle: "Rider is heading to your address",
    description: "Your delivery partner has picked up your order and is en route to you.",
    icon: Bike,
  },
  {
    key: "delivered",
    label: "Delivered",
    subtitle: "Order completed",
    description: "Your meal has arrived. Enjoy your order and thank you for choosing MelaChow!",
    icon: Home,
  },
];

export default function OrderTracking() {
  const { orderId } = useParams();
  const router = useRouter();
  const [orderData, setOrderData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [selectedFoodForReview, setSelectedFoodForReview] = useState(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);
  const [verificationMessage, setVerificationMessage] = useState("");
  const [verificationError, setVerificationError] = useState("");
  const [showReviewBanner, setShowReviewBanner] = useState(false);
  const [hasAutoPrompted, setHasAutoPrompted] = useState(false);
  const [riderLocation, setRiderLocation] = useState(null);
  const [copiedId, setCopiedId] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const reviewTimerRef = useRef(null);
  const hasLoadedOrderRef = useRef(false);
  const inFlightRef = useRef(false);
  const retryTimerRef = useRef(null);
  const mountedRef = useRef(true);

  const { baseUrl } = useApi();

  const copyOrderId = async () => {
    const value = orderData?.orderId || orderId;
    if (!value) return;

    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(true);
      toast.success("Order ID copied");
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      toast.error("Unable to copy order ID");
    }
  };

  const handleVerifyPayment = async () => {
    if (!orderData?.paymentReference) {
      const msg = "No payment reference found for this order.";
      setVerificationError(msg);
      toast.error(msg);
      return;
    }

    setIsVerifyingPayment(true);
    setVerificationError("");
    setVerificationMessage("Retrying payment verification...");

    try {
      const res = await verifyPaymentV2(orderData.paymentReference);
      const updatedOrder = res.order;

      if (!updatedOrder) {
        const msg = "Payment verified but order details were not returned.";
        setVerificationError(msg);
        toast.error(msg);
        return;
      }

      setOrderData((prev) => ({ ...prev, ...updatedOrder }));
      setVerificationMessage("Payment verified successfully.");
      toast.success(res.message || "Payment verification succeeded!");
    } catch (err) {
      if (err.status === 401) {
        const msg = "Session expired. Please log in to complete verification.";
        setVerificationError(msg);
        toast.error(msg);
        return;
      }

      const message = !navigator.onLine
        ? "You are currently offline. Reconnect and retry verification."
        : err.code === "PAYMENT_FAILED"
        ? err.message || "Payment was not successful."
        : err.response?.status >= 500
        ? "Unable to verify payment right now. Please try again shortly."
        : err.message || "Payment verification failed.";

      setVerificationError(message);
      toast.error(message);
    } finally {
      setIsVerifyingPayment(false);
    }
  };

  const handleCancelOrder = async () => {
    if (
      !window.confirm(
        "Are you sure you want to cancel this order? Your funds will be automatically refunded to your MelaChow wallet."
      )
    )
      return;

    setIsCancelling(true);
    try {
      const response = await customerApi.patch(`/orders/${orderData._id}/cancel`);

      if (response.data.success) {
        toast.success("Order cancelled and funds refunded!");
        setOrderData((prev) => ({ ...prev, orderStatus: "cancelled" }));
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to cancel order");
    } finally {
      setIsCancelling(false);
    }
  };

  // Real-time tracking hook
  const { onStatusUpdate, onLocationUpdate } = useOrderTracking(orderId);
  const { startCall, callState, isInCall, isMinimized, setIsMinimized } = useCall();

  useEffect(() => {
    onStatusUpdate((data) => {
      setOrderData((prev) =>
        prev
          ? {
              ...prev,
              orderStatus: data.status,
              riderId: ["delivered", "completed"].includes(data.status)
                ? null
                : data.rider || prev.riderId,
              riderAssignment: ["delivered", "completed"].includes(data.status)
                ? null
                : data.rider
                ? { ...(prev.riderAssignment || {}), rider: data.rider }
                : prev.riderAssignment,
              deliveryOtp: data.deliveryOtp || prev.deliveryOtp,
            }
          : null
      );

      const statusLabel = statusSteps.find((s) => s.key === data.status)?.label || data.status;
      toast.success(`Order Status: ${statusLabel}`, {
        style: {
          borderRadius: "14px",
          background: "#18181b",
          color: "#fff",
          fontSize: "12px",
          fontWeight: "600",
        },
      });
    });

    onLocationUpdate((data) => {
      setRiderLocation(data.driverLocation || data.location || data);
    });
  }, [onStatusUpdate, onLocationUpdate]);

  // Auto-trigger review banner 3s after delivery
  useEffect(() => {
    if (!orderData || hasAutoPrompted) return;
    const isDelivered = ["delivered", "completed"].includes(orderData.orderStatus);
    if (!isDelivered) return;

    const dismissed = localStorage.getItem(`review_prompted_${orderId}`);
    if (dismissed) return;

    reviewTimerRef.current = setTimeout(() => {
      setShowReviewBanner(true);
      setHasAutoPrompted(true);
    }, 3000);

    return () => clearTimeout(reviewTimerRef.current);
  }, [orderData?.orderStatus, orderId, hasAutoPrompted, orderData]);

  const fetchOrder = useCallback(
    async ({ silent = false, attempt = 0 } = {}) => {
      if (!orderId || inFlightRef.current) return;
      inFlightRef.current = true;
      if (!silent && !hasLoadedOrderRef.current) {
        setLoading(true);
      } else if (!silent) {
        setIsRefreshing(true);
      }

      try {
        const res = await customerApi.get(`/orders/${orderId}`);
        if (!mountedRef.current) return;
        const nextOrder = res.data?.order
          ? {
              ...res.data.order,
              ...(res.data.deliveryOtp ? { deliveryOtp: res.data.deliveryOtp } : {}),
            }
          : null;

        if (nextOrder) {
          hasLoadedOrderRef.current = true;
          setOrderData(nextOrder);
        }
        setError("");
        setLoading(false);
        setIsRefreshing(false);
      } catch (err) {
        if (!mountedRef.current) return;

        const status = err?.response?.status;
        const isTransient = !status || status >= 500 || err?.code === "ECONNABORTED" || err?.code === "ERR_NETWORK";

        // On Android resume or brief connectivity hiccups, retry silently before surfacing an error
        if (isTransient && attempt < 2) {
          inFlightRef.current = false;
          const delayMs = attempt === 0 ? 700 : 1800;
          if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current);
          retryTimerRef.current = window.setTimeout(() => {
            if (mountedRef.current && !document.hidden) {
              fetchOrder({ silent: true, attempt: attempt + 1 });
            }
          }, delayMs);
          return;
        }

        // Never blow away an already-loaded order screen on a background/resume poll error
        if (!hasLoadedOrderRef.current) {
          setError(err.response?.data?.message || "Failed to fetch order details");
        }
        setLoading(false);
        setIsRefreshing(false);
      } finally {
        inFlightRef.current = false;
      }
    },
    [orderId]
  );

  useEffect(() => {
    mountedRef.current = true;
    hasLoadedOrderRef.current = false;
    if (!orderId) return undefined;

    fetchOrder({ silent: false, attempt: 0 });

    const poll = window.setInterval(() => {
      if (!document.hidden) {
        fetchOrder({ silent: true, attempt: 0 });
      }
    }, 30000);

    const handleResumeRefresh = () => {
      if (document.visibilityState === "hidden") return;
      // Short grace delay lets Android WebView / Capacitor restore network sockets cleanly
      if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current && !document.hidden) {
          fetchOrder({ silent: hasLoadedOrderRef.current, attempt: 0 });
        }
      }, 250);
    };

    document.addEventListener("visibilitychange", handleResumeRefresh);
    window.addEventListener("focus", handleResumeRefresh);
    window.addEventListener("online", handleResumeRefresh);

    let appStateHandle = null;
    if (Capacitor.isNativePlatform()) {
      CapacitorApp.addListener("appStateChange", ({ isActive }) => {
        if (isActive) {
          handleResumeRefresh();
        }
      })
        .then((handle) => {
          if (!mountedRef.current) {
            handle.remove().catch(() => {});
          } else {
            appStateHandle = handle;
          }
        })
        .catch(() => {});
    }

    return () => {
      mountedRef.current = false;
      window.clearInterval(poll);
      if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current);
      document.removeEventListener("visibilitychange", handleResumeRefresh);
      window.removeEventListener("focus", handleResumeRefresh);
      window.removeEventListener("online", handleResumeRefresh);
      if (appStateHandle) {
        appStateHandle.remove().catch(() => {});
      }
    };
  }, [orderId, baseUrl, fetchOrder]);

  const deliveryConfirmed = ["delivered", "completed"].includes(
    String(orderData?.orderStatus || "").toLowerCase()
  );
  const assignedRider = deliveryConfirmed
    ? null
    : orderData?.riderId && typeof orderData.riderId === "object"
    ? orderData.riderId
    : orderData?.riderAssignment?.rider || null;

  if (loading)
    return (
      <>
        <Header2 />
        <OrderTrackingSkeleton />
      </>
    );

  if (error && !orderData)
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
        <Header2 />
        <div className="mx-auto max-w-md px-4 py-16 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-500 dark:bg-red-500/10">
            <XCircle size={24} />
          </div>
          <p className="text-sm font-semibold text-zinc-900 dark:text-white">Unable to load order</p>
          <p className="mt-1 text-xs text-red-500">{error}</p>
          <button
            type="button"
            onClick={() => {
              setError("");
              fetchOrder({ silent: false, attempt: 0 });
            }}
            disabled={isRefreshing}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-orange-600/20 transition hover:bg-orange-700 active:scale-95 disabled:opacity-60"
          >
            <RefreshCw size={14} className={isRefreshing ? "animate-spin" : ""} />
            <span>{isRefreshing ? "Reloading..." : "Try Again"}</span>
          </button>
        </div>
      </div>
    );

  if (!orderData)
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
        <Header2 />
        <div className="p-8 text-center text-sm font-medium text-zinc-600 dark:text-zinc-400">
          No order found
        </div>
      </div>
    );

  const items = Array.isArray(orderData.items) ? orderData.items : [];
  const restaurantNames = [
    ...new Set(
      items
        .map((item) => item.restaurantName || item.storeName || item.vendorName)
        .filter(Boolean)
    ),
  ];
  const {
    deliveryAddress,
    subtotal,
    deliveryFee,
    serviceFee,
    total,
    orderStatus,
    deliveryOtp,
    paymentStatus,
    paymentReference,
  } = orderData;

  const isCancelled = orderStatus === "cancelled";
  const isDelivered = ["delivered", "completed"].includes(orderStatus);
  const formatMoney = (value) => `₦${Number(value || 0).toLocaleString()}`;
  const promoSaved = Number(
    orderData.freeDeliveryPromo?.originalDeliveryFee ||
      orderData.vendorDeliveryPromo?.originalDeliveryFee ||
      0
  );
  const promoWaivedDelivery = Number(deliveryFee || 0) === 0 && promoSaved > 0;
  const deliveryAddressText = [
    deliveryAddress?.addressLine || deliveryAddress?.address,
    [deliveryAddress?.cityName || deliveryAddress?.city, deliveryAddress?.stateName || deliveryAddress?.state]
      .filter(Boolean)
      .join(", "),
  ]
    .filter(Boolean)
    .join(", ");
  const shortDestination =
    deliveryAddress?.cityName ||
    deliveryAddress?.city ||
    deliveryAddress?.addressLine?.split(",")[0] ||
    "Your location";
  const paymentMethodValue =
    orderData.paymentMethod || orderData.payment_method || orderData.payment?.method;
  const paymentMethod =
    typeof paymentMethodValue === "string"
      ? paymentMethodValue
      : paymentMethodValue?.name || paymentMethodValue?.type;
  const orderPlacedAt = orderData.createdAt
    ? new Date(orderData.createdAt).toLocaleString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Just now";
  const discountAmount = Number(
    orderData.discountAmount || orderData.discount_amount || orderData.couponDiscount || 0
  );
  const progressStatus =
    orderStatus === "completed"
      ? "delivered"
      : orderStatus === "processing"
      ? "preparing"
      : orderStatus;
  const currentStepIndex = Math.max(
    0,
    statusSteps.findIndex((s) => s.key === progressStatus)
  );
  const currentStep = statusSteps[currentStepIndex] || statusSteps[0];
  const HeroIcon = isCancelled ? XCircle : currentStep.icon;
  const progressPercent = isCancelled
    ? 0
    : Math.round((currentStepIndex / (statusSteps.length - 1)) * 100);
  const showPaymentRetry =
    paymentReference && paymentStatus !== "paid" && orderStatus !== "cancelled";
  const hasLiveGps =
    riderLocation?.latitude != null && riderLocation?.longitude != null;

  const statusTagline = isCancelled
    ? "Order Cancelled"
    : orderStatus === "out_for_delivery"
    ? "Arriving Shortly"
    : isDelivered
    ? "Order Completed"
    : orderStatus === "ready_for_pickup"
    ? "Awaiting Rider"
    : orderStatus === "rider_assigned"
    ? "Rider En Route"
    : "Tracking Active";

  const otpDigits = String(deliveryOtp || "").trim().split("");

  const helpUrl =
    "/get-help?orderId=" +
    encodeURIComponent(orderData.orderId || orderId) +
    "&paymentReference=" +
    encodeURIComponent(orderData.paymentReference || "");

  return (
    <div className="min-h-screen bg-zinc-50 font-display pb-28 dark:bg-zinc-950">
      <Header2 />

      {/* ─── Premium Live Delivery Status Hero ─── */}
      <section className="relative overflow-hidden bg-zinc-950 text-white border-b border-zinc-800/80">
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
            <div className="flex flex-wrap items-center gap-2">
              {/* Live Updates Pill */}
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
                  <CheckCircle size={12} className="text-emerald-400" />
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

              {hasLiveGps && !isDelivered && !isCancelled && (
                <div className="inline-flex items-center gap-1.5 rounded-full border border-orange-500/30 bg-orange-500/15 px-2.5 py-1 text-[10px] font-medium text-orange-200">
                  <Navigation size={11} className="text-orange-400" />
                  <span>GPS Active</span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              {orderStatus === "pending" && (
                <button
                  type="button"
                  onClick={handleCancelOrder}
                  disabled={isCancelling}
                  className="rounded-full border border-red-400/30 bg-red-500/15 px-3 py-1 text-[11px] font-semibold text-red-200 transition hover:bg-red-500/25 disabled:opacity-50"
                >
                  {isCancelling ? "Cancelling..." : "Cancel Order"}
                </button>
              )}

              {isDelivered && (
                <button
                  type="button"
                  onClick={() => {
                    if (orderData?.items?.length > 0) {
                      setSelectedFoodForReview(orderData.items[0]);
                      setIsReviewModalOpen(true);
                      setShowReviewBanner(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-orange-500 px-3 py-1 text-[11px] font-semibold text-white shadow-sm shadow-orange-500/30 transition hover:bg-orange-600 active:scale-95"
                >
                  <Star size={12} className="fill-white" />
                  <span>Review Order</span>
                </button>
              )}
            </div>
          </div>

          {/* Primary Stage Display */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="mt-5 flex items-start gap-4"
          >
            {/* Refined Contextual Status Badge */}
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
                {!isCancelled && (
                  <span className="text-[11px] text-zinc-500">
                    • Step {currentStepIndex + 1} of {statusSteps.length}
                  </span>
                )}
              </div>

              <h1 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                {isCancelled ? "Order Cancelled" : currentStep.label}
              </h1>

              <p className="mt-1 text-xs leading-relaxed text-zinc-400 sm:text-sm">
                {isCancelled
                  ? "This order was cancelled. Any eligible payment is refunded automatically to your MelaChow wallet."
                  : currentStep.description}
              </p>
            </div>
          </motion.div>

          {/* Live Route Progress Tray */}
          <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 backdrop-blur-md sm:p-4">
            <div className="flex items-center justify-between gap-3 text-[11px]">
              <div className="flex min-w-0 items-center gap-1.5 text-zinc-200">
                <Store size={13} className="shrink-0 text-orange-400" />
                <span className="truncate font-medium">
                  {restaurantNames[0] || "Restaurant"}
                </span>
              </div>
              <div className="flex min-w-0 items-center gap-1.5 text-zinc-300">
                <span className="truncate text-right font-medium">
                  {shortDestination}
                </span>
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

              {!isCancelled && (
                <motion.div
                  initial={{ left: "14px", x: "-50%", y: "-50%" }}
                  animate={{
                    left: `clamp(14px, ${progressPercent}%, calc(100% - 14px))`,
                    x: "-50%",
                    y: "-50%",
                  }}
                  transition={{ duration: 0.7, ease: "easeOut" }}
                  className={`absolute top-1/2 z-10 flex h-7 w-7 items-center justify-center rounded-full border-2 border-zinc-950 shadow-md ${
                    isDelivered
                      ? "bg-emerald-500 text-white"
                      : "bg-orange-500 text-white"
                  }`}
                >
                  {isDelivered ? (
                    <Check size={13} strokeWidth={3} />
                  ) : currentStepIndex >= 4 ? (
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
                  #{orderData.orderId}
                </span>
                <button
                  type="button"
                  onClick={copyOrderId}
                  className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-medium text-zinc-200 transition hover:bg-white/10 active:scale-95"
                  aria-label="Copy order ID"
                >
                  {copiedId ? (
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
                    isCancelled
                      ? "bg-red-500/20 text-red-300"
                      : String(paymentStatus || "").toLowerCase() === "paid"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-amber-500/20 text-amber-300"
                  }`}
                >
                  {isCancelled
                    ? "Refunded"
                    : String(paymentStatus || "pending").replace(/_/g, " ")}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Main Overlapping Content Stack ─── */}
      <div className="relative mx-auto -mt-5 max-w-3xl space-y-3.5 px-3.5 sm:px-6">
        {/* Payment Verification Alert (shown prominently when needed) */}
        {showPaymentRetry && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-sm dark:border-amber-500/30 dark:bg-amber-950/30"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">
                  Payment verification required
                </h4>
                <p className="mt-0.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                  This order is awaiting final Paystack confirmation. Tap retry to verify and refresh your status.
                </p>
              </div>
              <button
                type="button"
                onClick={handleVerifyPayment}
                disabled={isVerifyingPayment}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw
                  size={14}
                  className={isVerifyingPayment ? "animate-spin" : ""}
                />
                <span>
                  {isVerifyingPayment ? "Verifying..." : "Verify Payment"}
                </span>
              </button>
            </div>
            {verificationMessage && (
              <p className="mt-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                {verificationMessage}
              </p>
            )}
            {verificationError && (
              <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">
                {verificationError}
              </p>
            )}
          </motion.div>
        )}

        {/* Assigned Rider Card */}
        {assignedRider &&
          (assignedRider.name ||
            assignedRider.id ||
            assignedRider._id ||
            assignedRider.phone) && (
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-2xl border border-orange-200/80 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="relative h-12 w-12 shrink-0">
                    <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-2xl border-2 border-orange-500/20 bg-orange-50 dark:bg-orange-500/10">
                      {assignedRider.avatar ? (
                        <img
                          src={assignedRider.avatar}
                          alt={assignedRider.name || "Rider"}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Bike size={22} className="text-orange-600 dark:text-orange-400" />
                      )}
                    </div>
                    <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-white bg-emerald-500 dark:border-zinc-900" />
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-md bg-orange-50 px-1.5 py-0.5 text-[10px] font-semibold text-orange-600 dark:bg-orange-500/15 dark:text-orange-300">
                        Your Rider
                      </span>
                      {assignedRider.rating != null && (
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                          <Star size={11} className="fill-amber-400 text-amber-400" />
                          {assignedRider.rating}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-0.5 truncate text-sm font-bold text-zinc-900 dark:text-white">
                      {assignedRider.name || "MelaChow Delivery Partner"}
                    </h3>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {assignedRider.totalDeliveries != null
                        ? `${assignedRider.totalDeliveries} completed deliveries`
                        : "Verified partner • In-app voice call ready"}
                    </p>
                    {hasLiveGps && (
                      <p className="mt-0.5 font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                        Live GPS: {Number(riderLocation.latitude).toFixed(4)},{" "}
                        {Number(riderLocation.longitude).toFixed(4)}
                      </p>
                    )}
                  </div>
                </div>

                {(() => {
                  const canCallRider = ["rider_assigned", "out_for_delivery"].includes(
                    String(orderData?.orderStatus || "").toLowerCase()
                  );
                  const isInitiating =
                    callState === "initiating" || callState === "ringing";
                  const canExpandActive = isInCall && isMinimized;
                  return (
                    <button
                      type="button"
                      disabled={
                        (!canCallRider && !canExpandActive) ||
                        (isInCall && !isMinimized)
                      }
                      onClick={() => {
                        if (canExpandActive) {
                          setIsMinimized(false);
                          return;
                        }
                        startCall({
                          orderId: orderData?._id || orderData?.id || orderId,
                          deliveryId:
                            orderData?.riderAssignment?.externalDeliveryId ||
                            undefined,
                          peerName:
                            assignedRider.name || "MelaChow Delivery Partner",
                          peerAvatar:
                            assignedRider.avatar ||
                            assignedRider.profileImageUrl ||
                            null,
                        });
                      }}
                      aria-label="Call Rider"
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 py-2.5 text-xs font-semibold text-white shadow-sm shadow-orange-600/25 transition hover:bg-orange-700 active:scale-95 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Phone
                        size={14}
                        strokeWidth={2.4}
                        className={isInitiating ? "animate-pulse" : ""}
                      />
                      <span>
                        {canExpandActive
                          ? "Return"
                          : isInCall
                          ? callState === "connected"
                            ? "In Call"
                            : "Calling..."
                          : "Call Rider"}
                      </span>
                    </button>
                  );
                })()}
              </div>
            </motion.div>
          )}

        {/* Secure Delivery Confirmation Code (OTP) Card */}
        {deliveryOtp && !isDelivered && !isCancelled && (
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

              <div className="mt-3 flex items-center gap-1.5 sm:mt-0">
                {otpDigits.map((digit, i) => (
                  <span
                    key={i}
                    className="flex h-11 w-10 items-center justify-center rounded-xl border border-orange-200 bg-orange-50/70 font-mono text-xl font-bold text-zinc-900 dark:border-orange-500/30 dark:bg-zinc-800 dark:text-white"
                  >
                    {digit}
                  </span>
                ))}
              </div>
            </div>
          </motion.div>
        )}

        {/* Order Progress Timeline Card */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-zinc-200/70 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-5"
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-zinc-900 dark:text-white sm:text-base">
                Order progress
              </h2>
              <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                {isCancelled
                  ? "This order is no longer active"
                  : `Stage ${currentStepIndex + 1} of ${statusSteps.length} · Real-time status`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => router.push(helpUrl)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-[11px] font-semibold text-zinc-700 transition hover:border-orange-200 hover:bg-orange-50 hover:text-orange-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:border-orange-500/30 dark:hover:text-orange-400"
            >
              <Headphones size={13} />
              <span>Get help</span>
            </button>
          </div>

          <div className="relative space-y-3">
            {/* Vertical Progress Rail */}
            <div className="absolute bottom-4 left-[15px] top-4 w-[2px] rounded-full bg-zinc-100 dark:bg-zinc-800" />
            {!isCancelled && (
              <motion.div
                initial={{ height: 0 }}
                animate={{
                  height: `${(currentStepIndex / (statusSteps.length - 1)) * 100}%`,
                }}
                transition={{ duration: 0.6, ease: "easeOut" }}
                className="absolute left-[15px] top-4 w-[2px] rounded-full bg-gradient-to-b from-orange-500 to-orange-600"
              />
            )}

            {statusSteps.map((step, idx) => {
              const Icon = step.icon;
              const isActive = !isCancelled && idx === currentStepIndex;
              const isPast = !isCancelled && idx < currentStepIndex;
              const isUpcoming = isCancelled || idx > currentStepIndex;

              return (
                <div key={step.key} className="relative flex gap-3">
                  <div className="relative z-10 mt-0.5">
                    <div
                      className={`flex h-8 w-8 items-center justify-center rounded-full border transition-all duration-300 ${
                        isActive
                          ? "border-orange-500 bg-orange-600 text-white ring-4 ring-orange-500/15"
                          : isPast
                          ? "border-orange-500 bg-orange-500 text-white"
                          : "border-zinc-200 bg-white text-zinc-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-500"
                      }`}
                    >
                      {isPast ? <Check size={14} strokeWidth={3} /> : <Icon size={14} />}
                    </div>
                  </div>

                  <div
                    className={`flex-1 pb-1 transition-opacity ${
                      isUpcoming ? "opacity-50" : "opacity-100"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <h4
                        className={`text-xs font-semibold ${
                          isActive
                            ? "text-orange-600 dark:text-orange-400"
                            : "text-zinc-900 dark:text-zinc-100"
                        }`}
                      >
                        {step.label}
                      </h4>
                      {isActive && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-semibold text-orange-600 dark:bg-orange-500/15 dark:text-orange-300">
                          <span className="h-1.5 w-1.5 rounded-full bg-orange-500 animate-pulse" />
                          Current
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                      {step.subtitle}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>

        {/* Delivery Address Card */}
        <div className="rounded-2xl border border-zinc-200/70 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400">
              <MapPin size={17} />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Delivery destination
              </h3>
              {(deliveryAddress?.name || orderData.customerName) && (
                <p className="mt-1 text-sm font-semibold text-zinc-900 dark:text-white">
                  {deliveryAddress?.name || orderData.customerName}
                </p>
              )}
              {deliveryAddressText ? (
                <p className="mt-0.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                  {deliveryAddressText}
                </p>
              ) : (
                <p className="mt-0.5 text-xs text-zinc-400">
                  No delivery address was saved with this order.
                </p>
              )}
              {(deliveryAddress?.phone || orderData.phone) && (
                <p className="mt-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {deliveryAddress?.phone || orderData.phone}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Order Receipt Card */}
        <motion.div
          className="rounded-2xl border border-zinc-200/70 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-5"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <div className="mb-3.5 flex items-center justify-between gap-3 border-b border-dashed border-zinc-200 pb-3 dark:border-zinc-800">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                <Receipt size={17} />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-white sm:text-base">
                  Order receipt
                </h3>
                {restaurantNames.length > 0 && (
                  <p className="truncate text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    {restaurantNames.join(" · ")}
                  </p>
                )}
              </div>
            </div>
            <span className="shrink-0 rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
              {items.length} {items.length === 1 ? "item" : "items"}
            </span>
          </div>

          <div className="space-y-3.5">
            {items.map((item, idx) => (
              <div
                key={idx}
                className="space-y-2 border-b border-dashed border-zinc-200 pb-3.5 last:border-0 last:pb-0 dark:border-zinc-800"
              >
                <div className="flex items-start gap-3">
                  <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-zinc-100 dark:bg-zinc-800">
                    <img
                      src={item.variant?.image || item.image_url || "/placeholder.jpg"}
                      alt={item.name || item.variant?.name || "Food item"}
                      className="h-full w-full object-cover"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="text-xs font-semibold leading-snug text-zinc-900 dark:text-white sm:text-sm">
                        {item.name || item.variant?.name}
                      </h4>
                      {item.quantity > 1 && (
                        <span className="rounded-md bg-orange-50 px-1.5 py-0.5 text-[10px] font-bold text-orange-600 dark:bg-orange-500/15 dark:text-orange-300">
                          ×{item.quantity}
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      {item.portion_label && (
                        <div className="flex items-center gap-1.5">
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {item.portion_label}
                          </p>
                          {item.portion_quantity > 1 && (
                            <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                              {item.portion_quantity} units
                            </span>
                          )}
                        </div>
                      )}

                      {!item.portion_label &&
                        item.variant?.name &&
                        item.name &&
                        item.variant.name !== item.name && (
                          <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                            {item.variant.name}
                          </p>
                        )}
                    </div>
                  </div>

                  <div className="shrink-0 text-right font-semibold tabular-nums text-xs text-zinc-900 dark:text-white sm:text-sm">
                    {formatMoney(
                      Number(
                        item.price ??
                          item.price_naira ??
                          item.metadata?.pricing?.final_unit_naira ??
                          0
                      ) * Number(item.quantity || 1)
                    )}
                  </div>
                </div>

                {/* Selected Options */}
                {(item.selected_options || item.metadata?.selected_options)?.length >
                  0 && (
                  <div className="space-y-1.5 sm:pl-[60px]">
                    {Object.entries(
                      (
                        item.selected_options || item.metadata.selected_options
                      ).reduce((groups, opt) => {
                        const key = opt.group_name || "Add-ons";
                        if (!groups[key]) groups[key] = [];
                        groups[key].push(opt);
                        return groups;
                      }, {})
                    ).map(([groupName, options]) => (
                      <div
                        key={groupName}
                        className="rounded-xl border border-zinc-100 bg-zinc-50/80 px-2.5 py-2 dark:border-zinc-800 dark:bg-zinc-800/40"
                      >
                        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                          {groupName}
                        </p>
                        <div className="space-y-1">
                          {options.map((opt, optIdx) => (
                            <div
                              key={optIdx}
                              className="flex items-center justify-between text-[11px]"
                            >
                              <div className="flex items-center gap-1.5">
                                <span className="flex h-4 w-4 items-center justify-center rounded bg-white text-[9px] font-bold text-orange-600 shadow-xs dark:bg-zinc-800 dark:text-orange-400">
                                  {opt.quantity || 1}
                                </span>
                                <span className="font-medium text-zinc-700 dark:text-zinc-300">
                                  {opt.label}
                                </span>
                              </div>
                              {opt.price_modifier_naira > 0 && (
                                <span className="tabular-nums text-[10px] text-zinc-500 dark:text-zinc-400">
                                  +₦
                                  {(
                                    opt.price_modifier_naira * (opt.quantity || 1)
                                  ).toLocaleString()}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Unit Pricing Breakdown */}
                {item.metadata?.pricing &&
                  item.metadata.pricing.options_total > 0 && (
                    <div className="flex items-center justify-between rounded-xl border border-zinc-100 bg-zinc-50/50 px-2.5 py-1.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-800/30">
                      <div className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400">
                        <span>
                          Base ₦{item.metadata.pricing.base_naira?.toLocaleString()}
                        </span>
                        <span>+</span>
                        <span className="font-medium text-orange-600 dark:text-orange-400">
                          Add-ons ₦
                          {item.metadata.pricing.options_total?.toLocaleString()}
                        </span>
                      </div>
                      <span className="font-semibold tabular-nums text-zinc-800 dark:text-zinc-200">
                        = ₦
                        {item.metadata.pricing.final_unit_naira?.toLocaleString()}
                      </span>
                    </div>
                  )}

                {/* Customer Note */}
                {item.note && item.note.trim() !== "" && (
                  <div className="rounded-xl border border-amber-200/70 bg-amber-50/70 px-3 py-2 text-[11px] font-medium text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
                    Note: {item.note}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Totals Summary */}
          <div className="mt-4 space-y-2 border-t border-dashed border-zinc-200 pt-3.5 text-xs dark:border-zinc-800">
            <div className="flex items-center justify-between">
              <span className="text-zinc-500 dark:text-zinc-400">Food subtotal</span>
              <span className="font-medium tabular-nums text-zinc-900 dark:text-white">
                {formatMoney(subtotal)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-500 dark:text-zinc-400">Delivery fee</span>
              <span
                className={`font-semibold tabular-nums ${
                  Number(deliveryFee || 0) === 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-zinc-900 dark:text-white"
                }`}
              >
                {Number(deliveryFee || 0) === 0
                  ? promoWaivedDelivery
                    ? "Free (promo)"
                    : "Free"
                  : formatMoney(deliveryFee)}
              </span>
            </div>
            {promoWaivedDelivery && (
              <div className="flex items-center justify-between">
                <span className="text-emerald-600 dark:text-emerald-400">
                  Delivery promo saved
                </span>
                <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  -{formatMoney(promoSaved)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-zinc-500 dark:text-zinc-400">Service fee</span>
              <span className="font-medium tabular-nums text-zinc-900 dark:text-white">
                {formatMoney(serviceFee)}
              </span>
            </div>
            {discountAmount > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-emerald-600 dark:text-emerald-400">
                  Discount
                </span>
                <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  -{formatMoney(discountAmount)}
                </span>
              </div>
            )}

            <div className="flex items-end justify-between border-t border-dashed border-zinc-200 pt-3 dark:border-zinc-800">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  {String(paymentStatus || "").toLowerCase() === "paid"
                    ? "Total paid"
                    : "Order total"}
                </p>
                <p className="mt-0.5 text-xl font-bold tracking-tight tabular-nums text-zinc-900 dark:text-white sm:text-2xl">
                  {formatMoney(total)}
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-1 text-[10px] font-semibold capitalize ${
                  isCancelled
                    ? "bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300"
                    : String(paymentStatus || "").toLowerCase() === "paid"
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                    : "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                }`}
              >
                {isCancelled
                  ? "Refunded"
                  : String(paymentStatus || "Payment pending").replace(/_/g, " ")}
              </span>
            </div>

            {(paymentMethod || paymentReference) && (
              <div className="grid grid-cols-1 gap-1.5 border-t border-dashed border-zinc-200 pt-2.5 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400 sm:grid-cols-2">
                {paymentMethod && (
                  <p className="flex items-center gap-1.5 capitalize">
                    <CreditCard size={13} className="shrink-0 text-zinc-400" />
                    <span>Method: {paymentMethod}</span>
                  </p>
                )}
                {paymentReference && (
                  <p className="truncate font-mono text-[10px]">
                    Ref: {paymentReference}
                  </p>
                )}
              </div>
            )}
          </div>
        </motion.div>
      </div>

      {/* Floating Support Button (cleanly positioned above mobile bottom nav) */}
      <motion.div
        className="fixed bottom-20 right-4 z-[90] flex items-center gap-2.5 sm:bottom-6 sm:right-6"
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
      >
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => router.push(helpUrl)}
          aria-label="Get help with this order"
          className="flex h-11 items-center gap-2 rounded-full border border-orange-500/20 bg-zinc-900 px-4 text-xs font-semibold text-white shadow-lg shadow-black/20 transition hover:bg-orange-600 dark:border-white/10 dark:bg-orange-600 dark:hover:bg-orange-500"
        >
          <Headphones size={16} />
          <span className="hidden sm:inline">Support</span>
        </motion.button>
      </motion.div>

      {/* Auto Review Banner */}
      <AnimatePresence>
        {showReviewBanner && (
          <motion.div
            initial={{ y: 120, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 120, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="fixed bottom-16 left-0 right-0 z-[10000] p-4 pb-6"
          >
            <div className="mx-auto max-w-md overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
              <div className="h-1 bg-gradient-to-r from-orange-400 via-orange-600 to-amber-500" />
              <div className="p-4 sm:p-5">
                <div className="mb-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 dark:bg-orange-500/15">
                      <Star
                        size={18}
                        className="fill-orange-500 text-orange-500"
                      />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-zinc-900 dark:text-white">
                        How was your order?
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Your feedback helps other customers
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowReviewBanner(false);
                      localStorage.setItem(
                        `review_prompted_${orderId}`,
                        "dismissed"
                      );
                    }}
                    aria-label="Dismiss review prompt"
                    className="rounded-lg bg-zinc-100 p-1.5 text-zinc-500 transition hover:text-zinc-800 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:text-white"
                  >
                    <X size={16} />
                  </button>
                </div>

                {orderData?.items?.length > 0 && (
                  <div className="mb-4 flex items-center gap-2">
                    {orderData.items.slice(0, 3).map((item, idx) => (
                      <div
                        key={idx}
                        className="h-10 w-10 overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-700"
                      >
                        <img
                          src={
                            item.variant?.image ||
                            item.image_url ||
                            "/placeholder.jpg"
                          }
                          alt={item.name}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ))}
                    {orderData.items.length > 3 && (
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-zinc-100 text-[11px] font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                        +{orderData.items.length - 3}
                      </div>
                    )}
                    <p className="ml-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      {orderData.items.length} item
                      {orderData.items.length > 1 ? "s" : ""}
                    </p>
                  </div>
                )}

                <div className="flex items-center gap-2.5">
                  <motion.button
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      if (orderData?.items?.length > 0) {
                        setSelectedFoodForReview(orderData.items[0]);
                        setIsReviewModalOpen(true);
                        setShowReviewBanner(false);
                        localStorage.setItem(
                          `review_prompted_${orderId}`,
                          "prompted"
                        );
                      }
                    }}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-orange-600 py-3 text-xs font-semibold text-white shadow-sm shadow-orange-600/25 transition hover:bg-orange-700"
                  >
                    <Star size={14} className="fill-white" />
                    <span>Rate Now</span>
                  </motion.button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowReviewBanner(false);
                      localStorage.setItem(
                        `review_prompted_${orderId}`,
                        "dismissed"
                      );
                    }}
                    className="rounded-xl bg-zinc-100 px-4 py-3 text-xs font-semibold text-zinc-600 transition hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                  >
                    Later
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Review Modal */}
      {selectedFoodForReview && (
        <ReviewModal
          isOpen={isReviewModalOpen}
          onClose={() => {
            setIsReviewModalOpen(false);
            localStorage.setItem(`review_prompted_${orderId}`, "submitted");
          }}
          food={selectedFoodForReview}
          vendorId={orderData.items[0].restaurantId}
          baseUrl={baseUrl}
        />
      )}
    </div>
  );
}
