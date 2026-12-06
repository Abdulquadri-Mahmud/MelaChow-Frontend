"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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

const CART_KEY = "melachow-go-shop-cart-v1";
const naira = (kobo) => `₦${Math.round(Number(kobo || 0) / 100).toLocaleString()}`;
const availabilityInfo = (product) => {
  const rows = product.branchProducts || [];
  if (!rows.length) return { status: "limited", label: "Confirmation required", tone: "bg-amber-50 text-amber-700" };
  if (rows.some((bp) => bp.availabilityStatus === "available")) return { status: "available", label: "Available", tone: "bg-emerald-50 text-emerald-700" };
  if (rows.some((bp) => bp.availabilityStatus === "limited")) return { status: "limited", label: "Confirmation required", tone: "bg-amber-50 text-amber-700" };
  return { status: "unavailable", label: "Currently unavailable", tone: "bg-zinc-100 text-zinc-500" };
};
const lowestPriceKobo = (product) => {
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
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [addresses, setAddresses] = useState([]);
  const [isGuest, setIsGuest] = useState(false);
  const [walletKobo, setWalletKobo] = useState(null);
  const [addressId, setAddressId] = useState("");
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [availabilityFilter, setAvailabilityFilter] = useState("all");
  const [showFilters, setShowFilters] = useState(false);
  const [showAllProducts, setShowAllProducts] = useState(false);
  const [cart, setCart] = useState([]);
  const [instructions, setInstructions] = useState("");
  const [selectedProduct, setSelectedProduct] = useState(null);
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
    } catch {}
  }, []);

  useEffect(() => {
    try { window.localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch {}
  }, [cart]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [catRes, prodRes] = await Promise.all([goApi.categories(), goApi.products()]);
        if (!active) return;
        setCategories(catRes.categories || []);
        setProducts(prodRes.products || []);
      } catch (err) {
        if (active) setError(err.response?.data?.message || "Could not load MelaChow Go Shop catalogue.");
      } finally {
        if (active) setLoading(false);
      }

      try {
        const [addrRes, walletRes] = await Promise.all([goApi.myAddresses(), goApi.myWallet()]);
        if (!active) return;
        const rows = addrRes?.addresses || addrRes?.data || [];
        setAddresses(rows);
        const preferred = rows.find((a) => a.isDefault) || rows[0];
        if (preferred) setAddressId(preferred.id || preferred._id);
        const bal = walletRes?.balance ?? walletRes?.data?.balance ?? walletRes?.wallet?.balance;
        if (bal != null && Number.isFinite(Number(bal))) setWalletKobo(Number(bal));
      } catch (err) {
        if (active && [401, 403].includes(Number(err?.response?.status))) setIsGuest(true);
      }
    })();
    return () => { active = false; };
  }, []);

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

  const addCatalogueItem = (product, itemInstructions = "") => {
    const avail = availabilityInfo(product);
    if (avail.status === "unavailable") return;
    const price = lowestPriceKobo(product);
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        return prev.map((i) => i.productId === product.id ? { ...i, quantity: i.quantity + 1, instructions: itemInstructions || i.instructions } : i);
      }
      return [...prev, {
        key: product.id,
        productId: product.id,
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
      router.push("/auth/login?redirect=/go/shop");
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
        ? { productId: item.productId, quantity: item.quantity, instructions: item.instructions || "" }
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
        try { window.localStorage.removeItem(CART_KEY); } catch {}
        router.push(`/go/orders/${review.order.id}?type=shop`);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Could not initialize payment.");
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#FFFDFB] pb-32 text-[#4A1E0A]">
      {/* Sticky Header matching Mockup 3 */}
      <header className="sticky top-0 z-30 border-b border-[#FFE5D0] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <Link
              href="/home"
              className="grid h-10 w-10 place-items-center rounded-full bg-[#FFF3E8] text-[#4A1E0A] transition hover:bg-[#FFE3CC]"
              aria-label="Back to Home"
            >
              <ArrowLeft size={18} />
            </Link>
            <div>
              <p className="text-[11px] font-bold text-[#FF6B00]">MelaChow Go</p>
              <h1 className="text-lg font-extrabold leading-tight text-[#4A1E0A]">Shop</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/go/orders"
              className="hidden rounded-full border border-[#FFD6B5] px-3 py-1.5 text-xs font-bold text-[#4A1E0A] hover:border-[#FF6B00] sm:inline-flex"
            >
              My Orders
            </Link>
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="relative grid h-10 w-10 place-items-center rounded-full bg-[#FFF3E8] text-[#FF6B00] transition hover:bg-[#FFE3CC]"
              aria-label="Open shopping cart"
            >
              <ShoppingCart size={20} />
              {cartCount > 0 && (
                <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#FF6B00] px-1 text-[10px] font-extrabold text-white shadow">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 pt-4">
        {/* Hero Banner matching Mockup 3 */}
        <section className="relative overflow-hidden rounded-[24px] border border-[#FFE3CC] bg-gradient-to-r from-[#FFF3E8] via-[#FFF8F2] to-[#FFE8D1] p-5 shadow-sm sm:p-7">
          <div className="max-w-md">
            <h2 className="text-2xl font-extrabold leading-tight text-[#4A1E0A] sm:text-3xl">
              Your Everyday Essentials <span className="text-[#FF6B00]">Delivered!</span>
            </h2>
            <p className="mt-2 text-xs font-medium text-[#6B4423] sm:text-sm">
              Shop from our catalogue or request anything.
            </p>
            <div className="mt-2.5 h-1 w-24 rounded-full bg-[#FF6B00]" />
          </div>
        </section>

        {/* Search + Filter Bar matching Mockup 3 */}
        <div className="mt-4 flex items-center gap-2">
          <label className="relative flex-1">
            <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#FF6B00]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search for products..."
              className="h-11 w-full rounded-full border border-[#FFE3CC] bg-white pl-10 pr-4 text-sm text-[#4A1E0A] outline-none placeholder:text-[#6B4423]/50 focus:border-[#FF6B00]"
            />
          </label>
          <button
            type="button"
            onClick={() => setShowFilters((s) => !s)}
            className={`inline-flex h-11 items-center gap-1.5 rounded-full border px-4 text-xs font-bold transition ${
              showFilters || availabilityFilter !== "all"
                ? "border-[#FF6B00] bg-[#FFF3E8] text-[#FF6B00]"
                : "border-[#FFE3CC] bg-white text-[#4A1E0A]"
            }`}
          >
            <Filter size={15} />
            Filter
          </button>
        </div>

        {showFilters && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-2xl border border-[#FFE5D0] bg-white p-3 text-xs">
            <span className="font-bold text-[#6B4423]">Availability:</span>
            {[
              { id: "all", label: "All items" },
              { id: "in_stock", label: "Hide unavailable" },
              { id: "available", label: "Available now" },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAvailabilityFilter(opt.id)}
                className={`rounded-full px-3 py-1 font-bold transition ${
                  availabilityFilter === opt.id ? "bg-[#FF6B00] text-white" : "bg-[#FFF3E8] text-[#4A1E0A]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {error && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
            <span>{error}</span>
            <button type="button" onClick={() => setError("")} aria-label="Dismiss error"><X size={14} /></button>
          </div>
        )}

        {/* Horizontal Circular Category Icons matching Mockup 3 */}
        <section className="mt-4 overflow-x-auto pb-2">
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setCategoryId("")}
              className="flex w-[74px] shrink-0 flex-col items-center gap-1.5 text-center"
            >
              <span
                className={`grid h-14 w-14 place-items-center rounded-full border-2 text-xl transition ${
                  categoryId === "" ? "border-[#FF6B00] bg-[#FFF3E8] shadow-sm" : "border-[#FFE5D0] bg-white"
                }`}
              >
                ✨
              </span>
              <span className={`text-[11px] font-bold leading-tight ${categoryId === "" ? "text-[#FF6B00]" : "text-[#4A1E0A]"}`}>
                All
              </span>
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryId(cat.id)}
                className="flex w-[74px] shrink-0 flex-col items-center gap-1.5 text-center"
              >
                <span
                  className={`grid h-14 w-14 place-items-center overflow-hidden rounded-full border-2 bg-white text-xl transition ${
                    categoryId === cat.id ? "border-[#FF6B00] shadow-sm" : "border-[#FFE5D0]"
                  }`}
                >
                  {cat.image ? (
                    <img src={cat.image} alt={cat.name} className="h-full w-full object-cover" />
                  ) : (
                    categoryIconEmoji(cat.name)
                  )}
                </span>
                <span className={`line-clamp-2 text-[11px] font-bold leading-tight ${categoryId === cat.id ? "text-[#FF6B00]" : "text-[#4A1E0A]"}`}>
                  {cat.name}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Popular Products Header matching Mockup 3 */}
        <div className="mt-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="h-5 w-1 rounded-full bg-[#FF6B00]" />
            <h3 className="text-base font-extrabold text-[#4A1E0A]">
              {categoryId ? categories.find((c) => c.id === categoryId)?.name || "Products" : "Popular Products"}
            </h3>
          </div>
          {filteredProducts.length > 12 && (
            <button
              type="button"
              onClick={() => setShowAllProducts((s) => !s)}
              className="inline-flex items-center gap-1 text-xs font-extrabold text-[#FF6B00]"
            >
              {showAllProducts ? "Show Less" : "See All"} <ArrowRight size={14} />
            </button>
          )}
        </div>

        {/* Product Grid matching Mockup 3 */}
        {loading ? (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="h-56 animate-pulse rounded-2xl border border-[#FFE5D0] bg-white p-3" />
            ))}
          </div>
        ) : visibleProducts.length === 0 ? (
          <div className="mt-4 rounded-3xl border border-[#FFE5D0] bg-white p-8 text-center">
            <p className="text-sm font-bold text-[#4A1E0A]">No catalogue products matched your search.</p>
            <p className="mt-1 text-xs text-[#6B4423]/75">Use Request Anything below and our shopping agents will source it for you.</p>
            <button
              type="button"
              onClick={() => setRequestOpen(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#FF6B00] px-5 py-2.5 text-xs font-extrabold text-white"
            >
              Request Anything <ArrowRight size={14} />
            </button>
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {visibleProducts.map((product) => {
              const price = lowestPriceKobo(product);
              const avail = availabilityInfo(product);
              const inCart = cart.find((c) => c.productId === product.id);
              const disabled = avail.status === "unavailable";
              return (
                <article
                  key={product.id}
                  className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[#FFE5D0] bg-white p-2.5 shadow-sm transition hover:border-[#FFA500] sm:p-3"
                >
                  <button
                    type="button"
                    onClick={() => { setSelectedProduct(product); setProductNote(""); }}
                    className="text-left"
                  >
                    <div className="relative h-28 w-full overflow-hidden rounded-xl bg-[#FFF8F2] sm:h-32">
                      {product.image ? (
                        <img src={product.image} alt={product.name} className="h-full w-full object-contain p-2" />
                      ) : (
                        <div className="grid h-full w-full place-items-center text-3xl">🛍️</div>
                      )}
                      <span className={`absolute left-1.5 top-1.5 rounded-full px-2 py-0.5 text-[9px] font-extrabold ${avail.tone}`}>
                        {avail.label}
                      </span>
                    </div>
                    <h4 className="mt-2 line-clamp-2 text-xs font-extrabold leading-snug text-[#4A1E0A] sm:text-sm">
                      {product.name}
                    </h4>
                    <p className="mt-0.5 text-[11px] font-medium text-[#6B4423]/70">
                      {product.unit}{product.brand ? ` · ${product.brand}` : ""}
                    </p>
                    <p className="mt-1.5 text-sm font-extrabold text-[#FF6B00]">
                      {price > 0 ? naira(price) : "Price on confirm"}
                    </p>
                  </button>

                  <div className="mt-2.5">
                    {inCart ? (
                      <div className="flex h-9 items-center justify-between rounded-full bg-[#FFF3E8] px-1.5">
                        <button
                          type="button"
                          onClick={() => updateCartQty(inCart.key, -1)}
                          className="grid h-7 w-7 place-items-center rounded-full bg-white text-[#4A1E0A] shadow-sm"
                          aria-label="Decrease quantity"
                        >
                          <Minus size={14} />
                        </button>
                        <span className="text-xs font-extrabold text-[#4A1E0A]">{inCart.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(inCart.key, 1)}
                          className="grid h-7 w-7 place-items-center rounded-full bg-[#FF6B00] text-white shadow-sm"
                          aria-label="Increase quantity"
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => addCatalogueItem(product)}
                        className="flex h-9 w-full items-center justify-center gap-1.5 rounded-full bg-[#FF6B00] px-3 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#e55f00] disabled:bg-zinc-200 disabled:text-zinc-500"
                      >
                        <ShoppingCart size={13} />
                        {disabled ? "Unavailable" : "Add to Cart"}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Request Anything Bottom Banner matching Mockup 3 */}
        <section className="mt-6 flex flex-col items-start justify-between gap-3 rounded-[22px] border border-[#FFE3CC] bg-[#FFF5EC] p-4 sm:flex-row sm:items-center sm:p-5">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white text-[#FF6B00] shadow-sm">
              <ShoppingBag size={22} />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#4A1E0A]">Can&apos;t find what you need?</h3>
              <p className="text-xs text-[#6B4423]/80">Request it and we&apos;ll get it for you in the same order.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setRequestOpen(true)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 border-[#FF6B00] bg-white px-4 py-2 text-xs font-extrabold text-[#FF6B00] transition hover:bg-[#FF6B00] hover:text-white"
          >
            Request Anything <ArrowRight size={14} />
          </button>
        </section>
      </div>

      {/* Floating Cart Bar when cart has items */}
      {cartCount > 0 && !cartOpen && (
        <div className="fixed bottom-20 left-0 right-0 z-30 px-4">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="mx-auto flex w-full max-w-xl items-center justify-between rounded-full bg-[#FF6B00] px-5 py-3.5 text-white shadow-xl shadow-[#FF6B00]/30 transition hover:bg-[#e55f00]"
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

      {/* Product Details Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#FF6B00]">{selectedProduct.category?.name || "Shop"}</span>
              <button type="button" onClick={() => setSelectedProduct(null)} className="grid h-8 w-8 place-items-center rounded-full bg-[#FFF3E8] text-[#4A1E0A]">
                <X size={16} />
              </button>
            </div>
            <div className="mt-3 grid h-44 place-items-center overflow-hidden rounded-2xl bg-[#FFF8F2]">
              {selectedProduct.image ? (
                <img src={selectedProduct.image} alt={selectedProduct.name} className="h-full w-full object-contain p-3" />
              ) : (
                <span className="text-5xl">🛍️</span>
              )}
            </div>
            <h3 className="mt-4 text-lg font-extrabold text-[#4A1E0A]">{selectedProduct.name}</h3>
            <p className="text-xs font-semibold text-[#6B4423]/75">
              {selectedProduct.unit}{selectedProduct.brand ? ` · ${selectedProduct.brand}` : ""}
            </p>
            <p className="mt-2 text-xl font-extrabold text-[#FF6B00]">
              {lowestPriceKobo(selectedProduct) > 0 ? naira(lowestPriceKobo(selectedProduct)) : "Price confirmed before purchase"}
            </p>
            {selectedProduct.description && (
              <p className="mt-2 text-xs leading-relaxed text-[#6B4423]">{selectedProduct.description}</p>
            )}
            {(selectedProduct.branchProducts || []).length > 0 && (
              <div className="mt-3 rounded-2xl bg-[#FFF8F2] p-3 text-xs">
                <p className="font-bold text-[#4A1E0A]">Branch Availability</p>
                <div className="mt-1.5 space-y-1">
                  {selectedProduct.branchProducts.map((bp) => (
                    <div key={bp.id} className="flex items-center justify-between">
                      <span className="text-[#6B4423]">{bp.branch?.name || "Branch"}</span>
                      <span className="font-bold text-[#4A1E0A]">
                        {naira(bp.price)} · {bp.availabilityStatus}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <label className="mt-3 block text-xs font-bold text-[#4A1E0A]">
              Item instructions (optional)
              <input
                value={productNote}
                onChange={(e) => setProductNote(e.target.value)}
                placeholder="e.g. Ripe ones only, or call if brand differs"
                className="mt-1 h-10 w-full rounded-xl border border-[#FFE3CC] px-3 text-xs font-normal outline-none focus:border-[#FF6B00]"
              />
            </label>
            <button
              type="button"
              disabled={availabilityInfo(selectedProduct).status === "unavailable"}
              onClick={() => {
                addCatalogueItem(selectedProduct, productNote);
                setSelectedProduct(null);
              }}
              className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#FF6B00] text-sm font-extrabold text-white disabled:bg-zinc-200 disabled:text-zinc-500"
            >
              <ShoppingCart size={16} /> Add to Cart
            </button>
          </div>
        </div>
      )}

      {/* Request Anything Modal */}
      {requestOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
          <form onSubmit={addCustomItem} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase text-[#FF6B00]">MelaChow Go</p>
                <h3 className="text-lg font-extrabold text-[#4A1E0A]">Request Anything</h3>
              </div>
              <button type="button" onClick={() => setRequestOpen(false)} className="grid h-8 w-8 place-items-center rounded-full bg-[#FFF3E8] text-[#4A1E0A]">
                <X size={16} />
              </button>
            </div>
            <p className="mt-1 text-xs text-[#6B4423]/80">
              Add custom items directly into your current shopping cart. Unused budget is refunded automatically.
            </p>
            <div className="mt-4 space-y-3">
              <input
                required
                value={custom.itemName}
                onChange={(e) => setCustom((c) => ({ ...c, itemName: e.target.value }))}
                placeholder="Product name *"
                className="h-11 w-full rounded-xl border border-[#FFE3CC] px-3.5 text-sm outline-none focus:border-[#FF6B00]"
              />
              <textarea
                rows={2}
                value={custom.description}
                onChange={(e) => setCustom((c) => ({ ...c, description: e.target.value }))}
                placeholder="Description (size, colour, flavour...)"
                className="w-full rounded-xl border border-[#FFE3CC] p-3 text-sm outline-none focus:border-[#FF6B00]"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  required
                  type="number"
                  min="1"
                  value={custom.quantity}
                  onChange={(e) => setCustom((c) => ({ ...c, quantity: e.target.value }))}
                  placeholder="Quantity *"
                  className="h-11 w-full rounded-xl border border-[#FFE3CC] px-3.5 text-sm outline-none focus:border-[#FF6B00]"
                />
                <input
                  required
                  type="number"
                  min="100"
                  value={custom.maximumBudgetNaira}
                  onChange={(e) => setCustom((c) => ({ ...c, maximumBudgetNaira: e.target.value }))}
                  placeholder="Max budget (₦) *"
                  className="h-11 w-full rounded-xl border border-[#FFE3CC] px-3.5 text-sm outline-none focus:border-[#FF6B00]"
                />
              </div>
              <input
                value={custom.preferredBrand}
                onChange={(e) => setCustom((c) => ({ ...c, preferredBrand: e.target.value }))}
                placeholder="Preferred brand (optional)"
                className="h-11 w-full rounded-xl border border-[#FFE3CC] px-3.5 text-sm outline-none focus:border-[#FF6B00]"
              />
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#FFD6B5] bg-[#FFF8F2] p-3 text-xs font-bold text-[#4A1E0A]">
                <Camera size={16} className="text-[#FF6B00]" />
                {custom.image ? "Photo attached (tap to change)" : "Add optional product photo"}
                <input type="file" accept="image/*" className="hidden" onChange={(e) => handleCustomPhoto(e.target.files?.[0])} />
              </label>
              <input
                value={custom.instructions}
                onChange={(e) => setCustom((c) => ({ ...c, instructions: e.target.value }))}
                placeholder="Additional shopping instructions"
                className="h-11 w-full rounded-xl border border-[#FFE3CC] px-3.5 text-sm outline-none focus:border-[#FF6B00]"
              />
            </div>
            <button
              type="submit"
              className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#FF6B00] text-sm font-extrabold text-white shadow-md shadow-[#FF6B00]/25"
            >
              Add Custom Item to Cart
            </button>
          </form>
        </div>
      )}

      {/* Shopping Cart & Checkout Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl">
            <div className="flex items-center justify-between border-b border-[#FFE5D0] pb-3">
              <div>
                <p className="text-[11px] font-bold uppercase text-[#FF6B00]">MelaChow Go Shop</p>
                <h3 className="text-lg font-extrabold text-[#4A1E0A]">
                  {review ? "Confirm & Pay" : `Your Shopping Cart (${cartCount})`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => { setCartOpen(false); setReview(null); }}
                className="grid h-8 w-8 place-items-center rounded-full bg-[#FFF3E8] text-[#4A1E0A]"
              >
                <X size={16} />
              </button>
            </div>

            {!review ? (
              <>
                {cart.length === 0 ? (
                  <div className="py-10 text-center">
                    <p className="text-sm font-bold text-[#4A1E0A]">Your Go shopping cart is empty.</p>
                    <p className="mt-1 text-xs text-[#6B4423]/75">Add essentials from the catalogue or request any custom item.</p>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    {cart.map((item) => (
                      <div key={item.key} className="flex items-center justify-between gap-3 rounded-2xl border border-[#FFE5D0] bg-[#FFFDFB] p-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-extrabold text-[#4A1E0A]">{item.itemName}</span>
                            {!item.productId && (
                              <span className="rounded-full bg-[#FFF3E8] px-2 py-0.5 text-[10px] font-bold text-[#FF6B00]">Custom</span>
                            )}
                          </div>
                          <p className="text-xs font-semibold text-[#6B4423]/80">
                            {item.productId
                              ? `${naira(item.unitPriceKobo)} × ${item.quantity}`
                              : `Qty ${item.quantity} · Max budget ${naira(item.maximumBudgetKobo)}`}
                          </p>
                          {item.instructions && <p className="mt-0.5 text-[11px] italic text-[#6B4423]/70">{item.instructions}</p>}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button type="button" onClick={() => updateCartQty(item.key, -1)} className="grid h-7 w-7 place-items-center rounded-full border border-[#FFE3CC] bg-white text-[#4A1E0A]">
                            <Minus size={13} />
                          </button>
                          <span className="w-5 text-center text-xs font-extrabold">{item.quantity}</span>
                          <button type="button" onClick={() => updateCartQty(item.key, 1)} className="grid h-7 w-7 place-items-center rounded-full bg-[#FF6B00] text-white">
                            <Plus size={13} />
                          </button>
                          <button type="button" onClick={() => setCart((p) => p.filter((x) => x.key !== item.key))} className="ml-1 text-red-500" aria-label="Remove item">
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    ))}

                    <div className="rounded-2xl border border-[#FFE5D0] bg-[#FFF8F2] p-3.5">
                      <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#4A1E0A]">
                        <MapPin size={14} className="text-[#FF6B00]" /> Delivery Address
                      </label>
                      {isGuest ? (
                        <p className="mt-1.5 text-xs text-[#6B4423]">Sign in to choose a delivery address and complete checkout.</p>
                      ) : addresses.length > 0 ? (
                        <select
                          value={addressId}
                          onChange={(e) => setAddressId(e.target.value)}
                          className="mt-2 h-10 w-full rounded-xl border border-[#FFD6B5] bg-white px-3 text-xs font-semibold text-[#4A1E0A]"
                        >
                          {addresses.map((a) => (
                            <option key={a.id || a._id} value={a.id || a._id}>
                              {a.label ? `${a.label} — ` : ""}{a.addressLine || a.address}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <Link href="/profile/address" className="mt-2 inline-block text-xs font-extrabold text-[#FF6B00] underline">
                          Add a saved delivery address →
                        </Link>
                      )}
                      <textarea
                        rows={2}
                        value={instructions}
                        onChange={(e) => setInstructions(e.target.value)}
                        placeholder="General shopping instructions (optional)"
                        className="mt-2.5 w-full rounded-xl border border-[#FFD6B5] bg-white p-2.5 text-xs outline-none focus:border-[#FF6B00]"
                      />
                    </div>

                    <div className="flex items-center justify-between rounded-2xl bg-[#FFF3E8] px-4 py-3 text-sm font-extrabold text-[#4A1E0A]">
                      <span>Estimated Shopping Subtotal</span>
                      <span className="text-[#FF6B00]">{naira(estimatedSubtotal)}</span>
                    </div>

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={prepareCheckout}
                      className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#FF6B00] text-sm font-extrabold text-white shadow-md shadow-[#FF6B00]/25 disabled:opacity-50"
                    >
                      {submitting ? <Loader2 size={18} className="animate-spin" /> : null}
                      {isGuest ? "Sign in to Checkout" : "Review & Get Delivery Fee"}
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="rounded-2xl border border-[#FFE5D0] bg-[#FFF8F2] p-4 text-sm">
                  <div className="flex justify-between py-1">
                    <span className="text-[#6B4423]">Authorised Shopping Budget</span>
                    <span className="font-bold">{naira(review.order?.authorisedShoppingBudget)}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-[#6B4423]">Shopping Service Fee</span>
                    <span className="font-bold">{naira(review.order?.serviceFee)}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-[#6B4423]">Delivery Fee</span>
                    <span className="font-bold">{naira(review.order?.deliveryFee)}</span>
                  </div>
                  <div className="mt-2 flex justify-between border-t border-[#FFD6B5] pt-2 text-base font-extrabold text-[#4A1E0A]">
                    <span>Total Payable</span>
                    <span className="text-[#FF6B00]">{naira(review.totalKobo)}</span>
                  </div>
                  {review.quote?.distanceMeters != null && (
                    <p className="mt-2 text-[11px] text-[#6B4423]/75">
                      Estimated straight-line distance from fulfilment branch: {(Number(review.quote.distanceMeters) / 1000).toFixed(1)} km. Unused shopping funds are automatically refunded to your wallet.
                    </p>
                  )}
                </div>

                {/* Payment Method Selector */}
                <div className="space-y-2">
                  <p className="text-xs font-extrabold text-[#4A1E0A]">Select Payment Method</p>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod("paystack")}
                      className={`flex items-center gap-2 rounded-2xl border p-3 text-left text-xs font-bold transition ${
                        paymentMethod === "paystack" ? "border-[#FF6B00] bg-[#FFF3E8] text-[#4A1E0A]" : "border-[#FFE5D0] bg-white text-[#6B4423]"
                      }`}
                    >
                      <CreditCard size={16} className="text-[#FF6B00]" />
                      <div>
                        <p>Paystack</p>
                        <p className="text-[10px] font-normal">Card / Transfer</p>
                      </div>
                      {paymentMethod === "paystack" && <Check size={14} className="ml-auto text-[#FF6B00]" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod("wallet")}
                      className={`flex items-center gap-2 rounded-2xl border p-3 text-left text-xs font-bold transition ${
                        paymentMethod === "wallet" ? "border-[#FF6B00] bg-[#FFF3E8] text-[#4A1E0A]" : "border-[#FFE5D0] bg-white text-[#6B4423]"
                      }`}
                    >
                      <Wallet size={16} className="text-[#FF6B00]" />
                      <div>
                        <p>Wallet</p>
                        <p className="text-[10px] font-normal">{walletKobo != null ? naira(walletKobo) : "MelaChow Wallet"}</p>
                      </div>
                      {paymentMethod === "wallet" && <Check size={14} className="ml-auto text-[#FF6B00]" />}
                    </button>
                  </div>
                </div>

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setReview(null)}
                    className="h-12 rounded-full border border-[#FFD6B5] px-5 text-xs font-extrabold text-[#4A1E0A]"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={payOrder}
                    className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[#FF6B00] text-sm font-extrabold text-white shadow-md shadow-[#FF6B00]/25 disabled:opacity-50"
                  >
                    {submitting ? <Loader2 size={18} className="animate-spin" /> : null}
                    Pay {naira(review.totalKobo)} →
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
