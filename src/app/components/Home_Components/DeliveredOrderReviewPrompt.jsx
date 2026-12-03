"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { Star, X } from "lucide-react";
import customerApi from "@/app/lib/customerApi";
import { useApi } from "@/app/context/ApiContext";
import { useSocket } from "@/app/context/SocketContext";
import ReviewModal from "@/app/modals/ReviewModal";

const MAX_PROMPT_AGE_MS = 48 * 60 * 60 * 1000; // Only ask within 48 hours of delivery

function getOrderPromptKeys(order) {
  return [...new Set([order?._id, order?.id, order?.orderId].filter(Boolean).map(String))];
}

function isOrderAlreadyPrompted(order) {
  if (typeof window === "undefined") return true;
  const keys = getOrderPromptKeys(order);
  return keys.some((k) => Boolean(window.localStorage.getItem(`review_prompted_${k}`)));
}

function markOrderPrompted(order, value) {
  if (typeof window === "undefined") return;
  const keys = getOrderPromptKeys(order);
  keys.forEach((k) => {
    try {
      window.localStorage.setItem(`review_prompted_${k}`, value);
    } catch {
      // ignore storage errors
    }
  });
}

function resolveVendorIdFromOrder(order, item) {
  return (
    item?.restaurantId ||
    item?.vendorId ||
    (typeof item?.restaurant === "object" ? item?.restaurant?._id || item?.restaurant?.id : item?.restaurant) ||
    order?.vendorOrders?.[0]?.restaurantId ||
    order?.vendorOrders?.[0]?.restaurant?._id ||
    order?.restaurantId ||
    null
  );
}

function resolveStoreNameFromOrder(order, item) {
  return (
    item?.storeName ||
    item?.restaurant?.storeName ||
    order?.vendorOrders?.[0]?.restaurant?.storeName ||
    order?.restaurantName ||
    "your restaurant"
  );
}

export default function DeliveredOrderReviewPrompt({ user }) {
  const { baseUrl } = useApi();
  const { socket } = useSocket();
  const queryClient = useQueryClient();

  const [bannerVisible, setBannerVisible] = useState(false);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [activeOrder, setActiveOrder] = useState(null);

  const { data } = useQuery({
    queryKey: ["userOrders", user?._id || user?.id],
    queryFn: async () => {
      const res = await customerApi.get("/orders/my-orders");
      return res.data;
    },
    enabled: Boolean(user?._id || user?.id),
    staleTime: 60 * 1000,
    refetchOnReconnect: true,
  });

  // Listen for live order delivery events while the customer is on Home
  useEffect(() => {
    if (!socket || !(user?._id || user?.id)) return undefined;
    const handleDelivered = (payload) => {
      const status = String(payload?.orderStatus || payload?.status || "").toLowerCase();
      if (status === "delivered" || status === "completed") {
        queryClient.invalidateQueries({ queryKey: ["userOrders", user?._id || user?.id] });
      }
    };
    socket.on("order_status_updated", handleDelivered);
    socket.on("orderStatusUpdate", handleDelivered);
    socket.on("order_delivered", handleDelivered);
    return () => {
      socket.off("order_status_updated", handleDelivered);
      socket.off("orderStatusUpdate", handleDelivered);
      socket.off("order_delivered", handleDelivered);
    };
  }, [socket, user?._id, user?.id, queryClient]);

  // Industry-standard algorithm (Uber Eats / Glovo / Chowdeck):
  // 1. Sort all delivered orders strictly by delivery time DESC and inspect ONLY the #1 most recent order.
  // 2. Never fall back to older orders from days ago if the latest order was already reviewed or dismissed.
  // 3. Expire after 48 hours so customers are never prompted for stale orders.
  const latestEligibleOrder = useMemo(() => {
    const orders = Array.isArray(data?.orders) ? data.orders : [];
    const deliveredOrders = orders
      .filter((order) => {
        const status = String(order?.orderStatus || order?.status || "").toLowerCase();
        return ["delivered", "completed"].includes(status) && Array.isArray(order?.items) && order.items.length > 0;
      })
      .sort((a, b) => {
        const tsA = new Date(a.deliveredAt || a.updatedAt || a.createdAt || 0).getTime();
        const tsB = new Date(b.deliveredAt || b.updatedAt || b.createdAt || 0).getTime();
        return tsB - tsA;
      });

    const mostRecent = deliveredOrders[0];
    if (!mostRecent) return null;

    // Server-side database truth: if already reviewed on any device, never prompt again
    if (mostRecent.isReviewed || mostRecent.hasReview || mostRecent.reviewed) return null;

    // Strict 48-hour recency window
    const deliveredTs = new Date(mostRecent.deliveredAt || mostRecent.updatedAt || mostRecent.createdAt || 0).getTime();
    if (!deliveredTs || Date.now() - deliveredTs > MAX_PROMPT_AGE_MS) return null;

    // One-shot per order: if already dismissed or prompted, stop — never walk back to older orders
    if (isOrderAlreadyPrompted(mostRecent)) return null;

    return mostRecent;
  }, [data?.orders]);

  useEffect(() => {
    if (!latestEligibleOrder || reviewModalOpen) return undefined;
    const timer = window.setTimeout(() => {
      setActiveOrder(latestEligibleOrder);
      setBannerVisible(true);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [latestEligibleOrder, reviewModalOpen]);

  const firstItem = activeOrder?.items?.[0] || null;
  const vendorId = activeOrder && firstItem ? resolveVendorIdFromOrder(activeOrder, firstItem) : null;
  const storeName = activeOrder && firstItem ? resolveStoreNameFromOrder(activeOrder, firstItem) : "MelaChow";
  const foodImage = firstItem?.variant?.image || firstItem?.imageUrl || firstItem?.image || "";
  const foodName = firstItem?.variant?.name || firstItem?.name || "Your meal";

  const handleDismiss = () => {
    if (activeOrder) markOrderPrompted(activeOrder, "dismissed");
    setBannerVisible(false);
  };

  const handleOpenReview = () => {
    if (activeOrder) markOrderPrompted(activeOrder, "prompted");
    setBannerVisible(false);
    setReviewModalOpen(true);
  };

  return (
    <>
      <AnimatePresence>
        {bannerVisible && activeOrder && firstItem && (
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.96 }}
            transition={{ type: "spring", damping: 24, stiffness: 300 }}
            className="fixed inset-x-3 bottom-24 z-[9990] mx-auto max-w-md"
          >
            <div className="overflow-hidden rounded-2xl border border-orange-200/80 dark:border-orange-500/30 bg-white dark:bg-zinc-900 p-4 shadow-2xl shadow-black/15">
              <div className="flex items-start gap-3">
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-orange-50 dark:bg-orange-500/10 flex items-center justify-center">
                  {foodImage ? (
                    <img src={foodImage} alt={foodName} className="h-full w-full object-cover" />
                  ) : (
                    <Star size={22} className="fill-orange-500 text-orange-500" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                    Order Delivered
                  </p>
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-white truncate">
                    How was {foodName}?
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                    Rate your order from {storeName}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleDismiss}
                  aria-label="Dismiss rating prompt"
                  className="rounded-lg bg-zinc-100 dark:bg-zinc-800 p-1.5 text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-white"
                >
                  <X size={15} />
                </button>
              </div>

              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenReview}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-orange-600 py-2.5 text-xs font-bold text-white shadow-sm shadow-orange-600/25 active:scale-[0.98] transition"
                >
                  <Star size={14} className="fill-white text-white" />
                  Rate Order
                </button>
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="rounded-xl bg-zinc-100 dark:bg-zinc-800 px-4 py-2.5 text-xs font-semibold text-zinc-600 dark:text-zinc-300 active:scale-[0.98] transition"
                >
                  Later
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {firstItem && vendorId && (
        <ReviewModal
          isOpen={reviewModalOpen}
          onClose={() => {
            setReviewModalOpen(false);
            setActiveOrder(null);
            queryClient.invalidateQueries({ queryKey: ["userOrders", user?._id || user?.id] });
          }}
          food={{
            ...firstItem,
            foodId: firstItem.foodId || firstItem._id || firstItem.id,
            image: foodImage,
            name: foodName,
          }}
          vendorId={vendorId}
          baseUrl={baseUrl}
        />
      )}
    </>
  );
}
