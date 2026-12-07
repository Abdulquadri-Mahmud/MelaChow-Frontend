"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CreditCard,
  Filter,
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
  const [availabilityFilter, setAvailabilityFilter] = useState("all");
  const [showFilters, setShowFilters] = useState(false);
  const [showAllProducts, setShowAllProducts] = useState(false);
  const [cart, setCart] = useState([]);
  const [instructions, setInstructions] = useState("");
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [selectedVariantQty, setSelectedVariantQty] = useState({});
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
      if (Array.isArray(saved)) setCart(saved);
    } catch { }
  }, []);

  useEffect(() => {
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
        const prodRes = await goApi.products();
        if (!active) return;
        setProducts(prodRes.products || []);
      } catch (err) {
        if (active) setError(err.response?.data?.message || "Could not load MelaChow Go Shop catalogue.");
      } finally {
        if (active) setLoading(false);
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

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryId && p.categoryId !== categoryId) return false;
      if (q && !`${p.name} ${p.brand || ""} ${p.description || ""}`.toLowerCase().includes(q)) return false;
      const avail = availabilityInfo(p).status;
      if (availabilityFilter === "available" && avail !== "available") return false;
      if (availabilityFilter === "in_stock" && avail === "unavailable") return false;
      return true;
    });
  }, [products, categoryId, query, availabilityFilter]);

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

  const addCatalogueItem = (product, itemInstructions = "") => {
    const avail = availabilityInfo(product);
    if (avail.status === "unavailable") return;
    const price = lowestPriceKobo(product);
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id && !i.variantId);
      if (existing) {
        return prev.map((i) => i.productId === product.id && !i.variantId ? { ...i, quantity: i.quantity + 1, instructions: itemInstructions || i.instructions } : i);
      }
      return [...prev, {
        key: product.id,
        productId: product.id,
        variantId: null,
        variantLabel: null,
        itemName: product.name,
        unit: product.unit,
        image: product.image,
        quantity: 1,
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

  const prepareCheckout = async () => {
    if (isGuest) {
      router.push("/auth/signin?redirect=/go/shop");
      return;
    }
    if (!cart.length || !addressId) {
      setError("Add at least one item and select a saved delivery address.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const idempotencyKey = `shop-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const items = cart.map((item) => item.productId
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
        });
      const result = await goApi.createShopOrder({ idempotencyKey, addressId, items, instructions });
      setReview(result);
    } catch (err) {
      setError(err.response?.data?.message || "Could not prepare checkout. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const payOrder = async () => {
    if (!review?.order?.id) return;
    setSubmitting(true);
    setError("");
    try {
      const result = await goApi.initializeShopPayment(review.order.id, { paymentMethod });
      if (result.payment?.authorizationUrl) {
        window.location.href = result.payment.authorizationUrl;
        return;
      }
      if (result.payment?.paid) {
        setCart([]);
        try { window.localStorage.removeItem(CART_KEY); } catch { }
        router.push(`/go/orders/${review.order.id}?type=shop`);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Could not initialize payment.");
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-zinc-50 pb-36 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-3 py-2.5">
          <div className="flex items-center gap-2.5">
            <Link
              href="/home"
              className="grid h-8 w-8 place-items-center rounded-full bg-zinc-100 text-zinc-900 transition hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-100"
              aria-label="Back to Home"
            >
              <ArrowLeft size={16} />
            </Link>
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

      <div className="mx-auto max-w-3xl px-3 pt-3">
        {/* Hero Banner with real /go/shop-hero.jpg artwork */}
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
              Shop from our catalogue or request anything.
            </p>
            <div className="mt-2 h-1 w-16 rounded-full bg-orange-600" />
          </div>
        </section>

        {/* Search + Filter */}
        <div className="mt-3 flex items-center gap-2">
          <label className="relative flex-1">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-orange-600" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search for products..."
              className="h-9 w-full rounded-full border border-zinc-200 bg-white pl-9 pr-3 text-xs outline-none placeholder:text-zinc-400 focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </label>
          <button
            type="button"
            onClick={() => setShowFilters((s) => !s)}
            className={`inline-flex h-9 items-center gap-1 rounded-full border px-3 text-[11px] font-bold transition ${showFilters || availabilityFilter !== "all"
              ? "border-orange-500 bg-zinc-100 text-orange-600 dark:bg-orange-950/50"
              : "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
              }`}
          >
            <Filter size={13} />
            Filter
          </button>
        </div>

        {showFilters && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-2xl border border-zinc-200 bg-white p-3 text-xs dark:border-zinc-800 dark:bg-zinc-900">
            <span className="font-bold text-zinc-600 dark:text-zinc-300">Availability:</span>
            {[
              { id: "all", label: "All items" },
              { id: "in_stock", label: "Hide unavailable" },
              { id: "available", label: "Available now" },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAvailabilityFilter(opt.id)}
                className={`rounded-full px-3 py-1 font-bold transition ${availabilityFilter === opt.id ? "bg-orange-600 text-white" : "bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-200"
                  }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {error && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
            <span>{error}</span>
            <button type="button" onClick={() => setError("")} aria-label="Dismiss error"><X size={14} /></button>
          </div>
        )}

        {/* Shop Categories — styled like MelaChow Food Categories with default skeleton + 5-min cache */}
        <section className="mt-4">
          {categoriesLoading || (categoriesError && categories.length === 0) ? (
            <div className="relative -mx-2">
              <div className="no-scrollbar flex gap-3 overflow-x-auto overscroll-x-contain px-3 pb-2 pt-1 sm:gap-4 sm:px-4">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="flex min-w-[68px] flex-col items-center gap-2 sm:min-w-[85px]">
                    <div className="h-16 w-16 animate-pulse rounded-[22px] bg-zinc-200 dark:bg-zinc-800 sm:h-20 sm:w-20 sm:rounded-[28px]" />
                    <div className="h-3 w-14 animate-pulse rounded bg-zinc-200/80 dark:bg-zinc-800" />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="relative -mx-2">
              <div className="pointer-events-none absolute bottom-0 left-0 top-0 z-10 w-5 bg-gradient-to-r from-zinc-50 to-transparent dark:from-zinc-950 sm:w-10" />
              <div className="pointer-events-none absolute bottom-0 right-0 top-0 z-10 w-5 bg-gradient-to-l from-zinc-50 to-transparent dark:from-zinc-950 sm:w-10" />
              <div className="no-scrollbar flex snap-x gap-3 overflow-x-auto overscroll-x-contain px-3 pb-2 pt-1 sm:gap-4 sm:px-4">
                <button
                  type="button"
                  onClick={() => setCategoryId("")}
                  className="group flex min-w-[68px] shrink-0 snap-center flex-col items-center gap-1.5 text-center sm:min-w-[85px]"
                >
                  <div
                    className={`relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-[22px] border text-2xl transition-all duration-200 sm:h-20 sm:w-20 sm:rounded-[28px] ${
                      categoryId === ""
                        ? "border-orange-500 bg-orange-600 text-white shadow-md shadow-orange-600/20"
                        : "border-zinc-200 bg-white text-zinc-700 shadow-xs hover:border-orange-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                    }`}
                  >
                    ✨
                  </div>
                  <span
                    className={`text-[11px] font-bold leading-tight ${
                      categoryId === "" ? "text-orange-600" : "text-zinc-700 dark:text-zinc-300"
                    }`}
                  >
                    All
                  </span>
                </button>
                {categories.map((cat) => {
                  const active = categoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryId(cat.id)}
                      className="group flex min-w-[68px] shrink-0 snap-center flex-col items-center gap-1.5 text-center sm:min-w-[85px]"
                    >
                      <div
                        className={`relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-[22px] border transition-all duration-200 sm:h-20 sm:w-20 sm:rounded-[28px] ${
                          active
                            ? "border-orange-500 bg-orange-50 ring-2 ring-orange-500/25 shadow-md shadow-orange-600/15 dark:bg-orange-950/30"
                            : "border-zinc-200 bg-white shadow-xs hover:border-orange-300 dark:border-zinc-800 dark:bg-zinc-900"
                        }`}
                      >
                        {cat.image ? (
                          <img src={cat.image} alt={cat.name} className="h-full w-full object-cover" />
                        ) : (
                          <span className="text-2xl">{categoryIconEmoji(cat.name)}</span>
                        )}
                      </div>
                      <span
                        className={`line-clamp-2 max-w-[74px] text-[11px] font-bold leading-tight sm:max-w-[88px] ${
                          active ? "text-orange-600" : "text-zinc-700 dark:text-zinc-300"
                        }`}
                      >
                        {cat.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Popular Products Header */}
        <div className="mt-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="h-5 w-1 rounded-full bg-orange-600" />
            <h3 className="text-base font-extrabold">
              {categoryId ? categories.find((c) => c.id === categoryId)?.name || "Products" : "Popular Products"}
            </h3>
          </div>
          {filteredProducts.length > 12 && (
            <button
              type="button"
              onClick={() => setShowAllProducts((s) => !s)}
              className="inline-flex items-center gap-1 text-xs font-extrabold text-orange-600"
            >
              {showAllProducts ? "Show Less" : "See All"} <ArrowRight size={14} />
            </button>
          )}
        </div>

        {/* Product Grid */}
        {loading ? (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="h-56 animate-pulse rounded-2xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900" />
            ))}
          </div>
        ) : visibleProducts.length === 0 ? (
          <div className="mt-4 rounded-3xl border border-zinc-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-sm font-bold">No catalogue products matched your search.</p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Use Request Anything below and our shopping agents will source it for you.</p>
            <button
              type="button"
              onClick={() => setRequestOpen(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-orange-600 px-5 py-2.5 text-xs font-extrabold text-white"
            >
              Request Anything <ArrowRight size={14} />
            </button>
          </div>
        ) : (
          <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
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
                  className="flex flex-col justify-between overflow-hidden rounded-2xl border border-zinc-200 bg-white p-2 shadow-sm transition hover:border-orange-400 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <button
                    type="button"
                    onClick={() => openProductModal(product)}
                    className="text-left"
                  >
                    <div className="relative h-24 w-full overflow-hidden rounded-xl bg-zinc-50 dark:bg-zinc-800">
                      {product.image ? (
                        <img src={product.image} alt={product.name} className="h-full w-full object-contain p-1.5" />
                      ) : (
                        <div className="grid h-full w-full place-items-center text-2xl">🛍️</div>
                      )}
                      <span className={`absolute left-1 top-1 rounded-full px-1.5 py-0.5 text-[8.5px] font-extrabold ${avail.tone}`}>
                        {avail.label}
                      </span>
                      {hasVariants && (
                        <span className="absolute bottom-1 right-1 rounded-full bg-zinc-900/80 px-1.5 py-0.5 text-[8.5px] font-bold text-white">
                          {variants.length} sizes
                        </span>
                      )}
                    </div>
                    <h4 className="mt-1.5 line-clamp-2 text-[11px] font-extrabold leading-snug sm:text-xs">
                      {product.name}
                    </h4>
                    <p className="mt-0.5 text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                      {hasVariants ? `${variants.length} options` : product.unit}{product.brand ? ` · ${product.brand}` : ""}
                    </p>
                    <p className="mt-1 text-xs font-extrabold text-orange-600 sm:text-sm">
                      {price > 0 ? `${hasVariants ? "From " : ""}${naira(price)}` : "Price on confirm"}
                    </p>
                  </button>

                  <div className="mt-2">
                    {hasVariants ? (
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => openProductModal(product)}
                        className={`flex h-8 w-full items-center justify-center gap-1 rounded-full px-2.5 text-[11px] font-extrabold shadow-sm transition disabled:bg-zinc-200 disabled:text-zinc-500 dark:disabled:bg-zinc-800 ${
                          variantCartCount > 0
                            ? "border border-orange-500 bg-orange-50 text-orange-700 hover:bg-orange-100 dark:bg-orange-950/40 dark:text-orange-300"
                            : "bg-orange-600 text-white hover:bg-orange-700"
                        }`}
                      >
                        <ShoppingCart size={12} />
                        {disabled ? "Unavailable" : variantCartCount > 0 ? `${variantCartCount} in Cart · Edit` : "Choose Size"}
                      </button>
                    ) : inCart ? (
                      <div className="flex h-8 items-center justify-between rounded-full bg-zinc-100 px-1 dark:bg-zinc-800">
                        <button
                          type="button"
                          onClick={() => updateCartQty(inCart.key, -1)}
                          className="grid h-6 w-6 place-items-center rounded-full bg-white text-zinc-900 shadow-sm dark:bg-zinc-700 dark:text-white"
                          aria-label="Decrease quantity"
                        >
                          <Minus size={12} />
                        </button>
                        <span className="text-[11px] font-extrabold">{inCart.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(inCart.key, 1)}
                          className="grid h-6 w-6 place-items-center rounded-full bg-orange-600 text-white shadow-sm"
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
                        className="flex h-8 w-full items-center justify-center gap-1 rounded-full bg-orange-600 px-2.5 text-[11px] font-extrabold text-white shadow-sm transition hover:bg-orange-700 disabled:bg-zinc-200 disabled:text-zinc-500 dark:disabled:bg-zinc-800"
                      >
                        <ShoppingCart size={12} />
                        {disabled ? "Unavailable" : "Add to Cart"}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Request Anything Bottom Banner */}
        <section className="mt-6 flex flex-col items-start justify-between gap-3 rounded-[22px] border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:flex-row sm:items-center sm:p-5">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white text-orange-600 shadow-sm dark:bg-zinc-800">
              <ShoppingBag size={22} />
            </div>
            <div>
              <h3 className="text-sm font-extrabold">Can&apos;t find what you need?</h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">Request it and we&apos;ll get it for you in the same order.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setRequestOpen(true)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 border-orange-500 bg-white px-4 py-2 text-xs font-extrabold text-orange-600 transition hover:bg-orange-600 hover:text-white dark:bg-zinc-900"
          >
            Request Anything <ArrowRight size={14} />
          </button>
        </section>
      </div>

      {/* Floating Request Anything Button (always reachable without scrolling 20-30+ products) */}
      {!requestOpen && !cartOpen && !selectedProduct && (
        <button
          type="button"
          onClick={() => setRequestOpen(true)}
          className={`fixed right-3 z-30 inline-flex items-center gap-1.5 rounded-full border border-zinc-700/60 bg-zinc-900 px-3.5 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-zinc-900/20 transition hover:bg-orange-600 active:scale-95 ${cartCount > 0 ? "bottom-36 md:bottom-22" : "bottom-20 md:bottom-6"
            }`}
          aria-label="Request Anything on MelaChow Go"
        >
          <ShoppingBag size={14} className="text-orange-400" />
          <span>MelaChow Request</span>
        </button>
      )}

      {/* Floating Cart Bar safely above BottomNav */}
      {cartCount > 0 && !cartOpen && (
        <div className="fixed bottom-20 left-0 right-0 z-30 px-4 md:bottom-6">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="mx-auto flex w-full max-w-xl items-center justify-between rounded-full bg-orange-600 px-5 py-3.5 text-white shadow-xl shadow-orange-600/20 transition hover:bg-orange-700"
          >
            <span className="flex items-center gap-2 text-sm font-extrabold">
              <span className="grid h-6 min-w-6 place-items-center rounded-full bg-white/20 px-1.5 text-xs">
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

                {!hasModalVariants && (selectedProduct.branchProducts || []).length > 0 && (
                  <div className="mt-3 rounded-2xl bg-zinc-50 p-3 text-xs dark:bg-zinc-800">
                    <p className="font-bold">Branch Availability</p>
                    <div className="mt-1.5 space-y-1">
                      {selectedProduct.branchProducts.map((bp) => (
                        <div key={bp.id} className="flex items-center justify-between">
                          <span className="text-zinc-600 dark:text-zinc-300">{bp.branch?.name || "Branch"}</span>
                          <span className="font-bold">
                            {naira(bp.price)} · {bp.availabilityStatus}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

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
                  <button
                    type="button"
                    disabled={availabilityInfo(selectedProduct).status === "unavailable"}
                    onClick={() => {
                      addCatalogueItem(selectedProduct, productNote);
                      setSelectedProduct(null);
                    }}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-orange-600 text-sm font-extrabold text-white shadow-sm hover:bg-orange-700 disabled:bg-zinc-200 disabled:text-zinc-500 dark:disabled:bg-zinc-800"
                  >
                    <ShoppingCart size={16} /> Add to Cart
                  </button>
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
            <div>
              <p className="text-[10px] font-bold uppercase text-orange-600">MelaChow Go Shop</p>
              <h3 className="text-base font-extrabold">
                {review ? "Confirm & Pay" : `Your Shopping Cart (${cartCount})`}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => { setCartOpen(false); setReview(null); }}
              aria-label="Close shopping cart"
              className="grid h-9 w-9 place-items-center rounded-full bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
            >
              <X size={18} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-4 py-4">
            <div className="mx-auto max-w-lg">

              {!review ? (
                <>
                  {cart.length === 0 ? (
                    <div className="py-10 text-center">
                      <p className="text-sm font-bold">Your Go shopping cart is empty.</p>
                      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Add essentials from the catalogue or request any custom item.</p>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-3">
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
                              {showAddAddress ? "Cancel" : addresses.length > 0 ? "+ Add / Pin New" : "+ Capture Address"}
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

                      <button
                        type="button"
                        disabled={submitting}
                        onClick={prepareCheckout}
                        className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-orange-600 text-sm font-extrabold text-white shadow-md shadow-orange-600/20 disabled:opacity-50"
                      >
                        {submitting ? <Loader2 size={18} className="animate-spin" /> : null}
                        {isGuest ? "Sign in to Checkout" : "Review & Get Delivery Fee"}
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="mt-4 space-y-4">
                  <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4 text-sm dark:border-zinc-800 dark:bg-zinc-800/60">
                    <div className="flex justify-between py-1">
                      <span className="text-zinc-600 dark:text-zinc-300">Authorised Shopping Budget</span>
                      <span className="font-bold">{naira(review.order?.authorisedShoppingBudget)}</span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-zinc-600 dark:text-zinc-300">Shopping Service Fee</span>
                      <span className="font-bold">{naira(review.order?.serviceFee)}</span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-zinc-600 dark:text-zinc-300">Delivery Fee</span>
                      <span className="font-bold">{naira(review.order?.deliveryFee)}</span>
                    </div>
                    <div className="mt-2 flex justify-between border-t border-zinc-200 pt-2 text-base font-extrabold dark:border-zinc-700">
                      <span>Total Payable</span>
                      <span className="text-orange-600">{naira(review.totalKobo)}</span>
                    </div>
                    {review.quote?.distanceMeters != null && (
                      <p className="mt-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                        Estimated straight-line distance from fulfilment branch: {(Number(review.quote.distanceMeters) / 1000).toFixed(1)} km. Unused shopping funds are automatically refunded to your wallet.
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-extrabold">Select Payment Method</p>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setPaymentMethod("paystack")}
                        className={`flex items-center gap-2 rounded-2xl border p-3 text-left text-xs font-bold transition ${paymentMethod === "paystack" ? "border-orange-500 bg-zinc-100 dark:bg-orange-950/40" : "border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-800"
                          }`}
                      >
                        <CreditCard size={16} className="text-orange-600" />
                        <div>
                          <p>Paystack</p>
                          <p className="text-[10px] font-normal opacity-75">Card / Transfer</p>
                        </div>
                        {paymentMethod === "paystack" && <Check size={14} className="ml-auto text-orange-600" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentMethod("wallet")}
                        className={`flex items-center gap-2 rounded-2xl border p-3 text-left text-xs font-bold transition ${paymentMethod === "wallet" ? "border-orange-500 bg-zinc-100 dark:bg-orange-950/40" : "border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-800"
                          }`}
                      >
                        <Wallet size={16} className="text-orange-600" />
                        <div>
                          <p>Wallet</p>
                          <p className="text-[10px] font-normal opacity-75">{walletKobo != null ? naira(walletKobo) : "MelaChow Wallet"}</p>
                        </div>
                        {paymentMethod === "wallet" && <Check size={14} className="ml-auto text-orange-600" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      onClick={() => setReview(null)}
                      className="h-12 rounded-full border border-zinc-200 px-5 text-xs font-extrabold dark:border-zinc-700"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={payOrder}
                      className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-orange-600 text-sm font-extrabold text-white shadow-md shadow-orange-600/20 disabled:opacity-50"
                    >
                      {submitting ? <Loader2 size={18} className="animate-spin" /> : null}
                      Pay {naira(review.totalKobo)} →
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
