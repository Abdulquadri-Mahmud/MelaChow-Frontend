"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CreditCard,
  Filter,
  Flame,
  Loader2,
  MapPin,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { goApi } from "@/lib/api/go";
import { useUserStorage } from "@/app/hooks/useUserStorage";
import DeliveryPinField from "@/app/components/DeliveryPinField";
import AddressAutocomplete from "@/app/components/AddressAutocomplete";
import { getDeliveryPosition, reverseGeocodeWithOpenStreetMap } from "@/app/lib/deliveryGeolocation";
import LocalMarketsDirectory from "@/app/components/go/LocalMarketsDirectory";
import MarketStorefrontHeader from "@/app/components/go/MarketStorefrontHeader";
import StoreClosedBottomSheet from "@/app/components/go/StoreClosedBottomSheet";

const CART_KEY = "melachow-go-shop-cart-v1";
const GO_CATEGORIES_CACHE_KEY = "melachow_go_shop_categories_v1";

const readCachedGoCategories = () => {
  if (typeof window === "undefined") return { data: undefined, savedAt: 0 };
  try {
    const raw = window.localStorage.getItem(GO_CATEGORIES_CACHE_KEY);
    if (!raw) return { data: undefined, savedAt: 0 };
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.categories) && parsed.categories.length > 0) {
      return { data: parsed.categories, savedAt: Number(parsed.savedAt) || 0 };
    }
  } catch {}
  return { data: undefined, savedAt: 0 };
};

const writeCachedGoCategories = (categories) => {
  if (typeof window === "undefined" || !Array.isArray(categories)) return;
  try {
    window.localStorage.setItem(
      GO_CATEGORIES_CACHE_KEY,
      JSON.stringify({ categories, savedAt: Date.now() })
    );
  } catch {}
};
const naira = (kobo) => `₦${Math.round(Number(kobo || 0) / 100).toLocaleString()}`;
const availabilityInfo = (product) => {
  const rows = product.branchProducts || [];
  if (!rows.length) return { status: "limited", label: "Confirmation required", tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300" };
  if (rows.some((bp) => bp.availabilityStatus === "available")) return { status: "available", label: "Available", tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300" };
  if (rows.some((bp) => bp.availabilityStatus === "limited")) return { status: "limited", label: "Confirmation required", tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300" };
  return { status: "unavailable", label: "Currently unavailable", tone: "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400" };
};
const getProductVariants = (product) => {
  if (!Array.isArray(product?.variants)) return [];
  return product.variants.filter((v) => v && v.id && v.label && Number(v.priceKobo) > 0);
};
const lowestPriceKobo = (product) => {
  const variants = getProductVariants(product).filter((v) => v.isAvailable !== false);
  if (variants.length > 0) {
    return Math.min(...variants.map((v) => Number(v.priceKobo)));
  }
  const prices = (product.branchProducts || []).map((bp) => Number(bp.price || 0)).filter((v) => v > 0);
  return prices.length ? Math.min(...prices) : 0;
};

const categoryIconEmoji = (name = "") => {
  const n = name.toLowerCase();
  if (n.includes("produce") || n.includes("fresh") || n.includes("veg")) return "🧺";
  if (n.includes("dairy") || n.includes("bakery") || n.includes("bread")) return "🥛";
  if (n.includes("pantry") || n.includes("food") || n.includes("rice")) return "🌾";
  if (n.includes("snack") || n.includes("drink") || n.includes("bev")) return "🥤";
  if (n.includes("house") || n.includes("clean")) return "🧴";
  if (n.includes("auto") || n.includes("car")) return "🛢️";
  return "🛒";
};

export default function GoShopPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user: profileUser } = useUserStorage();
  const cachedCats = useMemo(() => readCachedGoCategories(), []);
  const {
    data: categories = [],
    isLoading: categoriesLoading,
    isError: categoriesError,
  } = useQuery({
    queryKey: ["go_shop_categories"],
    queryFn: async () => {
      const res = await goApi.categories();
      const list = Array.isArray(res?.categories) ? res.categories : [];
      if (list.length > 0) writeCachedGoCategories(list);
      return list;
    },
    initialData: cachedCats.data,
    initialDataUpdatedAt: cachedCats.savedAt || 0,
    staleTime: 1000 * 60 * 5, // Refresh every 5 minutes
    gcTime: Infinity,
    retry: 2,
    refetchOnReconnect: true,
    refetchOnWindowFocus: false,
  });

  const [products, setProducts] = useState([]);
  const [markets, setMarkets] = useState([]);
  const [marketsLoading, setMarketsLoading] = useState(true);
  const [selectedMarketId, setSelectedMarketId] = useState("");
  const [browseAllCatalogue, setBrowseAllCatalogue] = useState(false);
  const [closedSheetOpen, setClosedSheetOpen] = useState(false);
  const [showStickyMarketBar, setShowStickyMarketBar] = useState(false);
  const searchInputRef = useRef(null);
  const marketTabsSentinelRef = useRef(null);
  const [addresses, setAddresses] = useState([]);
  const [isGuest, setIsGuest] = useState(false);
  const [walletKobo, setWalletKobo] = useState(null);
  const [addressId, setAddressId] = useState("");
  const [showAddAddress, setShowAddAddress] = useState(false);
  const [newAddressLine, setNewAddressLine] = useState("");
  const [newAddressCoords, setNewAddressCoords] = useState(null);
  const [newAddressCity, setNewAddressCity] = useState("");
  const [newAddressState, setNewAddressState] = useState("");
  const [locatingPin, setLocatingPin] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState("recommended");
  const [priceBand, setPriceBand] = useState("any");
  const [showFilters, setShowFilters] = useState(false);
  const [showAllProducts, setShowAllProducts] = useState(false);
  const [cart, setCart] = useState([]);
  const cartHydratedRef = useRef(false);
  const [instructions, setInstructions] = useState("");
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [selectedVariantQty, setSelectedVariantQty] = useState({});
  const [singleItemQty, setSingleItemQty] = useState(1);
  const [productNote, setProductNote] = useState("");
  const [requestOpen, setRequestOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [custom, setCustom] = useState({
    itemName: "",
    description: "",
    quantity: 1,
    preferredBrand: "",
    maximumBudgetNaira: "",
    image: "",
    instructions: "",
  });
  const [review, setReview] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState("paystack");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(CART_KEY) || "[]");
      if (Array.isArray(saved) && saved.length > 0) setCart(saved);
    } catch { }
    cartHydratedRef.current = true;
    try {
      const params = new URLSearchParams(window.location.search);
      const urlMarket = params.get("market");
      if (urlMarket) setSelectedMarketId(urlMarket);
      if (params.get("all") === "1") setBrowseAllCatalogue(true);
      if (params.get("openCart") === "1") {
        setCartOpen(true);
        params.delete("openCart");
        const clean = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ""}`;
        window.history.replaceState({}, "", clean);
      }
    } catch { }
  }, []);

  useEffect(() => {
    if (!cartHydratedRef.current) return;
    try { window.localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch { }
  }, [cart]);

  // Hydrate default address from profileUser immediately when available
  useEffect(() => {
    const profileAddrs = Array.isArray(profileUser?.addresses) ? profileUser.addresses : [];
    if (profileAddrs.length > 0 && addresses.length === 0) {
      setAddresses(profileAddrs);
      const preferred = profileAddrs.find((a) => a.isDefault) || profileAddrs[0];
      if (preferred) setAddressId(preferred.id || preferred._id || "");
    }
  }, [profileUser, addresses.length]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [prodRes, mktRes] = await Promise.all([
          goApi.products(),
          goApi.markets().catch(() => ({ markets: [] })),
        ]);
        if (!active) return;
        setProducts(prodRes.products || []);
        setMarkets(mktRes.markets || []);
      } catch (err) {
        if (active) setError(err.response?.data?.message || "Could not load MelaChow Go Shop catalogue.");
      } finally {
        if (active) {
          setLoading(false);
          setMarketsLoading(false);
        }
      }

      try {
        const [addrRes, walletRes] = await Promise.all([
          goApi.myAddresses().catch((err) => {
            if ([401, 403].includes(Number(err?.response?.status))) throw err;
            return null;
          }),
          goApi.myWallet(),
        ]);
        if (!active) return;
        const rows = addrRes?.addresses || addrRes?.data || [];
        if (rows.length > 0) {
          setAddresses(rows);
          const preferred = rows.find((a) => a.isDefault) || rows[0];
          if (preferred) setAddressId(preferred.id || preferred._id);
        }
        const bal = walletRes?.balance ?? walletRes?.data?.balance ?? walletRes?.wallet?.balance;
        if (bal != null && Number.isFinite(Number(bal))) setWalletKobo(Number(bal));
      } catch (err) {
        if (active && [401, 403].includes(Number(err?.response?.status))) setIsGuest(true);
      }
    })();
    return () => { active = false; };
  }, []);

  const captureInlineDeliveryPin = async () => {
    setLocatingPin(true);
    try {
      const { coords } = await getDeliveryPosition();
      const pin = { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy };
      setNewAddressCoords(pin);
      try {
        const resolved = await reverseGeocodeWithOpenStreetMap(pin);
        setNewAddressLine((curr) => resolved.addressLine || curr);
        if (resolved.city) setNewAddressCity(resolved.city);
        if (resolved.state) setNewAddressState(resolved.state);
        toast.success("Location captured!");
      } catch {
        toast.success("GPS pin captured. Enter your street address.");
      }
    } catch (err) {
      toast.error(err?.message || "Could not capture your GPS location.");
    } finally {
      setLocatingPin(false);
    }
  };

  const handleSaveInlineAddress = async () => {
    if (!newAddressLine.trim() || !newAddressCoords) {
      toast.error("Please capture your delivery pin and enter your address.");
      return;
    }
    setSavingAddress(true);
    try {
      const res = await goApi.saveAddress({
        addressLine: newAddressLine.trim(),
        formattedAddress: newAddressLine.trim(),
        city: newAddressCity || "Lagos",
        state: newAddressState || "Lagos",
        coordinates: { lat: Number(newAddressCoords.lat), lng: Number(newAddressCoords.lng) },
        isDefault: addresses.length === 0,
      });
      const updated = res?.addresses || res?.data || [];
      if (Array.isArray(updated) && updated.length > 0) {
        setAddresses(updated);
        const newest = updated[updated.length - 1];
        setAddressId(newest?.id || newest?._id || "");
      } else if (res?.address) {
        const nextList = [...addresses, res.address];
        setAddresses(nextList);
        setAddressId(res.address.id || res.address._id || "");
      }
      queryClient.invalidateQueries({ queryKey: ["userProfile"] });
      setShowAddAddress(false);
      setNewAddressLine("");
      setNewAddressCoords(null);
      toast.success("Delivery address saved!");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not save address.");
    } finally {
      setSavingAddress(false);
    }
  };

  const activeFilterCount =
    (inStockOnly ? 1 : 0) + (sortBy !== "recommended" ? 1 : 0) + (priceBand !== "any" ? 1 : 0);

  const resetFilters = () => {
    setInStockOnly(false);
    setSortBy("recommended");
    setPriceBand("any");
  };

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = products.filter((p) => {
      if (categoryId && p.categoryId !== categoryId) return false;
      if (q && !`${p.name} ${p.brand || ""} ${p.description || ""}`.toLowerCase().includes(q)) return false;
      const avail = availabilityInfo(p).status;
      if (inStockOnly && avail === "unavailable") return false;
      if (priceBand !== "any") {
        const priceNaira = Number(lowestPriceKobo(p) || 0) / 100;
        if (priceBand === "under_1000" && priceNaira >= 1000) return false;
        if (priceBand === "1000_5000" && (priceNaira < 1000 || priceNaira > 5000)) return false;
        if (priceBand === "over_5000" && priceNaira <= 5000) return false;
      }
      return true;
    });
    if (sortBy === "price_asc") {
      return [...list].sort((a, b) => Number(lowestPriceKobo(a) || 0) - Number(lowestPriceKobo(b) || 0));
    }
    if (sortBy === "price_desc") {
      return [...list].sort((a, b) => Number(lowestPriceKobo(b) || 0) - Number(lowestPriceKobo(a) || 0));
    }
    if (sortBy === "name_asc") {
      return [...list].sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
    }
    return list;
  }, [products, categoryId, query, inStockOnly, priceBand, sortBy]);

  const visibleProducts = showAllProducts ? filteredProducts : filteredProducts.slice(0, 12);
  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + Number(item.quantity || 1), 0), [cart]);
  const estimatedSubtotal = useMemo(() => cart.reduce((sum, item) => {
    if (item.productId) return sum + Number(item.unitPriceKobo || 0) * Number(item.quantity || 1);
    return sum + Number(item.maximumBudgetKobo || 0);
  }, 0), [cart]);

  const openProductModal = (product) => {
    setSelectedProduct(product);
    setProductNote("");
    const variants = getProductVariants(product);
    if (variants.length > 0) {
      // Pre-fill quantities for any variants of this product already in the cart
      const initial = {};
      for (const v of variants) {
        const existing = cart.find((c) => c.productId === product.id && c.variantId === v.id);
        if (existing) initial[v.id] = Number(existing.quantity || 1);
      }
      setSelectedVariantQty(initial);
    } else {
      setSelectedVariantQty({});
      const existingSingle = cart.find((c) => c.productId === product.id && !c.variantId);
      setSingleItemQty(existingSingle ? Math.max(1, Number(existingSingle.quantity || 1)) : 1);
      if (existingSingle?.instructions) setProductNote(existingSingle.instructions);
    }
  };

  const toggleVariantSelection = (variant) => {
    if (variant.isAvailable === false) return;
    setSelectedVariantQty((prev) => {
      const next = { ...prev };
      if (next[variant.id] > 0) {
        delete next[variant.id];
      } else {
        next[variant.id] = 1;
      }
      return next;
    });
  };

  const adjustVariantQty = (variantId, delta) => {
    setSelectedVariantQty((prev) => {
      const nextQty = Math.max(0, Number(prev[variantId] || 0) + delta);
      const next = { ...prev };
      if (nextQty === 0) delete next[variantId];
      else next[variantId] = nextQty;
      return next;
    });
  };

  const addSelectedVariantsToCart = (product, itemInstructions = "") => {
    const variants = getProductVariants(product);
    const chosen = variants.filter((v) => Number(selectedVariantQty[v.id] || 0) > 0);
    if (chosen.length === 0) return;

    setCart((prev) => {
      // Update or add every selected variant; remove variants of this product that were unchecked
      const chosenIds = new Set(chosen.map((v) => v.id));
      const kept = prev.filter((item) => !(item.productId === product.id && item.variantId && !chosenIds.has(item.variantId)));
      let next = [...kept];
      for (const variant of chosen) {
        const qty = Number(selectedVariantQty[variant.id] || 1);
        const key = `${product.id}::${variant.id}`;
        const existingIdx = next.findIndex((i) => i.key === key);
        const entry = {
          key,
          productId: product.id,
          variantId: variant.id,
          variantLabel: variant.label,
          itemName: product.name,
          unit: variant.label,
          image: product.image,
          quantity: qty,
          unitPriceKobo: Number(variant.priceKobo),
          instructions: itemInstructions || (existingIdx >= 0 ? next[existingIdx].instructions : ""),
        };
        if (existingIdx >= 0) next[existingIdx] = entry;
        else next.push(entry);
      }
      return next;
    });
    setSelectedProduct(null);
  };

  const addCatalogueItem = (product, itemInstructions = "", qty = 1, { replaceQty = false } = {}) => {
    const avail = availabilityInfo(product);
    if (avail.status === "unavailable") return;
    const safeQty = Math.max(1, Number(qty || 1));
    const price = lowestPriceKobo(product);
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id && !i.variantId);
      if (existing) {
        return prev.map((i) =>
          i.productId === product.id && !i.variantId
            ? {
                ...i,
                quantity: replaceQty ? safeQty : Number(i.quantity || 1) + safeQty,
                instructions: itemInstructions || i.instructions,
              }
            : i
        );
      }
      return [...prev, {
        key: product.id,
        productId: product.id,
        variantId: null,
        variantLabel: null,
        itemName: product.name,
        unit: product.unit,
        image: product.image,
        quantity: safeQty,
        unitPriceKobo: price,
        instructions: itemInstructions,
      }];
    });
  };

  const updateCartQty = (key, delta) => {
    setCart((prev) => prev.map((i) => i.key === key ? { ...i, quantity: Math.max(0, Number(i.quantity) + delta) } : i).filter((i) => i.quantity > 0));
  };

  const handleCustomPhoto = (file) => {
    if (!file) return;
    if (file.size > 1_500_000) {
      setError("Custom item photo must be under 1.5MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setCustom((c) => ({ ...c, image: String(reader.result || "") }));
    reader.readAsDataURL(file);
  };

  const addCustomItem = (e) => {
    e.preventDefault();
    const budgetKobo = Math.round(Number(custom.maximumBudgetNaira) * 100);
    if (!custom.itemName.trim() || !Number.isFinite(budgetKobo) || budgetKobo <= 0) {
      setError("Enter a custom item name and a valid maximum budget in Naira.");
      return;
    }
    setError("");
    setCart((prev) => [...prev, {
      key: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productId: null,
      itemName: custom.itemName.trim(),
      description: custom.description.trim(),
      quantity: Math.max(1, Number(custom.quantity || 1)),
      preferredBrand: custom.preferredBrand.trim(),
      maximumBudgetKobo: budgetKobo,
      image: custom.image.trim(),
      instructions: custom.instructions.trim(),
    }]);
    setCustom({ itemName: "", description: "", quantity: 1, preferredBrand: "", maximumBudgetNaira: "", image: "", instructions: "" });
    setRequestOpen(false);
    setCartOpen(true);
  };

  const buildShopOrderItems = () =>
    cart.map((item) =>
      item.productId
        ? {
            productId: item.productId,
            ...(item.variantId ? { variantId: item.variantId, variantLabel: item.variantLabel || item.unit } : {}),
            quantity: item.quantity,
            instructions: item.instructions || "",
          }
        : {
            itemName: item.itemName,
            description: item.description,
            quantity: item.quantity,
            preferredBrand: item.preferredBrand,
            maximumBudgetKobo: String(item.maximumBudgetKobo),
            image: item.image,
            instructions: item.instructions,
          }
    );

  const prepareCheckout = async () => {
    if (isGuest) {
      const returnPath = "/go/shop?openCart=1";
      try { window.sessionStorage.setItem("melachow_post_login_redirect", returnPath); } catch {}
      router.push(`/auth/signin?redirect=${encodeURIComponent(returnPath)}`);
      return;
    }
    if (!cart.length || !addressId) {
      const msg = "Add at least one item and select a saved delivery address.";
      setError(msg);
      toast.error(msg);
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const items = buildShopOrderItems();
      const result = await goApi.quoteShopOrder({ addressId, items, instructions });
      setReview(result);
    } catch (err) {
      const msg = err.response?.data?.message || "Could not prepare checkout. Please try again.";
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const payOrder = async () => {
    if (!review) return;
    setSubmitting(true);
    setError("");
    try {
      let orderId = review.order?.id;
      if (!orderId) {
        const idempotencyKey =
          review.idempotencyKey || `shop-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        const created = await goApi.createShopOrder({
          idempotencyKey,
          addressId,
          items: buildShopOrderItems(),
          instructions,
        });
        orderId = created.order?.id;
        if (!orderId) throw new Error("Order could not be created.");
        setReview((prev) => (prev ? { ...prev, idempotencyKey, order: created.order } : prev));
      }
      const result = await goApi.initializeShopPayment(orderId, { paymentMethod });
      if (result.payment?.authorizationUrl) {
        window.location.href = result.payment.authorizationUrl;
        return;
      }
      if (result.payment?.paid) {
        setCart([]);
        try { window.localStorage.removeItem(CART_KEY); } catch { }
        router.push(`/go/orders/${orderId}?type=shop`);
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || "Could not initialize payment.";
      setError(msg);
      toast.error(msg);
      setSubmitting(false);
    }
  };

  const selectedMarket = useMemo(
    () => markets.find((m) => m.id === selectedMarketId) || null,
    [markets, selectedMarketId]
  );

  // Auto-open the slide-up Closed sheet when landing on a closed market
  useEffect(() => {
    if (selectedMarket && selectedMarket.isOpen === false) {
      setClosedSheetOpen(true);
    } else {
      setClosedSheetOpen(false);
    }
  }, [selectedMarket?.id, selectedMarket?.isOpen]);

  // Show compact sticky marketer header + category tabs once user scrolls past hero
  useEffect(() => {
    if (!selectedMarket || typeof window === "undefined") {
      setShowStickyMarketBar(false);
      return;
    }
    const sentinel = marketTabsSentinelRef.current;
    if (!sentinel) return;

    const handleScroll = () => {
      const rect = sentinel.getBoundingClientRect();
      setShowStickyMarketBar(rect.top <= 0);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [selectedMarket?.id]);

  const selectMarket = (market) => {
    setSelectedMarketId(market.id);
    setBrowseAllCatalogue(false);
    setCategoryId("");
    setQuery("");
    if (market.isOpen === false) setClosedSheetOpen(true);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("market", market.id);
      url.searchParams.delete("all");
      window.history.replaceState({}, "", url.toString());
    }
  };

  const leaveMarketToDirectory = () => {
    setSelectedMarketId("");
    setBrowseAllCatalogue(false);
    setClosedSheetOpen(false);
    setCategoryId("");
    setQuery("");
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("market");
      url.searchParams.delete("all");
      window.history.replaceState({}, "", url.toString());
    }
  };

  // Products scoped to the selected market (falls back to branch products if source has none tagged yet)
  const marketScopedProducts = useMemo(() => {
    if (!selectedMarket) return products;
    const exact = products.filter((p) =>
      (p.branchProducts || []).some((bp) => (bp.fulfillmentSourceId || bp.fulfillmentSource?.id) === selectedMarket.id)
    );
    if (exact.length > 0) return exact;
    return products.filter((p) =>
      (p.branchProducts || []).some((bp) => bp.branchId === selectedMarket.branchId)
    );
  }, [products, selectedMarket]);

  // Group filtered products by category for the clean Chowdeck-style 3-across storefront rows
  const groupedMarketCategories = useMemo(() => {
    if (!selectedMarket) return [];
    const map = new Map();
    const q = query.trim().toLowerCase();
    for (const p of marketScopedProducts) {
      if (categoryId && p.categoryId !== categoryId) continue;
      if (q && !`${p.name} ${p.brand || ""} ${p.unit || ""}`.toLowerCase().includes(q)) continue;
      const cid = p.categoryId || "other";
      const cname = p.category?.name || "Featured Items";
      if (!map.has(cid)) map.set(cid, { id: cid, name: cname, items: [] });
      map.get(cid).items.push(p);
    }
    return Array.from(map.values());
  }, [selectedMarket, marketScopedProducts, categoryId, query]);

  const marketCategoriesList = useMemo(() => {
    if (!selectedMarket) return [];
    const seen = new Map();
    for (const p of marketScopedProducts) {
      const cid = p.categoryId || "other";
      const cname = p.category?.name || "Featured Items";
      if (!seen.has(cid)) seen.set(cid, { id: cid, name: cname });
    }
    return Array.from(seen.values());
  }, [selectedMarket, marketScopedProducts]);

  const selectedAddressObj = addresses.find((a) => String(a.id || a._id) === String(addressId)) || addresses[0];
  const showMarketsDirectory = !selectedMarket && !browseAllCatalogue && (marketsLoading || markets.length > 0);

  if (showMarketsDirectory) {
    return (
      <>
        <LocalMarketsDirectory
          markets={markets}
          loading={marketsLoading}
          selectedAddressLabel={selectedAddressObj?.addressLine || selectedAddressObj?.label || ""}
          onBack={() => {
            if (typeof window !== "undefined" && window.history.length > 1) router.back();
            else router.push("/home");
          }}
          onSelectMarket={selectMarket}
          cartCount={cartCount}
          onOpenCart={() => {
            setBrowseAllCatalogue(true);
            setCartOpen(true);
          }}
        />
      </>
    );
  }

  return (
    <main className="min-h-screen bg-zinc-50 pb-36 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      {selectedMarket ? (
        <MarketStorefrontHeader
          market={selectedMarket}
          onBack={leaveMarketToDirectory}
          onFocusSearch={() => searchInputRef.current?.focus()}
          cartCount={cartCount}
          onOpenCart={() => setCartOpen(true)}
        />
      ) : (
        <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
          <div className="mx-auto flex max-w-3xl items-center justify-between px-3 py-2.5">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (markets.length > 0) {
                    leaveMarketToDirectory();
                  } else if (typeof window !== "undefined" && window.history.length > 1) {
                    router.back();
                  } else {
                    router.push("/home");
                  }
                }}
                className="grid h-8 w-8 place-items-center rounded-full bg-zinc-100 text-zinc-900 transition hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-100"
                aria-label="Go back"
              >
                <ArrowLeft size={16} />
              </button>
              <div>
                <p className="text-[10px] font-bold text-orange-600">MelaChow Go</p>
                <h1 className="text-base font-extrabold leading-tight">Shop</h1>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/go/orders"
                className="rounded-full border border-zinc-200 px-2.5 py-1 text-[11px] font-bold hover:border-orange-400 dark:border-zinc-700"
              >
                Orders
              </Link>
              <div className="relative inline-flex shrink-0">
                <button
                  type="button"
                  onClick={() => setCartOpen(true)}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-orange-600 text-white shadow-sm transition hover:bg-orange-700"
                  aria-label="Open shopping cart"
                >
                  <ShoppingCart size={18} />
                </button>
                {cartCount > 0 && (
                  <span className="pointer-events-none absolute -right-1 -top-1 z-10 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-zinc-900 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white dark:bg-white dark:text-zinc-900 dark:ring-zinc-950">
                    {cartCount}
                  </span>
                )}
              </div>
            </div>
          </div>
        </header>
      )}

      {/* Compact Fixed Header + Category Tabs when scrolled past the Market Hero */}
      {selectedMarket && showStickyMarketBar && (
        <div className="fixed inset-x-0 top-0 z-30 border-b border-zinc-200/80 bg-white/95 shadow-xs backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-3 py-2.5">
            <button
              type="button"
              onClick={leaveMarketToDirectory}
              aria-label="Back to markets"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-zinc-100 text-zinc-900 transition hover:bg-zinc-200 dark:bg-zinc-800 dark:text-white"
            >
              <ArrowLeft size={17} />
            </button>

            <h2 className="min-w-0 flex-1 truncate text-center text-base font-extrabold tracking-tight text-zinc-900 dark:text-white">
              {selectedMarket.name}
            </h2>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  searchInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                  setTimeout(() => searchInputRef.current?.focus(), 250);
                }}
                aria-label="Search market items"
                className="grid h-9 w-9 place-items-center rounded-full bg-zinc-100 text-zinc-900 transition hover:bg-zinc-200 dark:bg-zinc-800 dark:text-white"
              >
                <Search size={17} />
              </button>
              {cartCount > 0 && (
                <button
                  type="button"
                  onClick={() => setCartOpen(true)}
                  aria-label="Open cart"
                  className="inline-flex h-9 items-center gap-1 rounded-full bg-[#FF6B00] px-2.5 text-xs font-bold text-white shadow-xs"
                >
                  <ShoppingBag size={14} />
                  <span>{cartCount}</span>
                </button>
              )}
            </div>
          </div>

          {marketCategoriesList.length > 0 && (
            <div className="no-scrollbar mx-auto flex max-w-3xl items-center gap-5 overflow-x-auto px-4">
              <button
                type="button"
                onClick={() => setCategoryId("")}
                className={`relative shrink-0 py-2.5 text-xs font-bold transition ${
                  categoryId === ""
                    ? "text-zinc-900 dark:text-white"
                    : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
              >
                All
                {categoryId === "" && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-zinc-900 dark:bg-white" />
                )}
              </button>
              {marketCategoriesList.map((cat) => {
                const active = categoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`relative shrink-0 py-2.5 text-xs font-bold transition ${
                      active
                        ? "text-zinc-900 dark:text-white"
                        : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                    }`}
                  >
                    {cat.name}
                    {active && (
                      <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-zinc-900 dark:bg-white" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Sentinel & Inline Category Text Tabs right below Market Hero */}
      {selectedMarket && (
        <div ref={marketTabsSentinelRef} className="h-px w-full" />
      )}
      {selectedMarket && marketCategoriesList.length > 0 && (
        <div className="border-b border-zinc-200/80 bg-white dark:border-zinc-800 dark:bg-zinc-950">
          <div className="no-scrollbar mx-auto flex max-w-3xl items-center gap-5 overflow-x-auto px-4">
            <button
              type="button"
              onClick={() => setCategoryId("")}
              className={`relative shrink-0 py-3 text-xs font-bold transition ${
                categoryId === ""
                  ? "text-zinc-900 dark:text-white"
                  : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              All
              {categoryId === "" && (
                <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-zinc-900 dark:bg-white" />
              )}
            </button>
            {marketCategoriesList.map((cat) => {
              const active = categoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryId(cat.id)}
                  className={`relative shrink-0 py-3 text-xs font-bold transition ${
                    active
                      ? "text-zinc-900 dark:text-white"
                      : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                  }`}
                >
                  {cat.name}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-zinc-900 dark:bg-white" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="mx-auto max-w-3xl px-3 pt-3">
        {/* Generic Hero Banner only shown in combined catalogue view */}
        {!selectedMarket && (
          <section className="relative isolate overflow-hidden rounded-2xl border border-zinc-200 bg-white p-3.5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
            <div className="absolute inset-y-0 right-0 -z-20 w-[56%] sm:w-[48%]">
              <Image src="/go/shop-hero.jpg" alt="Everyday essentials delivered" fill priority sizes="(max-width: 640px) 60vw, 45vw" className="object-cover object-center" />
            </div>
            <div className="absolute inset-0 -z-10 bg-gradient-to-r from-white via-white/95 to-transparent dark:from-zinc-900 dark:via-zinc-900/92 dark:to-transparent" />
            <div className="max-w-[62%] sm:max-w-sm">
              <h2 className="text-lg font-extrabold leading-tight text-zinc-900 dark:text-white sm:text-2xl">
                Your Everyday Essentials <span className="text-orange-600">Delivered!</span>
              </h2>
              <p className="mt-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 sm:text-xs">
                Shop fresh essentials from partnered local markets and stores.
              </p>
              <div className="mt-2 h-1 w-16 rounded-full bg-orange-600" />
            </div>
          </section>
        )}

        {/* Search + Filter */}
        <div className="mt-3 flex items-center gap-2">
          <label className="relative flex-1">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              ref={searchInputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={selectedMarket ? `Search in ${selectedMarket.name}...` : "Search for products..."}
              className="h-9 w-full rounded-full border border-zinc-200 bg-white pl-9 pr-3 text-xs outline-none placeholder:text-zinc-400 focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </label>
          <button
            type="button"
            onClick={() => setShowFilters(true)}
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[11px] font-bold transition ${
              activeFilterCount > 0
                ? "border-orange-500 bg-orange-50 text-orange-600 dark:bg-orange-950/50 dark:text-orange-300"
                : "border-zinc-200 bg-white text-zinc-700 hover:border-orange-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
            }`}
          >
            <Filter size={13} />
            <span>Filter</span>
            {activeFilterCount > 0 && (
              <span className="grid h-4 min-w-4 place-items-center rounded-full bg-orange-600 px-1 text-[10px] font-extrabold text-white">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Active Filter Chips (only shown when user has applied filters/sorting) */}
        {activeFilterCount > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {sortBy !== "recommended" && (
              <button
                type="button"
                onClick={() => setSortBy("recommended")}
                className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 text-[11px] font-bold text-orange-700 dark:border-orange-900/60 dark:bg-orange-950/40 dark:text-orange-300"
              >
                <span>
                  {sortBy === "price_asc"
                    ? "Price: Low to High"
                    : sortBy === "price_desc"
                      ? "Price: High to Low"
                      : "Name: A – Z"}
                </span>
                <X size={11} />
              </button>
            )}
            {priceBand !== "any" && (
              <button
                type="button"
                onClick={() => setPriceBand("any")}
                className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 text-[11px] font-bold text-orange-700 dark:border-orange-900/60 dark:bg-orange-950/40 dark:text-orange-300"
              >
                <span>
                  {priceBand === "under_1000"
                    ? "Under ₦1,000"
                    : priceBand === "1000_5000"
                      ? "₦1,000 – ₦5,000"
                      : "₦5,000+"}
                </span>
                <X size={11} />
              </button>
            )}
            {inStockOnly && (
              <button
                type="button"
                onClick={() => setInStockOnly(false)}
                className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 text-[11px] font-bold text-orange-700 dark:border-orange-900/60 dark:bg-orange-950/40 dark:text-orange-300"
              >
                <span>In Stock Only</span>
                <X size={11} />
              </button>
            )}
            <button
              type="button"
              onClick={resetFilters}
              className="px-1.5 text-[11px] font-bold text-zinc-500 hover:text-orange-600 dark:text-zinc-400"
            >
              Clear all
            </button>
          </div>
        )}

        {/* Filter & Sort Bottom Sheet Modal */}
        {showFilters && (
          <div
            className="fixed inset-0 z-[10005] flex items-end justify-center bg-black/55 backdrop-blur-[2px] p-0 sm:items-center sm:p-4"
            onClick={() => setShowFilters(false)}
          >
            <div
              className="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl dark:bg-zinc-900 sm:rounded-3xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Sheet Header */}
              <div className="flex shrink-0 items-center justify-between border-b border-zinc-100 px-5 py-4 dark:border-zinc-800">
                <div>
                  <h3 className="text-base font-extrabold text-zinc-900 dark:text-white">Filter &amp; Sort</h3>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Refine your MelaChow Go shopping catalogue</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowFilters(false)}
                  aria-label="Close filters"
                  className="grid h-8 w-8 place-items-center rounded-full bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-100"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Sheet Body */}
              <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
                {/* Sort By */}
                <div>
                  <p className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Sort By
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: "recommended", label: "Recommended" },
                      { id: "price_asc", label: "Price: Low to High" },
                      { id: "price_desc", label: "Price: High to Low" },
                      { id: "name_asc", label: "Name: A – Z" },
                    ].map((opt) => {
                      const active = sortBy === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSortBy(opt.id)}
                          className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${
                            active
                              ? "border-orange-500 bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300"
                              : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-200"
                          }`}
                        >
                          <span>{opt.label}</span>
                          {active && <Check size={14} className="shrink-0 text-orange-600" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Price Range */}
                <div>
                  <p className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Price Range
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: "any", label: "Any price" },
                      { id: "under_1000", label: "Under ₦1,000" },
                      { id: "1000_5000", label: "₦1,000 – ₦5,000" },
                      { id: "over_5000", label: "₦5,000+" },
                    ].map((opt) => {
                      const active = priceBand === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setPriceBand(opt.id)}
                          className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                            active
                              ? "border-orange-600 bg-orange-600 text-white"
                              : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-orange-300 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-200"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* In Stock Toggle */}
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950/60">
                  <div>
                    <p className="text-xs font-extrabold text-zinc-900 dark:text-white">In Stock Only</p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Only show items currently available for shopping
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={inStockOnly}
                    onClick={() => setInStockOnly((v) => !v)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      inStockOnly ? "bg-orange-600" : "bg-zinc-300 dark:bg-zinc-700"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        inStockOnly ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Sheet Footer */}
              <div className="flex shrink-0 items-center gap-2.5 border-t border-zinc-100 bg-white px-5 py-3.5 dark:border-zinc-800 dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={resetFilters}
                  disabled={activeFilterCount === 0}
                  className="h-11 rounded-full border border-zinc-200 px-5 text-xs font-extrabold text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => setShowFilters(false)}
                  className="h-11 flex-1 rounded-full bg-orange-600 text-xs font-extrabold text-white shadow-md shadow-orange-600/20 transition hover:bg-orange-700"
                >
                  Show {filteredProducts.length} {filteredProducts.length === 1 ? "Product" : "Products"}
                </button>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
            <span>{error}</span>
            <button type="button" onClick={() => setError("")} aria-label="Dismiss error"><X size={14} /></button>
          </div>
        )}

        {/* Shop Categories — shown in combined catalogue view; market storefront uses sticky text tabs */}
        {!selectedMarket && (
        <section className="mt-4">
          {categoriesLoading || (categoriesError && categories.length === 0) ? (
            <div className="mt-1 sm:mt-2">
              <div className="mb-2.5 flex items-center justify-between px-1 sm:mb-4">
                <div className="flex items-center gap-2.5 sm:gap-3">
                  <div className="h-10 w-10 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-800 sm:h-12 sm:w-12" />
                  <div className="space-y-2">
                    <div className="h-5 w-40 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
                    <div className="h-3 w-32 animate-pulse rounded bg-zinc-100 dark:bg-zinc-800" />
                  </div>
                </div>
              </div>
              <div className="relative -mx-2">
                <div className="no-scrollbar flex gap-3 overflow-x-auto overscroll-x-contain px-3 pb-3 pt-1.5 sm:gap-4 sm:px-4 sm:pb-6 sm:pt-2">
                  {[...Array(6)].map((_, i) => (
                    <div key={i} className="flex min-w-[64px] flex-col items-center gap-2 sm:min-w-[85px] sm:gap-3">
                      <div className="h-16 w-16 animate-pulse rounded-[22px] bg-zinc-200 dark:bg-zinc-800 sm:h-20 sm:w-20 sm:rounded-[28px]" />
                      <div className="h-3 w-16 animate-pulse rounded bg-zinc-100 dark:bg-zinc-800" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-1 sm:mt-2">
              <div className="mb-2.5 flex items-center justify-between px-1 sm:mb-4">
                <div className="flex items-center gap-2.5 sm:gap-3">
                  <div className="relative">
                    <div className="absolute inset-0 rounded-full bg-orange-500/20 blur-lg" />
                    <div className="relative rounded-xl bg-orange-500 p-2 sm:rounded-2xl sm:p-2.5">
                      <Flame className="h-5 w-5 fill-white/20 text-white sm:h-6 sm:w-6" />
                    </div>
                  </div>
                  <div>
                    <h2 className="text-lg font-black italic uppercase leading-none tracking-tighter text-zinc-900 dark:text-white sm:text-2xl">
                      Explore <span className="text-orange-600">Categories</span>
                    </h2>
                    <p className="mt-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-zinc-400 sm:mt-1 sm:text-xs sm:tracking-[0.15em]">
                      Shop everyday essentials
                    </p>
                  </div>
                </div>
              </div>

              <div className="relative -mx-2">
                {/* Subtle Side Fades for scroll indication */}
                <div className="pointer-events-none absolute bottom-0 left-0 top-0 z-10 w-6 bg-gradient-to-r from-zinc-50 to-transparent dark:from-zinc-950 sm:w-12" />
                <div className="pointer-events-none absolute bottom-0 right-0 top-0 z-10 w-6 bg-gradient-to-l from-zinc-50 to-transparent dark:from-zinc-950 sm:w-12" />

                <div className="no-scrollbar flex snap-x gap-3 overflow-x-auto overscroll-x-contain px-3 pb-2 pt-1 sm:gap-4 sm:px-4 sm:pt-2">
                  {categories.map((cat, idx) => {
                    const active = categoryId === cat.id;
                    return (
                      <motion.button
                        key={cat.id}
                        type="button"
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.04, duration: 0.4 }}
                        whileHover={{ y: -5, scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => setCategoryId((prev) => (prev === cat.id ? "" : cat.id))}
                        className="group flex min-w-[64px] shrink-0 snap-center flex-col items-center gap-2 sm:min-w-[85px] sm:gap-3"
                      >
                        <div className="relative">
                          <div
                            className={`absolute inset-0 rounded-[22px] blur-xl transition-all duration-500 sm:rounded-[30px] ${
                              active
                                ? "scale-110 bg-orange-500/30 opacity-100"
                                : "bg-orange-400/25 opacity-0 group-hover:scale-105 group-hover:opacity-100 dark:bg-orange-500/20"
                            }`}
                          />
                          <div
                            className={`relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-[22px] border transition-all duration-300 sm:h-20 sm:w-20 sm:rounded-[28px] ${
                              active
                                ? "translate-y-[-2px] border-orange-400 bg-orange-500"
                                : "border-orange-100/80 bg-white shadow-[0_5px_14px_rgba(249,115,22,0.14)] group-hover:border-orange-300 group-hover:shadow-[0_8px_18px_rgba(249,115,22,0.24)] dark:border-orange-500/20 dark:bg-zinc-900 dark:shadow-[0_5px_16px_rgba(0,0,0,0.32)] dark:group-hover:border-orange-400/60"
                            }`}
                          >
                            {cat.image ? (
                              <img
                                src={cat.image}
                                alt={cat.name}
                                className="h-full w-full rounded-[22px] object-cover p-1 sm:rounded-[28px] sm:p-1.5"
                              />
                            ) : (
                              <span className="text-2xl">{categoryIconEmoji(cat.name)}</span>
                            )}
                            {active && (
                              <motion.div
                                layoutId="activeGoCategoryDot"
                                className="absolute right-2 top-2 z-10 h-2.5 w-2.5 rounded-full bg-white"
                              />
                            )}
                          </div>
                        </div>
                        <span
                          className={`line-clamp-2 max-w-[68px] text-center text-[10px] font-bold capitalize leading-tight transition-all duration-300 sm:max-w-[90px] sm:text-xs ${
                            active
                              ? "font-black text-orange-600"
                              : "text-zinc-600 group-hover:text-zinc-900 dark:text-zinc-400 dark:group-hover:text-white"
                          }`}
                        >
                          {cat.name}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              {/* Modern Divider matching Home Categories */}
              <div className="mb-3 mt-2 h-px w-full bg-gradient-to-r from-transparent via-zinc-200 to-transparent dark:via-zinc-800" />
            </div>
          )}
        </section>
        )}

        {/* Chowdeck-style Simple Category-Grouped Horizontal Item Rows when inside a Market Storefront */}
        {selectedMarket ? (
          <div className="mt-5 space-y-6">
            {loading ? (
              <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1 sm:gap-3.5">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="w-[126px] shrink-0 rounded-2xl border border-zinc-100 bg-white p-2 dark:border-zinc-800 dark:bg-zinc-900 sm:w-[148px]">
                    <div className="aspect-square w-full animate-pulse rounded-xl bg-zinc-100 dark:bg-zinc-800" />
                    <div className="mt-2 h-3.5 w-16 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
                    <div className="mt-1 h-3 w-full animate-pulse rounded bg-zinc-100 dark:bg-zinc-800" />
                  </div>
                ))}
              </div>
            ) : groupedMarketCategories.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-zinc-300 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900">
                <p className="text-sm font-extrabold text-zinc-900 dark:text-white">No items matched your search in {selectedMarket.name}.</p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Try clearing the search or checking another category.</p>
              </div>
            ) : (
              groupedMarketCategories.map((group) => {
                const isSingleCategorySelected = Boolean(categoryId);
                return (
                <section key={group.id} className="space-y-2.5">
                  {!isSingleCategorySelected && (
                    <div className="flex items-center justify-between px-0.5">
                      <h3 className="text-base font-extrabold tracking-tight text-zinc-900 dark:text-white">
                        {group.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setCategoryId(group.id)}
                        className="grid h-7 w-7 place-items-center rounded-full bg-zinc-100 text-zinc-700 transition hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-200"
                        aria-label={`View all in ${group.name}`}
                      >
                        <ArrowRight size={14} />
                      </button>
                    </div>
                  )}

                  <div
                    className={
                      isSingleCategorySelected
                        ? "grid grid-cols-3 gap-2.5 sm:grid-cols-4 sm:gap-3.5"
                        : "no-scrollbar flex snap-x gap-2.5 overflow-x-auto pb-1 sm:gap-3.5"
                    }
                  >
                    {group.items.map((product) => {
                      const variants = getProductVariants(product);
                      const hasVariants = variants.length > 0;
                      const price = lowestPriceKobo(product);
                      const avail = availabilityInfo(product);
                      const inCart = !hasVariants ? cart.find((c) => c.productId === product.id && !c.variantId) : null;
                      const variantCartCount = hasVariants
                        ? cart.filter((c) => c.productId === product.id).reduce((sum, c) => sum + Number(c.quantity || 1), 0)
                        : 0;
                      const totalQtyInCart = hasVariants ? variantCartCount : Number(inCart?.quantity || 0);
                      const unavailable = avail.status === "unavailable";

                      const handleQuickAdd = (e) => {
                        e.stopPropagation();
                        if (unavailable) return;
                        if (hasVariants) {
                          openProductModal(product);
                        } else {
                          addCatalogueItem(product);
                          toast.success(`Added ${product.name}`);
                        }
                      };

                      return (
                        <article
                          key={product.id}
                          onClick={() => openProductModal(product)}
                          className={`group cursor-pointer rounded-2xl border border-zinc-200/75 bg-white p-2 transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 ${
                            isSingleCategorySelected ? "w-full" : "w-[126px] shrink-0 snap-start sm:w-[148px]"
                          }`}
                        >
                          <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-zinc-50 dark:bg-zinc-800/80">
                            {product.image ? (
                              <img
                                src={product.image}
                                alt={product.name}
                                className="h-full w-full object-contain p-1.5 transition-transform duration-300 group-hover:scale-105"
                              />
                            ) : (
                              <div className="grid h-full w-full place-items-center text-2xl">🛍️</div>
                            )}

                            {/* Floating circular + quick-add button or compact -/qty/+ stepper for single-unit items */}
                            {!hasVariants && totalQtyInCart > 0 ? (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute bottom-1.5 right-1.5 inline-flex h-7 items-center gap-1 rounded-full bg-[#FF6B00] px-1 text-white"
                              >
                                <button
                                  type="button"
                                  onClick={() => updateCartQty(product.id, -1)}
                                  aria-label={`Decrease ${product.name}`}
                                  className="grid h-5 w-5 place-items-center rounded-full hover:bg-white/20 active:scale-90"
                                >
                                  <Minus size={12} strokeWidth={2.75} />
                                </button>
                                <span className="min-w-[14px] text-center text-[11px] font-extrabold tabular-nums">
                                  {totalQtyInCart}
                                </span>
                                <button
                                  type="button"
                                  disabled={unavailable}
                                  onClick={() => updateCartQty(product.id, 1)}
                                  aria-label={`Increase ${product.name}`}
                                  className="grid h-5 w-5 place-items-center rounded-full hover:bg-white/20 active:scale-90 disabled:opacity-40"
                                >
                                  <Plus size={12} strokeWidth={2.75} />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={unavailable}
                                onClick={handleQuickAdd}
                                aria-label={`Add ${product.name}`}
                                className={`absolute bottom-1.5 right-1.5 grid h-8 w-8 place-items-center rounded-full transition active:scale-90 disabled:opacity-40 ${
                                  totalQtyInCart > 0
                                    ? "bg-[#FF6B00] text-white"
                                    : "border border-zinc-200/80 bg-white text-zinc-900 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                                }`}
                              >
                                {totalQtyInCart > 0 ? (
                                  <span className="text-xs font-extrabold">{totalQtyInCart}</span>
                                ) : (
                                  <Plus size={16} strokeWidth={2.5} />
                                )}
                              </button>
                            )}
                          </div>

                          <div className="mt-2 px-0.5">
                            <p className="text-xs font-extrabold text-zinc-900 dark:text-white tabular-nums sm:text-sm">
                              {price > 0 ? naira(price) : "Confirm"}
                            </p>
                            <h4 className="mt-0.5 line-clamp-2 text-[11px] font-medium leading-snug text-zinc-600 dark:text-zinc-300 sm:text-xs">
                              {product.name}
                            </h4>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
                );
              })
            )}
          </div>
        ) : (
        <>
        {/* Popular Products Header */}
        <div className="mt-5 mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="h-5 w-1 rounded-full bg-orange-600" />
            <h3 className="text-base font-extrabold tracking-tight text-zinc-900 dark:text-white">
              {categoryId ? categories.find((c) => c.id === categoryId)?.name || "Products" : "Popular Products"}
            </h3>
            {!loading && (
              <span className="rounded-full bg-zinc-200/70 px-2 py-0.5 text-[10px] font-bold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                {filteredProducts.length}
              </span>
            )}
          </div>
          {filteredProducts.length > 12 && (
            <button
              type="button"
              onClick={() => setShowAllProducts((s) => !s)}
              className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-3 py-1 text-xs font-bold text-orange-600 transition hover:bg-orange-100 dark:bg-orange-950/50 dark:text-orange-300"
            >
              {showAllProducts ? "Show Less" : "See All"} <ArrowRight size={13} />
            </button>
          )}
        </div>

        {/* Product Grid */}
        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="h-32 w-full animate-pulse rounded-xl bg-zinc-100 dark:bg-zinc-800" />
                <div className="mt-3 h-3.5 w-3/4 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
                <div className="mt-1.5 h-3 w-1/2 animate-pulse rounded bg-zinc-100 dark:bg-zinc-800" />
                <div className="mt-3 h-8 w-full animate-pulse rounded-xl bg-zinc-100 dark:bg-zinc-800" />
              </div>
            ))}
          </div>
        ) : visibleProducts.length === 0 ? (
          <div className="mt-2 rounded-3xl border border-dashed border-zinc-300 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-orange-50 text-orange-600 dark:bg-orange-950/50">
              <ShoppingBag size={22} />
            </div>
            <p className="text-sm font-extrabold text-zinc-900 dark:text-white">No catalogue products matched your search.</p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Use Request Anything below and our personal shoppers will source it for you.</p>
            <button
              type="button"
              onClick={() => setRequestOpen(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-orange-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-orange-700"
            >
              Request Anything <ArrowRight size={14} />
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {visibleProducts.map((product) => {
              const variants = getProductVariants(product);
              const hasVariants = variants.length > 0;
              const price = lowestPriceKobo(product);
              const avail = availabilityInfo(product);
              const inCart = !hasVariants ? cart.find((c) => c.productId === product.id && !c.variantId) : null;
              const variantCartCount = hasVariants
                ? cart.filter((c) => c.productId === product.id).reduce((sum, c) => sum + Number(c.quantity || 1), 0)
                : 0;
              const disabled = avail.status === "unavailable";
              return (
                <article
                  key={product.id}
                  className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-zinc-200/85 bg-white p-2.5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-[0_8px_22px_rgba(249,115,22,0.10)] dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-orange-500/40"
                >
                  <button
                    type="button"
                    onClick={() => openProductModal(product)}
                    className="text-left"
                  >
                    <div className="relative h-32 w-full overflow-hidden rounded-xl bg-zinc-50 dark:bg-zinc-800/80 sm:h-36">
                      {product.image ? (
                        <img
                          src={product.image}
                          alt={product.name}
                          className="h-full w-full object-contain p-2.5 transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="grid h-full w-full place-items-center text-3xl">🛍️</div>
                      )}
                      {avail.status !== "available" ? (
                        <span className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[9px] font-bold shadow-xs ${avail.tone}`}>
                          {avail.label}
                        </span>
                      ) : (
                        <span
                          title="Available now"
                          className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-[9px] font-bold text-emerald-700 shadow-xs backdrop-blur-xs dark:bg-zinc-900/90 dark:text-emerald-300"
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          In stock
                        </span>
                      )}
                      {hasVariants && (
                        <span className="absolute bottom-2 right-2 rounded-full border border-zinc-200/80 bg-white/90 px-2 py-0.5 text-[9px] font-bold text-zinc-700 shadow-xs backdrop-blur-xs dark:border-zinc-700 dark:bg-zinc-900/90 dark:text-zinc-200">
                          {variants.length} sizes
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5 px-0.5">
                      <h4 className="line-clamp-2 text-[13px] font-bold leading-snug text-zinc-900 dark:text-white">
                        {product.name}
                      </h4>
                      <p className="mt-0.5 truncate text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        {hasVariants ? `${variants.length} size options` : product.unit}
                        {product.brand ? ` · ${product.brand}` : ""}
                      </p>
                      <div className="mt-1.5 flex items-baseline gap-1">
                        {price > 0 && hasVariants && (
                          <span className="text-[10px] font-semibold text-zinc-400 dark:text-zinc-500">From</span>
                        )}
                        <span className="text-sm font-extrabold tracking-tight text-zinc-900 dark:text-white tabular-nums">
                          {price > 0 ? naira(price) : "Confirm price"}
                        </span>
                      </div>
                    </div>
                  </button>

                  <div className="mt-2.5 pt-1">
                    {hasVariants ? (
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => openProductModal(product)}
                        className={`flex h-9 w-full items-center justify-center gap-1.5 rounded-xl px-3 text-[11.5px] font-bold transition disabled:cursor-not-allowed disabled:border-zinc-200 disabled:bg-zinc-100 disabled:text-zinc-400 dark:disabled:border-zinc-800 dark:disabled:bg-zinc-800 ${
                          variantCartCount > 0
                            ? "bg-orange-600 text-white shadow-sm shadow-orange-600/20 hover:bg-orange-700"
                            : "border border-orange-200 bg-orange-50/80 text-orange-700 hover:border-orange-500 hover:bg-orange-600 hover:text-white dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-orange-300 dark:hover:bg-orange-600 dark:hover:text-white"
                        }`}
                      >
                        <ShoppingCart size={13} />
                        {disabled ? "Unavailable" : variantCartCount > 0 ? `${variantCartCount} in Cart · Edit` : "Choose Size"}
                      </button>
                    ) : inCart ? (
                      <div className="flex h-9 items-center justify-between rounded-xl border border-orange-200 bg-orange-50/80 px-1.5 dark:border-orange-500/30 dark:bg-orange-500/10">
                        <button
                          type="button"
                          onClick={() => updateCartQty(inCart.key, -1)}
                          className="grid h-6 w-6 place-items-center rounded-lg bg-white text-zinc-900 shadow-xs transition hover:bg-zinc-100 dark:bg-zinc-800 dark:text-white"
                          aria-label="Decrease quantity"
                        >
                          <Minus size={12} />
                        </button>
                        <span className="text-xs font-extrabold text-orange-700 dark:text-orange-300 tabular-nums">
                          {inCart.quantity} in cart
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(inCart.key, 1)}
                          className="grid h-6 w-6 place-items-center rounded-lg bg-orange-600 text-white shadow-xs transition hover:bg-orange-700"
                          aria-label="Increase quantity"
                        >
                          <Plus size={12} />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => addCatalogueItem(product)}
                        className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-orange-200 bg-orange-50/80 px-3 text-[11.5px] font-bold text-orange-700 transition hover:border-orange-500 hover:bg-orange-600 hover:text-white disabled:cursor-not-allowed disabled:border-zinc-200 disabled:bg-zinc-100 disabled:text-zinc-400 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-orange-300 dark:hover:bg-orange-600 dark:hover:text-white dark:disabled:border-zinc-800 dark:disabled:bg-zinc-800"
                      >
                        <Plus size={13} />
                        {disabled ? "Unavailable" : "Add to Cart"}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
        </>
        )}
      </div>

      {/* Custom item request UI intentionally unpublished until Ops confirms readiness */}

      {/* Floating Cart Bar safely above BottomNav */}
      {cartCount > 0 && !cartOpen && (
        <div className="fixed bottom-20 left-0 right-0 z-30 px-4 md:bottom-6">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="mx-auto flex w-full max-w-xl items-center justify-between rounded-full bg-zinc-900 px-5 py-3.5 text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            <span className="flex items-center gap-2 text-sm font-extrabold">
              <span className="grid h-6 min-w-6 place-items-center rounded-full bg-white/15 px-1.5 text-xs dark:bg-zinc-900/15">
                {cartCount}
              </span>
              View Shopping Cart
            </span>
            <span className="inline-flex items-center gap-1 text-sm font-extrabold">
              {naira(estimatedSubtotal)} <ArrowRight size={16} />
            </span>
          </button>
        </div>
      )}

      {/* Product Details & Multi-Variant Picker Modal (FoodDetailsModal style) */}
      {selectedProduct && (() => {
        const modalVariants = getProductVariants(selectedProduct);
        const hasModalVariants = modalVariants.length > 0;
        const selectedVariantCount = modalVariants.reduce((sum, v) => sum + Number(selectedVariantQty[v.id] || 0), 0);
        const selectedVariantTotalKobo = modalVariants.reduce(
          (sum, v) => sum + Number(selectedVariantQty[v.id] || 0) * Number(v.priceKobo || 0),
          0
        );
        return (
          <div
            className="fixed inset-0 z-[10005] flex items-end justify-center bg-black/55 backdrop-blur-[2px] p-0 sm:items-center sm:p-4"
            onClick={() => setSelectedProduct(null)}
          >
            <div
              className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl dark:bg-zinc-900 sm:rounded-3xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="flex shrink-0 items-center justify-between border-b border-zinc-100 px-5 py-3.5 dark:border-zinc-800">
                <span className="text-xs font-bold text-orange-600">{selectedProduct.category?.name || "MelaChow Go Shop"}</span>
                <button
                  type="button"
                  onClick={() => setSelectedProduct(null)}
                  className="grid h-8 w-8 place-items-center rounded-full bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-100"
                  aria-label="Close product modal"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto px-5 py-4">
                <div className="grid h-40 place-items-center overflow-hidden rounded-2xl bg-zinc-50 dark:bg-zinc-800">
                  {selectedProduct.image ? (
                    <img src={selectedProduct.image} alt={selectedProduct.name} className="h-full w-full object-contain p-3" />
                  ) : (
                    <span className="text-5xl">🛍️</span>
                  )}
                </div>

                <h3 className="mt-3.5 text-lg font-extrabold text-zinc-900 dark:text-white">{selectedProduct.name}</h3>
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {hasModalVariants ? `${modalVariants.length} sizes available` : selectedProduct.unit}
                  {selectedProduct.brand ? ` · ${selectedProduct.brand}` : ""}
                </p>

                {!hasModalVariants && (
                  <p className="mt-1.5 text-xl font-extrabold text-orange-600">
                    {lowestPriceKobo(selectedProduct) > 0 ? naira(lowestPriceKobo(selectedProduct)) : "Price confirmed before purchase"}
                  </p>
                )}

                {selectedProduct.description && (
                  <p className="mt-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">{selectedProduct.description}</p>
                )}

                {/* Multi-Variant Selector */}
                {hasModalVariants && (
                  <div className="mt-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-extrabold text-zinc-900 dark:text-white">
                        Select Sizes / Variants
                      </p>
                      <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-bold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                        Select 1 or more
                      </span>
                    </div>
                    <div className="space-y-2">
                      {modalVariants.map((variant) => {
                        const qty = Number(selectedVariantQty[variant.id] || 0);
                        const isPicked = qty > 0;
                        const unavailable = variant.isAvailable === false;
                        return (
                          <div
                            key={variant.id}
                            onClick={() => !unavailable && toggleVariantSelection(variant)}
                            role="button"
                            tabIndex={unavailable ? -1 : 0}
                            onKeyDown={(e) => {
                              if (!unavailable && (e.key === "Enter" || e.key === " ")) {
                                e.preventDefault();
                                toggleVariantSelection(variant);
                              }
                            }}
                            className={`flex items-center justify-between gap-3 rounded-2xl border p-3 transition ${
                              unavailable
                                ? "cursor-not-allowed border-zinc-200 bg-zinc-50 opacity-50 dark:border-zinc-800 dark:bg-zinc-800/40"
                                : isPicked
                                  ? "cursor-pointer border-orange-500 bg-orange-50/50 dark:border-orange-500/70 dark:bg-orange-950/25"
                                  : "cursor-pointer border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900"
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border transition ${
                                  isPicked
                                    ? "border-orange-600 bg-orange-600 text-white"
                                    : "border-zinc-300 bg-white dark:border-zinc-600 dark:bg-zinc-800"
                                }`}
                              >
                                {isPicked && <Check size={12} strokeWidth={3} />}
                              </span>
                              <div className="min-w-0">
                                <p className="text-xs font-extrabold text-zinc-900 dark:text-white truncate">
                                  {variant.label}
                                </p>
                                <p className="text-[11px] font-bold text-orange-600">
                                  {unavailable ? "Unavailable" : naira(variant.priceKobo)}
                                </p>
                              </div>
                            </div>

                            {isPicked && !unavailable && (
                              <div
                                className="flex items-center gap-1.5 rounded-full bg-white px-1.5 py-1 shadow-xs border border-zinc-200 dark:border-zinc-700 dark:bg-zinc-800"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => adjustVariantQty(variant.id, -1)}
                                  className="grid h-6 w-6 place-items-center rounded-full bg-zinc-100 text-zinc-800 dark:bg-zinc-700 dark:text-white"
                                  aria-label={`Decrease ${variant.label} quantity`}
                                >
                                  <Minus size={11} />
                                </button>
                                <span className="w-5 text-center text-xs font-extrabold">{qty}</span>
                                <button
                                  type="button"
                                  onClick={() => adjustVariantQty(variant.id, 1)}
                                  className="grid h-6 w-6 place-items-center rounded-full bg-orange-600 text-white"
                                  aria-label={`Increase ${variant.label} quantity`}
                                >
                                  <Plus size={11} />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {!hasModalVariants && (selectedProduct.branchProducts || []).length > 0 && null}

                <label className="mt-4 block text-xs font-bold text-zinc-700 dark:text-zinc-200">
                  Item instructions (optional)
                  <input
                    value={productNote}
                    onChange={(e) => setProductNote(e.target.value)}
                    placeholder="e.g. Ripe ones only, or call if brand differs"
                    className="mt-1.5 h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs font-normal outline-none focus:border-orange-500 dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </label>
              </div>

              {/* Sticky Modal Footer CTA */}
              <div className="shrink-0 border-t border-zinc-100 bg-white px-5 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] dark:border-zinc-800 dark:bg-zinc-900">
                {hasModalVariants ? (
                  <button
                    type="button"
                    disabled={selectedVariantCount === 0}
                    onClick={() => addSelectedVariantsToCart(selectedProduct, productNote)}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-orange-600 text-sm font-extrabold text-white shadow-sm hover:bg-orange-700 disabled:bg-zinc-200 disabled:text-zinc-500 dark:disabled:bg-zinc-800"
                  >
                    <ShoppingCart size={16} />
                    {selectedVariantCount > 0
                      ? `Add ${selectedVariantCount} item${selectedVariantCount === 1 ? "" : "s"} · ${naira(selectedVariantTotalKobo)}`
                      : "Select at least 1 size"}
                  </button>
                ) : (
                  <div className="flex items-center gap-2.5">
                    <div className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full border border-zinc-200 bg-zinc-50 px-2 dark:border-zinc-700 dark:bg-zinc-800">
                      <button
                        type="button"
                        onClick={() => setSingleItemQty((q) => Math.max(1, q - 1))}
                        disabled={singleItemQty <= 1}
                        aria-label="Decrease quantity"
                        className="grid h-8 w-8 place-items-center rounded-full bg-white text-zinc-800 transition hover:bg-zinc-100 disabled:opacity-40 dark:bg-zinc-900 dark:text-zinc-100"
                      >
                        <Minus size={15} />
                      </button>
                      <span className="min-w-[20px] text-center text-sm font-extrabold tabular-nums text-zinc-900 dark:text-white">
                        {singleItemQty}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSingleItemQty((q) => q + 1)}
                        aria-label="Increase quantity"
                        className="grid h-8 w-8 place-items-center rounded-full bg-white text-zinc-800 transition hover:bg-zinc-100 dark:bg-zinc-900 dark:text-zinc-100"
                      >
                        <Plus size={15} />
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={availabilityInfo(selectedProduct).status === "unavailable"}
                      onClick={() => {
                        addCatalogueItem(selectedProduct, productNote, singleItemQty, { replaceQty: true });
                        setSelectedProduct(null);
                      }}
                      className="flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-orange-600 px-4 text-sm font-extrabold text-white hover:bg-orange-700 disabled:bg-zinc-200 disabled:text-zinc-500 dark:disabled:bg-zinc-800"
                    >
                      <ShoppingCart size={16} />
                      <span>
                        Add {singleItemQty} · {naira(lowestPriceKobo(selectedProduct) * singleItemQty)}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Request Anything Full-Page Modal */}
      {requestOpen && (
        <form onSubmit={addCustomItem} className="fixed inset-0 z-[10005] flex flex-col bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
          <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
            <div>
              <p className="text-[10px] font-bold uppercase text-orange-600">MelaChow Go</p>
              <h3 className="text-base font-extrabold">Request Anything</h3>
            </div>
            <button type="button" onClick={() => setRequestOpen(false)} aria-label="Close Request Anything" className="grid h-9 w-9 place-items-center rounded-full bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100">
              <X size={18} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-4 py-4">
            <div className="mx-auto max-w-lg space-y-3">
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Add custom items directly into your current shopping cart. Unused budget is refunded automatically.
              </p>
              <input
                required
                value={custom.itemName}
                onChange={(e) => setCustom((c) => ({ ...c, itemName: e.target.value }))}
                placeholder="Product name *"
                className="h-11 w-full rounded-xl border border-zinc-200 bg-white px-3.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-700 dark:bg-zinc-900"
              />
              <textarea
                rows={2}
                value={custom.description}
                onChange={(e) => setCustom((c) => ({ ...c, description: e.target.value }))}
                placeholder="Description (size, colour, flavour...)"
                className="w-full rounded-xl border border-zinc-200 bg-white p-3 text-sm outline-none focus:border-orange-500 dark:border-zinc-700 dark:bg-zinc-900"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  required
                  type="number"
                  min="1"
                  value={custom.quantity}
                  onChange={(e) => setCustom((c) => ({ ...c, quantity: e.target.value }))}
                  placeholder="Quantity *"
                  className="h-11 w-full rounded-xl border border-zinc-200 bg-white px-3.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-700 dark:bg-zinc-900"
                />
                <input
                  required
                  type="number"
                  min="100"
                  value={custom.maximumBudgetNaira}
                  onChange={(e) => setCustom((c) => ({ ...c, maximumBudgetNaira: e.target.value }))}
                  placeholder="Max budget (₦) *"
                  className="h-11 w-full rounded-xl border border-zinc-200 bg-white px-3.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-700 dark:bg-zinc-900"
                />
              </div>
              <input
                value={custom.preferredBrand}
                onChange={(e) => setCustom((c) => ({ ...c, preferredBrand: e.target.value }))}
                placeholder="Preferred brand (optional)"
                className="h-11 w-full rounded-xl border border-zinc-200 bg-white px-3.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-700 dark:bg-zinc-900"
              />
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-zinc-200 bg-zinc-50 p-3 text-xs font-bold dark:border-zinc-700 dark:bg-zinc-900">
                <Camera size={16} className="text-orange-600" />
                {custom.image ? "Photo attached (tap to change)" : "Add optional product photo"}
                <input type="file" accept="image/*" className="hidden" onChange={(e) => handleCustomPhoto(e.target.files?.[0])} />
              </label>
              <input
                value={custom.instructions}
                onChange={(e) => setCustom((c) => ({ ...c, instructions: e.target.value }))}
                placeholder="Additional shopping instructions"
                className="h-11 w-full rounded-xl border border-zinc-200 bg-white px-3.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-700 dark:bg-zinc-900"
              />
            </div>
          </div>
          <div className="shrink-0 border-t border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="mx-auto max-w-lg">
              <button
                type="submit"
                className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-orange-600 text-sm font-extrabold text-white shadow-md shadow-orange-600/20"
              >
                Add Custom Item to Cart
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Shopping Cart & Checkout Full-Page Modal */}
      {cartOpen && (
        <div className="fixed inset-0 z-[10005] flex flex-col bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
          <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (review) {
                    setReview(null);
                    setError("");
                  } else {
                    setCartOpen(false);
                  }
                }}
                aria-label={review ? "Back to shopping cart" : "Back to shop"}
                className="grid h-9 w-9 place-items-center rounded-full bg-zinc-100 text-zinc-900 transition hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-100"
              >
                <ArrowLeft size={18} />
              </button>
              <div>
                <p className="text-[10px] font-bold uppercase text-orange-600">MelaChow Go Shop</p>
                <h3 className="text-base font-extrabold">
                  {review ? "Confirm & Pay" : `Your Shopping Cart (${cartCount})`}
                </h3>
              </div>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto px-4 py-3">
            <div className="mx-auto max-w-lg">

              {!review ? (
                <>
                  {cart.length === 0 ? (
                    <div className="py-10 text-center">
                      <p className="text-sm font-bold">Your Go shopping cart is empty.</p>
                      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Add essentials from the catalogue or request any custom item.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {cart.map((item) => (
                        <div key={item.key} className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-extrabold">{item.itemName}</span>
                              {item.variantLabel && (
                                <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-bold text-orange-700 dark:bg-orange-950/50 dark:text-orange-300">
                                  {item.variantLabel}
                                </span>
                              )}
                              {!item.productId && (
                                <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-bold text-orange-600 dark:bg-orange-950/60">Custom</span>
                              )}
                            </div>
                            <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                              {item.productId
                                ? `${naira(item.unitPriceKobo)} × ${item.quantity}`
                                : `Qty ${item.quantity} · Max budget ${naira(item.maximumBudgetKobo)}`}
                            </p>
                            {item.instructions && <p className="mt-0.5 text-[11px] italic text-zinc-500 dark:text-zinc-400">{item.instructions}</p>}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button type="button" onClick={() => updateCartQty(item.key, -1)} className="grid h-7 w-7 place-items-center rounded-full border border-zinc-200 bg-white text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white">
                              <Minus size={13} />
                            </button>
                            <span className="w-5 text-center text-xs font-extrabold">{item.quantity}</span>
                            <button type="button" onClick={() => updateCartQty(item.key, 1)} className="grid h-7 w-7 place-items-center rounded-full bg-orange-600 text-white">
                              <Plus size={13} />
                            </button>
                            <button type="button" onClick={() => setCart((p) => p.filter((x) => x.key !== item.key))} className="ml-1 text-red-500" aria-label="Remove item">
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                      ))}

                      <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-800/60">
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-1.5 text-xs font-extrabold">
                            <MapPin size={14} className="text-orange-600" /> Delivery Address
                          </label>
                          {!isGuest && (
                            <button
                              type="button"
                              onClick={() => setShowAddAddress((v) => !v)}
                              className="text-[11px] font-bold text-orange-600 hover:underline"
                            >
                              {showAddAddress ? "Cancel" : addresses.length > 0 ? "+ Add New Address" : "+ Add Address"}
                            </button>
                          )}
                        </div>
                        {isGuest ? (
                          <p className="mt-1.5 text-xs text-zinc-600 dark:text-zinc-300">Sign in to choose a delivery address and complete checkout.</p>
                        ) : showAddAddress || addresses.length === 0 ? (
                          <div className="mt-2.5 space-y-3">
                            <DeliveryPinField
                              coordinates={newAddressCoords}
                              locating={locatingPin}
                              onCapture={captureInlineDeliveryPin}
                            />
                            <AddressAutocomplete
                              value={newAddressLine}
                              onChange={setNewAddressLine}
                              onPlaceSelect={(place) => {
                                if (place?.coordinates) setNewAddressCoords(place.coordinates);
                                if (place?.city) setNewAddressCity(place.city);
                                if (place?.state) setNewAddressState(place.state);
                              }}
                              placeholder="House number, street, area or landmark"
                              className="w-full rounded-xl border border-zinc-200 bg-white p-2.5 text-xs outline-none focus:border-orange-500 dark:border-zinc-700 dark:bg-zinc-900"
                            />
                            <button
                              type="button"
                              disabled={savingAddress || !newAddressLine.trim() || !newAddressCoords}
                              onClick={handleSaveInlineAddress}
                              className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-orange-600 text-xs font-bold text-white hover:bg-orange-700 disabled:opacity-50"
                            >
                              {savingAddress ? <Loader2 size={14} className="animate-spin" /> : null}
                              Save Delivery Address
                            </button>
                          </div>
                        ) : (
                          <select
                            value={addressId}
                            onChange={(e) => setAddressId(e.target.value)}
                            className="mt-2 h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-900"
                          >
                            {addresses.map((a) => (
                              <option key={a.id || a._id} value={a.id || a._id}>
                                {a.label ? `${a.label}: ` : ""}{a.addressLine || a.address}
                              </option>
                            ))}
                          </select>
                        )}
                        <textarea
                          rows={2}
                          value={instructions}
                          onChange={(e) => setInstructions(e.target.value)}
                          placeholder="General shopping instructions (optional)"
                          className="mt-2.5 w-full rounded-xl border border-zinc-200 bg-white p-2.5 text-xs outline-none focus:border-orange-500 dark:border-zinc-700 dark:bg-zinc-900"
                        />
                      </div>

                      <div className="flex items-center justify-between rounded-2xl bg-zinc-100 px-4 py-3 text-sm font-extrabold dark:bg-zinc-800">
                        <span>Estimated Shopping Subtotal</span>
                        <span className="text-orange-600">{naira(estimatedSubtotal)}</span>
                      </div>

                      {error && (
                        <div
                          role="alert"
                          className="flex items-start justify-between gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/50 dark:text-rose-200"
                        >
                          <span className="leading-relaxed">{error}</span>
                          <button
                            type="button"
                            onClick={() => setError("")}
                            aria-label="Dismiss error"
                            className="shrink-0 rounded-full p-0.5 hover:bg-rose-100 dark:hover:bg-rose-900/60"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (() => {
                const selectedAddr = addresses.find((a) => String(a.id || a._id) === String(addressId));
                const totalKoboNum = Number(review.totalKobo || 0);
                const walletInsufficient = walletKobo != null && walletKobo < totalKoboNum;
                return (
                  <div className="mt-2 space-y-4 pb-4">
                    {/* Delivery & Fulfilment Summary Card */}
                    <div className="rounded-2xl border border-zinc-200/90 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400">
                            <MapPin size={15} />
                          </span>
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                              Delivering To
                            </p>
                            <p className="mt-0.5 text-xs font-bold text-zinc-900 dark:text-white leading-snug">
                              {selectedAddr
                                ? `${selectedAddr.label ? `${selectedAddr.label} · ` : ""}${selectedAddr.addressLine || selectedAddr.address}`
                                : "Saved delivery address"}
                            </p>
                          </div>
                        </div>
                        {review.quote?.distanceMeters != null && (
                          <span className="shrink-0 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[10.5px] font-bold text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                            {(Number(review.quote.distanceMeters) / 1000).toFixed(1)} km
                          </span>
                        )}
                      </div>
                      {review.order?.branch?.name && (
                        <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-2.5 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                          <span>Fulfilment Hub</span>
                          <span className="font-bold text-zinc-800 dark:text-zinc-200">{review.order.branch.name}</span>
                        </div>
                      )}
                    </div>

                    {/* Items Summary Card */}
                    <div className="rounded-2xl border border-zinc-200/90 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
                      <div className="flex items-center justify-between">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                          Order Items ({cartCount})
                        </p>
                        <button
                          type="button"
                          onClick={() => setReview(null)}
                          className="text-[11px] font-bold text-orange-600 hover:underline"
                        >
                          Edit cart
                        </button>
                      </div>
                      <div className="mt-2.5 divide-y divide-zinc-100 dark:divide-zinc-800">
                        {cart.map((item) => (
                          <div key={item.key} className="flex items-center justify-between gap-2 py-2 text-xs first:pt-0 last:pb-0">
                            <div className="min-w-0 flex-1">
                              <span className="font-bold text-zinc-900 dark:text-white">
                                {item.quantity}× {item.itemName}
                              </span>
                              {item.variantLabel && (
                                <span className="ml-1.5 rounded-full bg-orange-50 px-1.5 py-0.5 text-[10px] font-semibold text-orange-700 dark:bg-orange-500/15 dark:text-orange-300">
                                  {item.variantLabel}
                                </span>
                              )}
                            </div>
                            <span className="shrink-0 font-bold text-zinc-700 dark:text-zinc-300 tabular-nums">
                              {item.productId
                                ? naira(Number(item.unitPriceKobo || 0) * Number(item.quantity || 1))
                                : naira(item.maximumBudgetKobo)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Receipt-Style Fee Breakdown */}
                    <div className="rounded-2xl border border-zinc-200/90 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                        Payment Summary
                      </p>
                      <div className="mt-2.5 space-y-2 text-xs">
                        <div className="flex items-center justify-between text-zinc-600 dark:text-zinc-300">
                          <span>Items Budget</span>
                          <span className="font-bold text-zinc-900 dark:text-white tabular-nums">
                            {naira(review.order?.authorisedShoppingBudget)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-zinc-600 dark:text-zinc-300">
                          <span>Shopping Service Fee</span>
                          <span className="font-bold text-zinc-900 dark:text-white tabular-nums">
                            {naira(review.order?.serviceFee)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-zinc-600 dark:text-zinc-300">
                          <span>Delivery Fee</span>
                          <span className="font-bold text-zinc-900 dark:text-white tabular-nums">
                            {naira(review.order?.deliveryFee)}
                          </span>
                        </div>
                      </div>
                      <div className="mt-3 flex items-center justify-between border-t border-dashed border-zinc-200 pt-3 dark:border-zinc-700">
                        <span className="text-sm font-extrabold text-zinc-900 dark:text-white">Total Payable</span>
                        <span className="text-lg font-extrabold tracking-tight text-orange-600 tabular-nums">
                          {naira(review.totalKobo)}
                        </span>
                      </div>
                      <div className="mt-3 rounded-xl bg-emerald-50/80 px-3 py-2 text-[11px] font-medium text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
                        Any unused shopping budget is automatically refunded to your MelaChow Wallet after shopping.
                      </div>
                    </div>

                    {/* Payment Method Selector */}
                    <div className="space-y-2.5">
                      <p className="text-xs font-extrabold text-zinc-900 dark:text-white">Select Payment Method</p>
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setPaymentMethod("paystack")}
                          className={`relative flex items-center gap-2.5 rounded-2xl border p-3.5 text-left transition ${
                            paymentMethod === "paystack"
                              ? "border-orange-500 bg-orange-50/60 ring-1 ring-orange-500/20 dark:bg-orange-500/10"
                              : "border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900"
                          }`}
                        >
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400">
                            <CreditCard size={17} />
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-zinc-900 dark:text-white">Paystack</p>
                            <p className="text-[10.5px] text-zinc-500 dark:text-zinc-400">Card / Transfer</p>
                          </div>
                          {paymentMethod === "paystack" && (
                            <span className="absolute right-2.5 top-2.5 grid h-4 w-4 place-items-center rounded-full bg-orange-600 text-white">
                              <Check size={10} strokeWidth={3} />
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setPaymentMethod("wallet")}
                          className={`relative flex items-center gap-2.5 rounded-2xl border p-3.5 text-left transition ${
                            paymentMethod === "wallet"
                              ? "border-orange-500 bg-orange-50/60 ring-1 ring-orange-500/20 dark:bg-orange-500/10"
                              : "border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900"
                          }`}
                        >
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400">
                            <Wallet size={17} />
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-zinc-900 dark:text-white">Wallet</p>
                            <p className="truncate text-[10.5px] font-semibold text-zinc-500 dark:text-zinc-400 tabular-nums">
                              {walletKobo != null ? naira(walletKobo) : "MelaChow Wallet"}
                            </p>
                          </div>
                          {paymentMethod === "wallet" && (
                            <span className="absolute right-2.5 top-2.5 grid h-4 w-4 place-items-center rounded-full bg-orange-600 text-white">
                              <Check size={10} strokeWidth={3} />
                            </span>
                          )}
                        </button>
                      </div>
                      {paymentMethod === "wallet" && walletInsufficient && (
                        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                          Your wallet balance ({naira(walletKobo)}) is lower than {naira(review.totalKobo)}. Switch to Paystack to complete this order.
                        </p>
                      )}
                    </div>

                    {error && (
                      <div
                        role="alert"
                        className="flex items-start justify-between gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/50 dark:text-rose-200"
                      >
                        <span className="leading-relaxed">{error}</span>
                        <button
                          type="button"
                          onClick={() => setError("")}
                          aria-label="Dismiss error"
                          className="shrink-0 rounded-full p-0.5 hover:bg-rose-100 dark:hover:bg-rose-900/60"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Fixed Full-Width Bottom Bar for Cart & Confirm/Pay */}
          {!review && cart.length > 0 && (
            <div className="shrink-0 border-t border-zinc-200 bg-white/95 px-4 py-3.5 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
              <div className="mx-auto max-w-lg">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={prepareCheckout}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-orange-600 text-sm font-extrabold text-white shadow-lg shadow-orange-600/20 transition hover:bg-orange-700 disabled:opacity-50"
                >
                  {submitting ? <Loader2 size={18} className="animate-spin" /> : null}
                  <span>
                    {submitting
                      ? "Calculating Delivery..."
                      : isGuest
                        ? "Sign in to Checkout"
                        : "Continue to Checkout"}
                  </span>
                  {!submitting && <ArrowRight size={16} />}
                </button>
              </div>
            </div>
          )}

          {review && (() => {
            const totalKoboNum = Number(review.totalKobo || 0);
            const walletInsufficient = walletKobo != null && walletKobo < totalKoboNum;
            return (
              <div className="shrink-0 border-t border-zinc-200 bg-white/95 px-4 py-3.5 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
                <div className="mx-auto max-w-lg">
                  <button
                    type="button"
                    disabled={submitting || (paymentMethod === "wallet" && walletInsufficient)}
                    onClick={payOrder}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-orange-600 text-sm font-extrabold text-white shadow-lg shadow-orange-600/20 transition hover:bg-orange-700 disabled:opacity-50"
                  >
                    {submitting ? <Loader2 size={18} className="animate-spin" /> : null}
                    <span>{submitting ? "Processing Payment..." : `Pay ${naira(review.totalKobo)}`}</span>
                    {!submitting && <ArrowRight size={16} />}
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}
      {/* Slide-Up Store Closed Bottom Sheet */}
      <StoreClosedBottomSheet
        market={selectedMarket}
        isOpen={Boolean(selectedMarket && closedSheetOpen)}
        onClose={() => setClosedSheetOpen(false)}
        onBrowseOpenStores={leaveMarketToDirectory}
      />
    </main>
  );
}
