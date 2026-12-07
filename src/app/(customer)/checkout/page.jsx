"use client";

import { Suspense, useEffect, useState, useRef, useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCart } from "@/app/context/CartContext";
import { Loader2, Bike, MapPin, Clock, DollarSign, TicketPercent, Tag, Wallet, CreditCard, Gift } from "lucide-react";
import { getMyRewardCredits } from "@/app/lib/referralApi";
import { verifyDiscount, getVendorById, getWallet, getPlatformConfig } from "@/app/lib/api";
import { createOrderV2 } from "@/app/lib/orderService";
import { transformCartToOrderV2 } from "@/app/lib/orderTransformers";
import Header2 from "@/app/components/App_Header/Header2";
import toast from "react-hot-toast";
import CheckoutPageSkeleton from "@/app/components/skeleton/CheckoutPageSkeleton";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useApi } from "@/app/context/ApiContext";
import OrderErrorDisplay from "@/app/components/Checkout/OrderErrorDisplay";
import OrderProcessingLoader from "@/app/components/Checkout/OrderProcessingLoader";
import { useCartValidation, CartValidationErrors } from "@/app/components/Cart/CartValidator";
import { useUserStorage } from "@/app/hooks/useUserStorage";
import { useActivePromos } from "@/app/hooks/useActivePromos";
import { usePromoEligibility } from "@/app/hooks/usePromoEligibility";
import { ANALYTICS_EVENTS, trackEvent } from "@/app/lib/analytics/posthog";
import { extractCoarseDeliveryArea, toNumericAmount } from "@/app/lib/analytics/events";

function CheckoutContent() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const selectedRestaurantId = searchParams.get("restaurantId");
  const { cart, clearCart, removeRestaurantFromCart } = useCart();
  const { user: userData, isLoading: isUserLoading } = useUserStorage();
  const [loadingInit, setLoadingInit] = useState(false);
  const submittingRef = useRef(false);
  const [notes, setNotes] = useState({}); // notes per restaurant
  const { baseUrl } = useApi();
  const [isMounted, setIsMounted] = useState(false);

  // V2 API Integration - Enhanced State Management
  const [orderError, setOrderError] = useState(null);
  const [processingStep, setProcessingStep] = useState("validating");
  const [redirectingPayment, setRedirectingPayment] = useState(null);

  // Discount State
  const [couponCode, setCouponCode] = useState("");
  const [appliedDiscount, setAppliedDiscount] = useState(null);
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [platformConfig, setPlatformConfig] = useState(null);
  const [platformConfigStatus, setPlatformConfigStatus] = useState("loading");

  const loadPlatformConfig = useCallback(async () => {
    setPlatformConfigStatus("loading");
    try {
      const res = await getPlatformConfig();
      if (!res?.success || !res?.data) throw new Error("Platform fee configuration is unavailable.");
      setPlatformConfig(res.data);
      setPlatformConfigStatus("ready");
      return true;
    } catch (error) {
      setPlatformConfigStatus("error");
      return false;
    }
  }, []);

  // Wallet State
  const [useWallet, setUseWallet] = useState(false);
  const { data: walletData } = useQuery({
    queryKey: ["userWallet"],
    queryFn: getWallet,
    retry: false,
    staleTime: 1000 * 60 * 5,
  });
  const walletBalance = walletData?.wallet?.balance || 0;

  // Referral Reward Credits State (Food subtotal only)
  const [useRewardCredits, setUseRewardCredits] = useState(false);
  const { data: rewardCreditsData } = useQuery({
    queryKey: ["userRewardCredits"],
    queryFn: getMyRewardCredits,
    retry: false,
    staleTime: 1000 * 60 * 2,
  });
  const availableRewardCredits = Number(rewardCreditsData?.data?.availableNaira || 0);
  const rewardCreditConfig = rewardCreditsData?.data?.config || {};

  // Cart validation hook
  const checkoutCart = useMemo(() => {
    if (!selectedRestaurantId) return cart;
    return cart.filter((item) => (item.vendorId || item.restaurantId) === selectedRestaurantId);
  }, [cart, selectedRestaurantId]);

  const { validateCart, validationErrors, isValid } = useCartValidation(checkoutCart);

  // Generate ONCE per checkout session — only resets if payment method changes
  // or user navigates away and returns.
  const createIdempotencyKey = () =>
    `order_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const idempotencyKey = useRef(createIdempotencyKey());
  const paymentSummaryRef = useRef({
    normalizedWalletBalance: 0,
    finalTotal: 0,
    potentialWalletApplied: 0,
    potentialPaystackRemainder: 0,
    restaurantId: undefined,
  });
  const handleSelectPaymentMethod = useCallback((nextUseWallet) => {
    setUseWallet((prev) => {
      if (prev !== nextUseWallet) {
        idempotencyKey.current = createIdempotencyKey();
        const snap = paymentSummaryRef.current;
        const method = nextUseWallet
          ? (snap.normalizedWalletBalance > 0 && snap.normalizedWalletBalance < snap.finalTotal ? "wallet_paystack_split" : "wallet")
          : "paystack";
        const methodProps = {
          payment_method: method,
          use_wallet: Boolean(nextUseWallet),
          is_split_payment: method === "wallet_paystack_split",
          wallet_amount: nextUseWallet ? toNumericAmount(snap.potentialWalletApplied) : 0,
          paystack_amount: nextUseWallet ? toNumericAmount(snap.potentialPaystackRemainder) : toNumericAmount(snap.finalTotal),
          total_amount: toNumericAmount(snap.finalTotal),
          restaurant_id: snap.restaurantId,
        };
        trackEvent(ANALYTICS_EVENTS.CHECKOUT_PAYMENT_METHOD_SELECTED, methodProps);
        trackEvent(ANALYTICS_EVENTS.PAYMENT_METHOD_SELECTED, methodProps);
      }
      return nextUseWallet;
    });
  }, []);

  const { vendorPromoCount } = useActivePromos();

  useEffect(() => {
    setIsMounted(true);
    loadPlatformConfig();
  }, [loadPlatformConfig]);

  useEffect(() => {
    if (!isMounted || !selectedRestaurantId) return;
    if (cart.length > 0 && checkoutCart.length === 0) {
      toast.error("That restaurant is no longer in your cart.");
      router.replace("/orders?activeTab=cart");
    }
  }, [cart.length, checkoutCart.length, isMounted, router, selectedRestaurantId]);

  useEffect(() => {
    if (!isMounted || selectedRestaurantId || cart.length === 0) return;
    const restaurantCount = new Set(cart.map((item) => item.vendorId || item.restaurantId)).size;
    if (restaurantCount > 1) {
      toast.error("Choose one restaurant to checkout.");
      router.replace("/orders?activeTab=cart");
    }
  }, [cart, isMounted, router, selectedRestaurantId]);

  const defaultAddress = userData?.addresses?.find(a => a.isDefault);

  /* ---------------- CALCULATIONS ---------------- */
  const subtotal = checkoutCart.reduce((sum, item) => sum + (item.price_naira || item.price || 0) * item.quantity, 0);

  // Resolution logic for delivery fees
  const [vendorFeesMap, setVendorFeesMap] = useState({});
  const [vendorFreePromoMap, setVendorFreePromoMap] = useState({});

  useEffect(() => {
    if (checkoutCart.length > 0 && isMounted) {
      const uniqueIds = Array.from(new Set(checkoutCart.map(item => item.vendorId || item.restaurantId)));
      const fetchFees = async () => {
        const fees = {};
        const freePromos = {};
        await Promise.all(uniqueIds.map(async id => {
          try {
            const data = await getVendorById(id);
            const v = data.vendor || data;
            const hasVerifiedVendorPromo = !!v.activeDeliveryPromo?.promoId;
            freePromos[id] = hasVerifiedVendorPromo;
            // Vendor-sponsored promo zeroes the fee only when the backend
            // confirms the promo is currently active and not exhausted.
            const fee = hasVerifiedVendorPromo
              ? 0
              : v.deliveryManagedBy === "vendor"
                ? (v.flatRateDeliveryFee || v.deliveryFee || 0)
                : (v.cityId?.platformDeliveryFee ?? v.deliveryFee ?? 0);
            fees[id] = fee;
          } catch (e) {
            console.error("Fee fetch error:", e);
          }
        }));
        setVendorFeesMap(prev => ({ ...prev, ...fees }));
        setVendorFreePromoMap(prev => ({ ...prev, ...freePromos }));
      };
      fetchFees();
    }
  }, [checkoutCart, isMounted]);

  // One delivery fee per restaurant
  const restaurantDeliveryMap = {};
  checkoutCart.forEach(item => {
    const vId = item.vendorId || item.restaurantId;
    if (!restaurantDeliveryMap[vId]) {
      // Always prefer fresh API-resolved fee over stale cart item value.
      // Cart items store deliveryFee at add-time; vendor promos may have
      // launched since then, making the stored value wrong.
      const freshFee = vendorFeesMap[vId];
      const cartFee = Number(item.deliveryFee || 0);
      restaurantDeliveryMap[vId] = vendorFreePromoMap[vId]
        ? 0
        : freshFee !== undefined
          ? (Number(freshFee) > 0 ? Number(freshFee) : cartFee)
          : cartFee;
    }
  });

  // If user is eligible for platform first-order promo, delivery is ₦0
  // even before order creation. Backend will confirm and enforce this.
  const rawDeliveryFee = Object.values(restaurantDeliveryMap).reduce(
    (sum, fee) => sum + fee,
    0
  );
  const {
    eligible: isPlatformPromoEligible,
    platformPromo,
    isLoading: isPromoLoading,
  } = usePromoEligibility(rawDeliveryFee);
  const deliveryFee = isPlatformPromoEligible ? 0 : rawDeliveryFee;

  // Free delivery promos cover delivery only; service fee still applies when enabled.
  const serviceFee = (() => {
    // If discount already computed service fee, use that snapshot
    if (appliedDiscount?.serviceFee != null) return appliedDiscount.serviceFee;
    // No config yet or fee disabled
    if (!platformConfig?.serviceFeeEnabled) return 0;
    if (platformConfig.serviceFeeType === 'fixed') {
      return platformConfig.serviceFeeValue || 0;
    }
    const pctFee = (subtotal * (platformConfig.serviceFeeValue || 0)) / 100;
    const cap = platformConfig.serviceFeeCap > 0 ? platformConfig.serviceFeeCap : Infinity;
    return Number(Math.min(pctFee, cap).toFixed(2));
  })();

  // Calculate final total (UI ONLY - Backend re-validates)
  // If discount applied, use verified total, otherwise local calc
  const preCreditTotal = appliedDiscount ? appliedDiscount.total : (subtotal + deliveryFee + serviceFee);
  const foodSubtotalAfterDiscount = Math.max(
    0,
    subtotal - Number(appliedDiscount?.discountAmount || 0)
  );
  const rewardCreditBlockedByCoupon =
    Boolean(appliedDiscount && couponCode) && rewardCreditConfig.allowStackWithCoupons === false;
  const maxCreditPerOrder =
    Number(rewardCreditConfig.maxCreditPerOrderNaira || 0) > 0
      ? Number(rewardCreditConfig.maxCreditPerOrderNaira)
      : foodSubtotalAfterDiscount;
  const appliedRewardCredit =
    useRewardCredits &&
    rewardCreditConfig.enabled !== false &&
    !rewardCreditBlockedByCoupon &&
    availableRewardCredits > 0
      ? Math.min(availableRewardCredits, foodSubtotalAfterDiscount, maxCreditPerOrder)
      : 0;
  const finalTotal = Math.max(0, Number((preCreditTotal - appliedRewardCredit).toFixed(2)));
  const normalizedWalletBalance = Math.max(0, Number(walletBalance || 0));
  const potentialWalletApplied = normalizedWalletBalance > 0
    ? Number(Math.min(normalizedWalletBalance, finalTotal).toFixed(2))
    : 0;
  const potentialPaystackRemainder = Math.max(
    0,
    Number((finalTotal - potentialWalletApplied).toFixed(2))
  );
  const walletApplied = useWallet ? potentialWalletApplied : 0;
  const paystackDue = Math.max(0, Number((finalTotal - walletApplied).toFixed(2)));
  const isSplitPayment = walletApplied > 0 && paystackDue > 0;
  const isFullWalletPayment = walletApplied > 0 && paystackDue === 0;

  useEffect(() => {
    if (useWallet && normalizedWalletBalance <= 0) {
      setUseWallet(false);
    }
  }, [useWallet, normalizedWalletBalance]);

  // Track checkout_started once per checkout session once cart & fee config are ready
  const checkoutStartedTrackedRef = useRef(false);
  const checkoutAddressTrackedRef = useRef(null);
  const currentPaymentMethod = isSplitPayment ? "wallet_paystack_split" : isFullWalletPayment ? "wallet" : "paystack";
  const checkoutRestaurantId = selectedRestaurantId || checkoutCart[0]?.vendorId || checkoutCart[0]?.restaurantId;
  const checkoutItemCount = checkoutCart.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0);

  useEffect(() => {
    paymentSummaryRef.current = {
      normalizedWalletBalance,
      finalTotal,
      potentialWalletApplied,
      potentialPaystackRemainder,
      restaurantId: checkoutRestaurantId,
    };
  }, [normalizedWalletBalance, finalTotal, potentialWalletApplied, potentialPaystackRemainder, checkoutRestaurantId]);

  useEffect(() => {
    if (!isMounted || isUserLoading || platformConfigStatus !== "ready" || checkoutCart.length === 0) return;
    if (checkoutStartedTrackedRef.current) return;
    checkoutStartedTrackedRef.current = true;

    trackEvent(
      ANALYTICS_EVENTS.CHECKOUT_STARTED,
      {
        restaurant_id: checkoutRestaurantId,
        cart_subtotal: toNumericAmount(subtotal),
        delivery_fee: toNumericAmount(deliveryFee),
        service_fee: toNumericAmount(serviceFee),
        discount_amount: toNumericAmount(appliedDiscount?.discountAmount || 0),
        reward_credit_amount: toNumericAmount(appliedRewardCredit),
        total_amount: toNumericAmount(finalTotal),
        item_count: checkoutItemCount,
        payment_method: currentPaymentMethod,
        checkout_source: selectedRestaurantId ? "cart_restaurant" : "cart",
        use_wallet: Boolean(useWallet),
        is_split_payment: Boolean(isSplitPayment),
        has_discount: Boolean(appliedDiscount?.discountAmount > 0),
        has_free_delivery_promo: Boolean(isPlatformPromoEligible || Object.values(vendorFreePromoMap).some(Boolean)),
        has_delivery_address: Boolean(defaultAddress),
        ...extractCoarseDeliveryArea(defaultAddress),
      },
      { dedupeKey: `checkout_started:${checkoutRestaurantId || "cart"}`, dedupeWindowMs: 2500 }
    );
  }, [
    isMounted,
    isUserLoading,
    platformConfigStatus,
    checkoutCart.length,
    checkoutRestaurantId,
    subtotal,
    deliveryFee,
    serviceFee,
    appliedDiscount,
    appliedRewardCredit,
    finalTotal,
    checkoutItemCount,
    currentPaymentMethod,
    selectedRestaurantId,
    useWallet,
    isSplitPayment,
    isPlatformPromoEligible,
    vendorFreePromoMap,
    defaultAddress,
  ]);

  useEffect(() => {
    if (!isMounted || !defaultAddress) return;
    const addrKey = String(defaultAddress._id || defaultAddress.id || `${defaultAddress.city || ""}:${defaultAddress.state || ""}`);
    if (!addrKey || checkoutAddressTrackedRef.current === addrKey) return;
    const hadPrevious = Boolean(checkoutAddressTrackedRef.current);
    checkoutAddressTrackedRef.current = addrKey;
    trackEvent(
      hadPrevious ? ANALYTICS_EVENTS.CHECKOUT_DELIVERY_ADDRESS_CHANGED : ANALYTICS_EVENTS.CHECKOUT_DELIVERY_ADDRESS_SELECTED,
      {
        restaurant_id: checkoutRestaurantId,
        ...extractCoarseDeliveryArea(defaultAddress),
      },
      { dedupeKey: `checkout_addr:${addrKey}`, dedupeWindowMs: 2000 }
    );
  }, [isMounted, defaultAddress, checkoutRestaurantId]);

  // Group items by restaurant
  const groupedCart = checkoutCart.reduce((acc, item) => {
    const store = item.storeName || "Unknown Store";
    if (!acc[store]) acc[store] = [];
    acc[store].push(item);
    return acc;
  }, {});

  const getEstimatedTime = (items) => {
    const mins = items.map(i => i.estimatedDeliveryTime?.min || 0);
    const maxs = items.map(i => i.estimatedDeliveryTime?.max || 0);
    if (!mins.length) return null;
    return { min: Math.min(...mins), max: Math.max(...maxs) };
  };

  /* ---------------- DISCOUNT LOGIC ---------------- */
  const handleVerifyCoupon = async () => {
    if (!couponCode.trim()) return;
    setVerifyingCode(true);
    setAppliedDiscount(null);
    try {
      const payload = {
        code: couponCode,
        subtotal,
        deliveryFee,
        phone: defaultAddress?.phone || userData?.phone || "",
        vendorId: checkoutCart[0]?.vendorId || checkoutCart[0]?.restaurantId,
        items: checkoutCart.map(item => ({
          foodId: item.foodId,
          portionId: item.portionId || item.variantId,
          vendorId: item.vendorId || item.restaurantId,
          quantity: item.quantity,
          storeName: item.storeName,
          price_naira: item.price_naira || item.price
        }))
      };
      const res = await verifyDiscount(payload);
      const discountResult = res.data || res;
      setAppliedDiscount(discountResult);
      toast.success(`Coupon Applied: ${discountResult.appliedDiscount?.label || 'Success'}`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Invalid Coupon Code");
      setAppliedDiscount(null);
    } finally {
      setVerifyingCode(false);
    }
  };

  const [showLocationConfirm, setShowLocationConfirm] = useState(false);

  /* ---------------- PAYMENT INITIALIZATION (V2 API) ---------------- */
  const handleConfirmLocation = () => {
    if (!defaultAddress) {
      toast.error("Please set a default delivery address.", { duration: 1500 });
      setTimeout(() => {
        router.push("/profile/address");
      }, 1500);
      return;
    }
    setShowLocationConfirm(true);
  };

  const handleInitializePayment = async () => {
    if (submittingRef.current) return;
    if (platformConfigStatus !== "ready") {
      toast.error("Checkout fees are still loading. Please retry before paying.");
      return;
    }
    setShowLocationConfirm(false);
    // Clear any previous errors
    setOrderError(null);
    
    // 2. Validate cart is not empty
    if (checkoutCart.length === 0) {
      toast.error("Your cart is empty.");
      return;
    }

    submittingRef.current = true;
    setLoadingInit(true);

    try {
      // The backend validates restaurant availability during order creation.
      // Avoid repeating those vendor requests here so Paystack opens sooner.
      setProcessingStep("checking");

      // 5. Transform cart data to V2 format
      setProcessingStep("calculating");

      // Use resolved fees for the payload
      const resolvedCart = checkoutCart.map(item => ({
        ...item,
        deliveryFee: restaurantDeliveryMap[item.vendorId || item.restaurantId] ?? item.deliveryFee
      }));

      const deliveryAddress = {
        addressLine: defaultAddress.addressLine
          || defaultAddress.address || "",
        cityName: defaultAddress.city
          || defaultAddress.cityName || "",
        stateName: defaultAddress.state
          || defaultAddress.stateName || "",
        cityId: defaultAddress.cityId || "",
        stateId: defaultAddress.stateId || "",
        name: defaultAddress.name
          || (userData?.firstname
            ? `${userData.firstname} ${userData.lastname || ""}`.trim()
            : "Customer"),
        phone: defaultAddress.phone
          || userData?.phone || "",
        // ADD: coordinates if available
        ...(defaultAddress.coordinates?.lat && {
          coordinates: {
            lat: defaultAddress.coordinates.lat,
            lng: defaultAddress.coordinates.lng,
          }
        }),
      };

      const orderPayload = {
        ...transformCartToOrderV2(
          resolvedCart,
          deliveryAddress,
          userData?.phone,
          userData?.email,
          userData
        ),
        idempotencyKey: idempotencyKey.current,
        notes
      };

      // Add Wallet / Split Payment Flag
      if (useWallet) {
        if (normalizedWalletBalance <= 0) {
          throw new Error("Your wallet balance is ₦0. Please pay with Paystack or fund your wallet.");
        }
        orderPayload.useWallet = true;
        orderPayload.walletAmount = walletApplied;
      }

      // Inject Discount Code if valid
      if (appliedDiscount && couponCode) {
        orderPayload.discountCode = couponCode;
      }

      // Inject Reward Credits flag (strictly capped to food subtotal on backend)
      if (useRewardCredits && appliedRewardCredit > 0) {
        orderPayload.useRewardCredits = true;
      }

      // 6. Create order using V2 API
      setProcessingStep("preparing");
      trackEvent(
        ANALYTICS_EVENTS.CHECKOUT_PAYMENT_INITIATED,
        {
          restaurant_id: checkoutRestaurantId,
          cart_subtotal: toNumericAmount(subtotal),
          delivery_fee: toNumericAmount(deliveryFee),
          service_fee: toNumericAmount(serviceFee),
          discount_amount: toNumericAmount(appliedDiscount?.discountAmount || 0),
          reward_credit_amount: toNumericAmount(appliedRewardCredit),
          total_amount: toNumericAmount(finalTotal),
          item_count: checkoutItemCount,
          payment_method: currentPaymentMethod,
          use_wallet: Boolean(useWallet),
          is_split_payment: Boolean(isSplitPayment),
          wallet_amount: toNumericAmount(walletApplied),
          paystack_amount: toNumericAmount(paystackDue),
          has_discount: Boolean(appliedDiscount?.discountAmount > 0),
          ...extractCoarseDeliveryArea(defaultAddress),
        },
        { dedupeKey: `checkout_pay_init:${idempotencyKey.current}`, dedupeWindowMs: 2000 }
      );
      const response = await createOrderV2(orderPayload);

      // 7. Handle Response (Redirect to Paystack OR Success)
      const isSuccess = response?.success || response?.status === true || response?.status === "success";

      if (response?.paymentStatus === "paid" || (isSuccess && !response?.authorization_url)) {
        // Wallet / Immediate Payment Success
        queryClient.invalidateQueries({ queryKey: ["userWallet"] });
        if (selectedRestaurantId && removeRestaurantFromCart) removeRestaurantFromCart(selectedRestaurantId);
        else clearCart({ reason: "order_completed" });
        const confirmedOrderId = response.order?.orderId || response.orderId;
        trackEvent(
          ANALYTICS_EVENTS.CHECKOUT_COMPLETED,
          {
            order_id: confirmedOrderId,
            restaurant_id: checkoutRestaurantId,
            cart_subtotal: toNumericAmount(response.order?.subtotal ?? subtotal),
            delivery_fee: toNumericAmount(response.order?.deliveryFee ?? deliveryFee),
            service_fee: toNumericAmount(response.order?.serviceFee ?? serviceFee),
            discount_amount: toNumericAmount(appliedDiscount?.discountAmount || 0),
            total_amount: toNumericAmount(response.order?.total ?? finalTotal),
            item_count: checkoutItemCount,
            payment_method: "wallet",
            use_wallet: true,
            is_split_payment: false,
            ...extractCoarseDeliveryArea(defaultAddress),
          },
          { dedupeKey: `checkout_completed:${confirmedOrderId || idempotencyKey.current}`, dedupeWindowMs: 5000 }
        );
        toast.success("Order Placed Successfully! 🎉", { duration: 3000 });

        const paramOrderId = response.order?.orderId || response.orderId;
        setTimeout(() => {
          if (paramOrderId) {
            router.push(`/track-orders/${paramOrderId}`);
          } else {
            router.push("/orders");
          }
        }, 1500);
      } else if (response?.authorization_url) {
        if (response.orderId) {
          sessionStorage.setItem("pendingOrderId", response.orderId);
        }

        // Keep the full-screen processing modal visible in "Opening Secure Payment"
        // state so the customer never sees a confusing blank gap or double-taps Pay.
        setProcessingStep("redirecting");
        setRedirectingPayment({
          url: response.authorization_url,
          orderId: response.orderId || null,
        });

        window.location.href = response.authorization_url;
        return;
      } else {
        throw new Error("Payment initialization failed - unknown response status");
      }
    } catch (err) {
      console.error("Order Creation Error:", err);
      setRedirectingPayment(null);

      // Set error for display
      let errorMessage = "Failed to initialize payment";

      if (err.response?.data?.error) {
        errorMessage = err.response.data.error;
      } else if (err.response?.data?.message) {
        errorMessage = err.response.data.message;
      } else if (err.message && !err.message.includes("status code")) {
        errorMessage = err.message;
      }

      // Handle specific wallet errors with actionable guidance
      if (errorMessage.includes("Wallet not found")) {
        toast.error("Wallet not found. Please fund your wallet first.", { duration: 5000 });
        setTimeout(() => router.push("/user/wallet"), 2000);
      } else if (errorMessage.includes("Insufficient wallet balance")) {
        const match = errorMessage.match(/₦([\d,]+)/g);
        const balanceInfo = match ? ` You need ${match[1]} but have ${match[0]}.` : "";
        toast.error(`Insufficient wallet balance.${balanceInfo} Redirecting to wallet...`, { duration: 5000 });
        setTimeout(() => router.push("/user/wallet"), 2500);
      } else if (errorMessage.includes("Email required")) {
        toast.error("Email is required. Please update your profile.", { duration: 5000 });
        setTimeout(() => router.push("/profile"), 2000);
      } else {
        // Show generic toast notification
        toast.error(errorMessage, { duration: 4000 });
      }

      setOrderError(errorMessage);
      const failureCategory = errorMessage.includes("Wallet not found")
        ? "wallet_not_found"
        : errorMessage.includes("Insufficient wallet balance")
          ? "insufficient_wallet_balance"
          : errorMessage.includes("Email required")
            ? "email_required"
            : err.response?.status === 503
              ? "timeout"
              : "initialization_failed";
      trackEvent(ANALYTICS_EVENTS.CHECKOUT_PAYMENT_FAILED, {
        restaurant_id: checkoutRestaurantId,
        payment_method: currentPaymentMethod,
        total_amount: toNumericAmount(finalTotal),
        use_wallet: Boolean(useWallet),
        is_split_payment: Boolean(isSplitPayment),
        failure_stage: "initialization",
        failure_reason_category: failureCategory,
      });
    } finally {
      submittingRef.current = false;
      setLoadingInit(false);
    }
  };

  /* ---------------- UI STATES ---------------- */
  if (!isMounted || isUserLoading) return <CheckoutPageSkeleton />;

  /* ---------------- JSX ---------------- */
  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 pb-16 transition-colors duration-300">
      <Header2 />

      {/* Order Error Display */}
      <OrderErrorDisplay
        error={orderError}
        onRetry={handleInitializePayment}
        onClose={() => setOrderError(null)}
      />

      {/* Processing Loader (stays open smoothly through Paystack handoff) */}
      {(loadingInit || redirectingPayment) && (
        <OrderProcessingLoader
          currentStep={redirectingPayment ? "redirecting" : processingStep}
          redirectUrl={redirectingPayment?.url || null}
          orderId={redirectingPayment?.orderId || null}
          onCancelRedirect={() => {
            setRedirectingPayment(null);
            setLoadingInit(false);
          }}
        />
      )}

      {/* Location Confirmation Modal */}
      <AnimatePresence>
        {showLocationConfirm && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowLocationConfirm(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="bg-white dark:bg-zinc-900 rounded-[2.5rem] p-8 w-full max-w-sm text-center relative z-10 shadow-2xl overflow-hidden"
            >
              <div className="absolute top-0 left-0 w-full h-2 bg-orange-500" />
              <div className="mx-auto w-16 h-16 bg-orange-50 dark:bg-orange-500/10 rounded flex items-center justify-center mb-6">
                <MapPin className="text-orange-500" size={32} />
              </div>
              <h3 className="text-xl font-black text-gray-900 dark:text-white uppercase italic leading-tight">Confirm Location</h3>
              <p className="text-[11px] font-bold text-gray-400 dark:text-zinc-500 uppercase tracking-widest mt-2 mb-6">
                Is your delivery address correct?
                <span className="block mt-2 text-zinc-900 dark:text-zinc-100 text-xs normal-case font-black italic">
                  {defaultAddress?.addressLine}, {defaultAddress?.city}
                </span>
              </p>
              {isSplitPayment && (
                <div className="mb-6 rounded-xl bg-orange-50 dark:bg-orange-500/10 border border-orange-200/70 dark:border-orange-500/20 px-3 py-2 text-xs font-semibold text-orange-700 dark:text-orange-300">
                  Split Payment: ₦{walletApplied.toLocaleString()} Wallet + ₦{paystackDue.toLocaleString()} Paystack
                </div>
              )}

              <div className="grid gap-3">
                <button
                  onClick={handleInitializePayment}
                  className="w-full py-4 bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-400 hover:to-orange-600 text-white rounded font-black text-xs uppercase tracking-[0.2em] shadow-xl shadow-orange-500/25 active:scale-95 transition-all"
                >
                  Yes, Proceed
                </button>
                <button
                  onClick={() => router.push("/profile/address")}
                  className="w-full py-4 bg-orange-50 dark:bg-orange-500/10 text-orange-600 rounded font-black text-xs uppercase tracking-[0.2em] active:scale-95 transition-all border border-orange-100 dark:border-orange-500/20"
                >
                  No, Change It
                </button>
                <button
                  onClick={() => setShowLocationConfirm(false)}
                  className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-2 hover:text-zinc-600 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <div className="max-w-xl mx-auto p-2 space-y-2">
        {/* Cart Validation Errors */}
        {validationErrors.length > 0 && (
          <CartValidationErrors
            errors={validationErrors}
            onFixItem={(index) => {
              // Navigate to cart or show item details
              router.push("/orders?activeTab=cart");
            }}
          />
        )}

        {/* Address */}
        <div className={`bg-white dark:bg-zinc-900 rounded md:p-4 p-2 flex gap-3 border transition-all duration-300 ${!defaultAddress ? "border-red-200 dark:border-red-500/50 shadow-red-100 dark:shadow-red-900/10" : "border-orange-100/90 dark:border-zinc-800 hover:border-orange-300 dark:hover:border-orange-500/40"}`}>
          <div className={`${!defaultAddress ? "bg-red-50 dark:bg-red-500/10" : "bg-orange-50 dark:bg-orange-500/10"} p-2 rounded h-fit`}>
            <MapPin className={`${!defaultAddress ? "text-red-500" : "text-orange-500"}`} size={20} />
          </div>
          {defaultAddress ? (
            <div className="flex-1">
              <div className="flex justify-between items-start">
                <div>
                  <p className="font-medium text-zinc-900 dark:text-white">Delivery Address</p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                    {defaultAddress.addressLine}, {defaultAddress.city}, {defaultAddress.state}
                  </p>
                </div>
                <button
                  onClick={() => router.push("/profile/address")}
                  className="text-[10px] font-bold text-orange-600 uppercase tracking-wider bg-orange-50 dark:bg-orange-500/10 px-2 py-1 rounded"
                >
                  Change
                </button>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col gap-2">
              <p className="text-sm font-bold text-red-600">Delivery Address Required</p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">You need to set a default delivery address to place an order.</p>
              <button
                onClick={() => router.push("/profile/address")}
                className="mt-1 w-full bg-red-50 dark:bg-red-500/10 text-red-600 py-2 rounded-xl font-bold text-xs uppercase tracking-wider border border-red-100 dark:border-red-500/20 hover:bg-red-100 transition-colors"
              >
                + Add Address
              </button>
            </div>
          )}
        </div>

        {/* Delivery Info */}
        {/* <div className="bg-white dark:bg-zinc-900 rounded md:p-4 p-2 flex gap-3 items-center border border-zinc-50 dark:border-zinc-800 hover:border-orange-200 dark:hover:border-orange-500/30 transition-all duration-300">
          <div className="bg-orange-50 dark:bg-orange-500/10 p-2 rounded-xl">
            <Bike className="text-orange-500" size={20} />
          </div>
          <div>
            <p className="font-medium text-zinc-900 dark:text-white">Delivery Fee</p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">Charged once per restaurant in your cart</p>
          </div>
        </div> */}

        {/* Payment Method Selection */}
        <div className="bg-white dark:bg-zinc-900 rounded p-4 border border-orange-100/90 dark:border-zinc-800 space-y-3">
          <h3 className="font-bold text-zinc-900 dark:text-white text-sm flex items-center gap-2">
            <CreditCard size={18} className="text-orange-500" /> Payment Method
          </h3>

          {/* Paystack Option */}
          <div
            onClick={() => handleSelectPaymentMethod(false)}
            className={`flex items-center justify-between p-3 rounded border cursor-pointer transition-all ${!useWallet ? "border-orange-500 bg-orange-50 dark:bg-orange-500/10" : "border-zinc-100 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800"
              }`}
          >
            <div className="flex items-center gap-3">
              <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${!useWallet ? "border-orange-600" : "border-zinc-300 dark:border-zinc-600"
                }`}>
                {!useWallet && <div className="w-2 h-2 bg-orange-600 rounded-full" />}
              </div>
              <div>
                <p className="font-bold text-sm text-zinc-900 dark:text-white">Pay with Card / Transfer</p>
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                  Pay full ₦{finalTotal.toLocaleString()} via Paystack
                </p>
              </div>
            </div>
          </div>

          {/* Wallet / Split Payment Option */}
          <div
            onClick={() => {
              if (normalizedWalletBalance > 0) handleSelectPaymentMethod(true);
              else toast.error("Your wallet balance is ₦0. Fund your wallet or pay with Paystack.");
            }}
            className={`flex items-center justify-between p-3 rounded border transition-all ${useWallet ? "border-orange-500 bg-orange-50 dark:bg-orange-500/10" : "border-zinc-100 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800"
              } ${normalizedWalletBalance <= 0 ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}
          >
            <div className="flex items-center gap-3">
              <div className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${useWallet ? "border-orange-600" : "border-zinc-300 dark:border-zinc-600"
                }`}>
                {useWallet && <div className="w-2 h-2 bg-orange-600 rounded-full" />}
              </div>
              <div>
                <p className="font-bold text-sm text-zinc-900 dark:text-white flex items-center flex-wrap gap-1.5">
                  {normalizedWalletBalance > 0 && normalizedWalletBalance < finalTotal
                    ? "Wallet + Paystack Split"
                    : "Pay with Wallet"}
                  <span className="text-orange-600">
                    ({walletData ? `₦${normalizedWalletBalance.toLocaleString()}` : "Loading..."})
                  </span>
                </p>
                {normalizedWalletBalance <= 0 ? (
                  <p className="text-[10px] text-red-500 font-bold">Wallet balance is ₦0</p>
                ) : normalizedWalletBalance < finalTotal ? (
                  <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                    Use ₦{potentialWalletApplied.toLocaleString()} from wallet + pay remaining ₦{potentialPaystackRemainder.toLocaleString()} via Paystack
                  </p>
                ) : (
                  <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                    Covers 100% of this order instantly
                  </p>
                )}
              </div>
            </div>
            <Wallet size={18} className={`shrink-0 ${useWallet ? "text-orange-600" : "text-zinc-400 dark:text-zinc-500"}`} />
          </div>
        </div>

        {/* Items Grouped by Restaurant */}
        {Object.entries(groupedCart).map(([storeName, items]) => {
          const estTime = getEstimatedTime(items);
          return (
            <div key={storeName} className="bg-white dark:bg-zinc-900 p-4 rounded space-y-3 border border-orange-100/80 dark:border-zinc-800 hover:shadow-md transition-all duration-300">
              <div className="flex justify-between items-center mb-2 pb-2 border-b border-zinc-50 dark:border-zinc-800/50">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white uppercase tracking-tight italic">{storeName}</h3>
                <div className="text-xs text-zinc-500 dark:text-zinc-400 flex flex-col items-end">
                  <span className="flex items-center gap-1 font-bold text-orange-600">
                    ₦{restaurantDeliveryMap[items[0].vendorId || items[0].restaurantId]?.toLocaleString()}
                  </span>
                  {/* {estTime && (
                    <span className="flex items-center gap-1 mt-1 font-medium bg-zinc-50 dark:bg-zinc-800 px-2 py-0.5 rounded-full text-[10px]">
                      <Clock size={10} className="text-orange-500" /> {estTime.min}-{estTime.max} mins
                    </span>
                  )} */}
                </div>
              </div>

              {/* Items */}
              {items.map((item, index) => {
                const isCombo = item.type === "combo" || (!item.foodId && (item.comboId || item.variantId));
                const itemKey = isCombo
                  ? `checkout-combo-${item.comboId || item.variantId}-${index}`
                  : `checkout-item-${item.foodId}-${item.portionId}-${index}`;

                return (
                  <div key={itemKey} className="flex gap-3 border-b border-b-zinc-50 dark:border-b-zinc-800/50 last:border-0 pb-3 items-center group">

                    <div className="relative overflow-hidden rounded bg-zinc-100 dark:bg-zinc-800">
                      <img src={item.image_url || item.image || "/placeholder.jpg"} alt={item.name} className="w-12 h-12 object-cover transition-transform group-hover:scale-110" />
                    </div>
                    <div className="flex-1 flex flex-col gap-0.5 min-w-0">
                      <p className="text-sm text-zinc-900 dark:text-white font-semibold uppercase italic leading-tight break-words">{item.name}</p>
                      {isCombo ? (
                        <p className="text-[10px] text-orange-500 font-black uppercase tracking-widest">Bundle Deal</p>
                      ) : item.portion_label && (
                        <p className="text-[10px] text-orange-500 font-black uppercase tracking-widest">{item.portion_label}</p>
                      )}

                      <p className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate font-bold uppercase tracking-tighter">{item.storeName}</p>
                      {(item.selected_options || []).length > 0 && (
                        <div className="mt-1 space-y-0.5">
                          <p className="text-[9px] font-black uppercase tracking-widest text-zinc-400">Each order includes</p>
                          {(item.selected_options || []).map((option, optionIndex) => (
                            <p key={`${option.option_id || option.label}-${optionIndex}`} className="text-[10px] font-medium text-zinc-600 dark:text-zinc-300">
                              {option.group_name ? `${option.group_name}: ` : ""}{Number(option.quantity) || 1} × {option.label}
                            </p>
                          ))}
                        </div>
                      )}
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">₦{((item.price_naira || item.price || 0) * item.quantity).toLocaleString()}</p>
                    </div>
                    <div className="bg-orange-50 dark:bg-orange-500/10 px-2 py-1 rounded">
                      <span className="text-sm font-black text-orange-600 italic">x{item.quantity}</span>
                    </div>
                  </div>
                );
              })}

              {/* Notes */}
              <div className="pt-3">
                <label className="mb-2 block text-[13px] font-medium text-zinc-500 dark:text-zinc-400">
                  Add a note for this restaurant
                </label>
                <textarea
                  rows={4}
                  placeholder="Example: please make it spicy, no onions, or call before delivery."
                  value={notes[storeName] || ""}
                  onChange={(e) => setNotes({ ...notes, [storeName]: e.target.value })}
                  className="w-full min-h-24 resize-none rounded border-2 border-orange-200 bg-orange-50/50 p-4 text-sm font-medium text-zinc-900 shadow-inner outline-none transition-all placeholder:text-zinc-500 focus:border-orange-500 focus:bg-white focus:ring-4 focus:ring-orange-100 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-white dark:placeholder:text-zinc-400 dark:focus:bg-zinc-900 dark:focus:ring-orange-500/10"
                />
              </div>
            </div>
          );
        })}

        {/* Promo Code Section */}
        <div className="bg-white dark:bg-zinc-900 rounded p-4 border border-orange-100/90 dark:border-zinc-800">
          <div className="flex items-center gap-2 mb-3">
            <TicketPercent className="text-orange-500" size={18} />
            <h3 className="text-sm font-bold text-zinc-900 dark:text-white">Promo Code</h3>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Enter code"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value)}
              className="flex-1 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded px-4 py-2.5 text-sm uppercase tracking-wider font-semibold placeholder:normal-case placeholder:font-normal focus:outline-none focus:border-orange-500 transition-colors text-zinc-900 dark:text-zinc-100"
            />
            <button
              onClick={handleVerifyCoupon}
              disabled={verifyingCode || !couponCode}
              className="bg-orange-600 text-white px-5 rounded text-xs font-bold uppercase tracking-wider hover:bg-orange-700 active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-sm shadow-orange-500/20"
            >
              {verifyingCode ? <Loader2 className="animate-spin" size={16} /> : "Apply"}
            </button>
          </div>
          {appliedDiscount && (
            <div className="mt-3 bg-green-50 dark:bg-green-500/10 text-green-700 dark:text-green-400 text-xs p-2.5 rounded flex items-center gap-2 border border-green-100 dark:border-green-500/20">
              <Tag size={14} />
              <span className="font-bold">{appliedDiscount.appliedDiscount?.label} applied!</span>
              <span className="ml-auto font-black">-₦{appliedDiscount.discountAmount.toLocaleString()}</span>
            </div>
          )}
        </div>

        {/* Platform Promo Context */}
        {isPlatformPromoEligible && platformPromo && (
          <div className="flex items-start gap-3 p-3 rounded bg-green-500/10 border border-green-500/20">
            <div className="w-8 h-8 rounded-xl bg-green-500/20 flex items-center justify-center shrink-0">
              <span className="text-base">🎁</span>
            </div>
            <div>
              <p className="text-[11px] font-black text-green-400 uppercase tracking-widest leading-none mb-0.5">
                Free Delivery Slot Applied
              </p>
              <p className="text-[11px] text-green-400/80 font-medium leading-snug">
                Free delivery is available for the first {platformPromo.totalSlots?.toLocaleString()} eligible first orders.{" "}
                {platformPromo.slotsRemaining?.toLocaleString()} spots remaining.
              </p>
            </div>
          </div>
        )}

        {/* Vendor Promo Context — shown when a vendor is running sponsored free delivery */}
        {!isPlatformPromoEligible && deliveryFee === 0 && rawDeliveryFee > 0 && (
          <div className="flex items-start gap-3 p-3 rounded bg-orange-500/10 border border-orange-500/20">
            <div className="w-8 h-8 rounded-xl bg-orange-500/20 flex items-center justify-center shrink-0">
              <span className="text-base">🏪</span>
            </div>
            <div>
              <p className="text-[11px] font-black text-orange-400 uppercase tracking-widest leading-none mb-0.5">
                Sponsored Free Delivery
              </p>
              <p className="text-[11px] text-orange-400/80 font-medium leading-snug">
                This restaurant is covering your delivery fee today.
              </p>
            </div>
          </div>
        )}

        {/* MelaChow Reward Credits Toggle (Food Subtotal Only) */}
        {availableRewardCredits > 0 && rewardCreditConfig.enabled !== false && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-500/30 dark:bg-emerald-500/10">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                  <Gift size={17} />
                </div>
                <div>
                  <p className="text-xs font-bold text-zinc-900 dark:text-white">
                    Use MelaChow Reward Credits (₦{availableRewardCredits.toLocaleString()} available)
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                    {rewardCreditBlockedByCoupon
                      ? "Remove your coupon code to use reward credits on this order."
                      : `Applies to food subtotal only (saves ₦${Math.min(availableRewardCredits, foodSubtotalAfterDiscount, maxCreditPerOrder).toLocaleString()}).`}
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={useRewardCredits && !rewardCreditBlockedByCoupon}
                disabled={rewardCreditBlockedByCoupon || foodSubtotalAfterDiscount <= 0}
                onChange={(e) => setUseRewardCredits(e.target.checked)}
                aria-label="Apply MelaChow Reward Credits"
                className="h-5 w-5 shrink-0 accent-emerald-600"
              />
            </div>
          </div>
        )}

        {/* Summary */}
        <div className="bg-zinc-900 dark:bg-zinc-800 rounded p-4 space-y-3 shadow-xl border-t-2 border-t-orange-500">
          <div className="flex justify-between items-center text-sm">
            <span className="flex items-center gap-1 font-semibold text-zinc-400 uppercase tracking-widest text-[10px]">Subtotal</span>
            <span className="text-white font-medium">₦{subtotal.toLocaleString()}</span>
          </div>
          <div className="flex justify-between items-center text-sm">
            <span className="flex items-center gap-1.5 font-semibold text-zinc-400 uppercase tracking-widest text-[10px]">
              Delivery Fee
              {isPlatformPromoEligible && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-green-500/20 text-green-400 text-[8px] font-black uppercase tracking-widest">
                  🎁 Promo
                </span>
              )}
              {!isPlatformPromoEligible && Object.keys(restaurantDeliveryMap).some(
                id => vendorFreePromoMap[id]
              ) && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-orange-500/20 text-orange-400 text-[8px] font-black uppercase tracking-widest">
                  🏪 Sponsored
                </span>
              )}
            </span>
            <div className="flex items-center gap-2">
              {deliveryFee === 0 && rawDeliveryFee > 0 && (
                <span className="text-zinc-500 line-through text-xs">
                  ₦{rawDeliveryFee.toLocaleString()}
                </span>
              )}
              <span className={`font-medium ${deliveryFee === 0 ? "text-green-400" : "text-white"}`}>
                {deliveryFee === 0 ? "Free" : `₦${deliveryFee.toLocaleString()}`}
              </span>
            </div>
          </div>
          <div className="flex justify-between items-center text-sm">
            <span className="flex items-center gap-1 font-semibold text-zinc-400 uppercase tracking-widest text-[10px]">Service Fee</span>
            {platformConfigStatus === "loading" ? (
              <span className="text-zinc-400 font-medium">Loading…</span>
            ) : platformConfigStatus === "error" ? (
              <button type="button" onClick={loadPlatformConfig} className="text-orange-500 font-semibold">Retry</button>
            ) : serviceFee > 0 ? (
              <span className="text-white font-medium">₦{serviceFee.toLocaleString()}</span>
            ) : (
              <span className="text-green-400 font-semibold">Free</span>
            )}
          </div>
          {appliedDiscount && (
            <div className="flex justify-between items-center text-sm">
              <span className="flex items-center gap-1 font-semibold text-green-400 uppercase tracking-widest text-[10px]">Discount</span>
              <span className="text-green-400 font-medium">-₦{appliedDiscount.discountAmount.toLocaleString()}</span>
            </div>
          )}
          {appliedRewardCredit > 0 && (
            <div className="flex justify-between items-center text-sm">
              <span className="flex items-center gap-1 font-semibold text-emerald-400 uppercase tracking-widest text-[10px]">Reward Credits (Food)</span>
              <span className="text-emerald-400 font-medium">-₦{appliedRewardCredit.toLocaleString()}</span>
            </div>
          )}
          <div className="border-t border-white/10 pt-3 flex justify-between items-center text-lg font-bold">
            <span className="flex items-center gap-1 font-semibold text-white uppercase italic">Total</span>
            <span className="text-orange-500 italic">₦{finalTotal.toLocaleString()}</span>
          </div>
          {walletApplied > 0 && (
            <div className="border-t border-white/10 pt-3 space-y-1.5 text-sm">
              <div className="flex justify-between items-center">
                <span className="font-semibold text-orange-400 uppercase tracking-widest text-[10px]">
                  Wallet Applied
                </span>
                <span className="text-orange-400 font-semibold">
                  -₦{walletApplied.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="font-semibold text-zinc-300 uppercase tracking-widest text-[10px]">
                  Due via Paystack
                </span>
                <span className={`font-bold ${paystackDue === 0 ? "text-green-400" : "text-white"}`}>
                  {paystackDue === 0 ? "₦0 (Paid by Wallet)" : `₦${paystackDue.toLocaleString()}`}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Pay Button */}
        <div className="fixed bottom-0 left-0 right-0 bg-white/80 dark:bg-zinc-900/80 backdrop-blur-xl border-t border-zinc-100 dark:border-zinc-800 p-2 shadow-[0_-8px_30px_rgb(0,0,0,0.04)] z-40">
          <motion.button
            whileHover={{ scale: 1.02, y: -2 }}
            whileTap={{ scale: 0.98 }}
            onClick={!defaultAddress ? () => router.push("/profile/address") : handleConfirmLocation}
            disabled={loadingInit || checkoutCart.length === 0 || isPromoLoading || platformConfigStatus !== "ready"}
            className={`max-w-xl mx-auto w-full py-4 rounded font-black text-lg flex items-center justify-center gap-2 active:scale-95 transition-all shadow-[0_20px_40px_-10px_rgba(249,115,22,0.35)] ${!defaultAddress ? "bg-red-500 text-white shadow-red-200" : "bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-400 hover:to-orange-600 text-white"}`}
          >
            {loadingInit ? (
              <>
                <Loader2 className="animate-spin" size={24} />
                <span className="uppercase tracking-[0.2em]">Processing…</span>
              </>
            ) : !defaultAddress ? (
              <div className="flex items-center justify-center w-full px-6 italic">
                <span className="uppercase tracking-tight">Set Address to Continue</span>
              </div>
            ) : isSplitPayment ? (
              <div className="flex items-center justify-between w-full px-6 italic">
                <div className="flex flex-col items-start leading-tight">
                  <span className="uppercase tracking-tight text-sm sm:text-base text-white">
                    Pay via Paystack
                  </span>
                  <span className="text-[10px] font-semibold not-italic text-orange-100">
                    + ₦{walletApplied.toLocaleString()} from Wallet
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-1.5 h-6 bg-white/40 rounded-full" />
                  <span className="text-white tabular-nums">₦{paystackDue.toLocaleString()}</span>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between w-full px-8 italic">
                <span className="uppercase tracking-tight text-white">
                  {isFullWalletPayment ? "Pay with Wallet" : "Pay Now"}
                </span>
                <div className="flex items-center gap-3">
                  <div className="w-1.5 h-6 bg-white/40 rounded-full" />
                  <span className="text-white tabular-nums">₦{finalTotal.toLocaleString()}</span>
                </div>
              </div>
            )}
          </motion.button>
        </div>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<CheckoutPageSkeleton />}>
      <CheckoutContent />
    </Suspense>
  );
}
