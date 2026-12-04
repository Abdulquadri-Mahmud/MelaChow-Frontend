"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import axios from "axios";
import { ArrowLeft, ArrowRight, Check, ChevronDown, LoaderCircle, Plus, Search, ShoppingBasket, Trash2 } from "lucide-react";
import { goApi } from "@/lib/api/go";

const money = (kobo) => `₦${(Number(kobo || 0) / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;
const localKey = "melachow-go-shop-cart-v1";

export default function ShopPage() {
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [addresses, setAddresses] = useState([]);
  const [cart, setCart] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [addressId, setAddressId] = useState("");
  const [instructions, setInstructions] = useState("");
  const [custom, setCustom] = useState({ name: "", description: "", quantity: "1", brand: "", maximumBudget: "", image: "", instructions: "" });
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState(null);

  useEffect(() => {
    try { setCart(JSON.parse(localStorage.getItem(localKey) || "[]")); } catch { setCart([]); }
    Promise.all([
      goApi.categories(),
      goApi.products(),
      axios.get("/api/user/my-address", { withCredentials: true }).then((response) => response.data),
    ]).then(([categoryResult, productResult, addressResult]) => {
      setCategories(categoryResult.categories || []);
      setProducts(productResult.products || []);
      const rows = addressResult.addresses || [];
      setAddresses(rows);
      setAddressId(String(rows.find((row) => row.isDefault)?._id || rows.find((row) => row.isDefault)?.id || rows[0]?._id || rows[0]?.id || ""));
    }).catch((err) => setError(err?.response?.data?.message || "We couldn’t load the Shop catalogue. Please try again."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { try { localStorage.setItem(localKey, JSON.stringify(cart)); } catch {} }, [cart]);

  const visibleProducts = useMemo(() => products.filter((product) => (!selectedCategory || product.categoryId === selectedCategory)
    && (!query || `${product.name} ${product.brand || ""} ${product.description || ""}`.toLowerCase().includes(query.toLowerCase()))), [products, selectedCategory, query]);
  const subtotalEstimate = cart.reduce((sum, item) => {
    if (item.custom) return sum + Number(item.maximumBudgetKobo || 0);
    const row = products.find((product) => product.id === item.productId);
    const prices = (row?.branchProducts || []).map((branchProduct) => Number(branchProduct.price || 0));
    return sum + (prices.length ? Math.min(...prices) * item.quantity : 0);
  }, 0);

  const addProduct = (product) => setCart((current) => {
    const found = current.find((item) => item.productId === product.id);
    return found ? current.map((item) => item.productId === product.id ? { ...item, quantity: item.quantity + 1 } : item) : [...current, { productId: product.id, quantity: 1, custom: false, name: product.name }];
  });
  const updateQuantity = (key, quantity) => setCart((current) => current.map((item) => (item.productId || item.key) === key ? { ...item, quantity: Math.max(0, Number(quantity) || 0) } : item).filter((item) => item.quantity > 0));
  const addCustom = (event) => {
    event.preventDefault();
    const maximumBudgetKobo = Math.round(Number(custom.maximumBudget || 0) * 100);
    if (!custom.name.trim() || maximumBudgetKobo <= 0) return;
    setCart((current) => [...current, { key: `custom-${Date.now()}`, custom: true, name: custom.name.trim(), description: custom.description.trim(), quantity: Math.max(1, Number(custom.quantity) || 1), preferredBrand: custom.brand.trim(), maximumBudgetKobo, image: custom.image.trim(), instructions: custom.instructions.trim() }]);
    setCustom({ name: "", description: "", quantity: "1", brand: "", maximumBudget: "", image: "", instructions: "" });
  };
  const removeItem = (item) => setCart((current) => current.filter((row) => (row.productId || row.key) !== (item.productId || item.key)));

  const createOrder = async () => {
    if (!addressId) { setError("Choose a saved delivery address before checkout."); return; }
    if (!cart.length) return;
    setBusy(true); setError("");
    try {
      const items = cart.map((item) => item.custom
        ? { itemName: item.name, description: item.description, quantity: item.quantity, preferredBrand: item.preferredBrand, maximumBudgetKobo: String(item.maximumBudgetKobo), image: item.image, instructions: item.instructions }
        : { productId: item.productId, quantity: item.quantity });
      const result = await goApi.createShopOrder({ items, addressId, instructions, idempotencyKey: crypto.randomUUID() });
      setReview({ order: result.order, totalKobo: result.totalKobo, quote: result.quote });
    } catch (err) { setError(err?.response?.data?.message || "We couldn’t create your shopping request."); }
    finally { setBusy(false); }
  };

  const payForOrder = async () => {
    if (!review?.order?.id) return;
    setBusy(true); setError("");
    try {
      const result = await goApi.initializeShopPayment(review.order.id);
      if (result.payment?.paid) { window.location.assign(`/go/orders/${review.order.id}`); return; }
      if (result.payment?.authorizationUrl) window.location.assign(result.payment.authorizationUrl);
      else throw new Error("Payment authorization was not returned.");
    } catch (err) { setError(err?.response?.data?.message || err.message || "Payment could not be started."); }
    finally { setBusy(false); }
  };

  return (
    <main className="min-h-screen bg-[#faf9f6] pb-28 text-[#20241f]">
      <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-8">
        <Link href="/go" className="inline-flex items-center gap-2 text-sm font-semibold text-[#68716a]"><ArrowLeft size={16} /> MelaChow Go</Link>
        <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#e66d11]">Go · Shop</p><h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">Everyday essentials, sorted.</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[#68716a]">Pick catalogue items and add anything else to the same request. Branch availability is confirmed when we start sourcing.</p></div>
          <Link href="/go/orders" className="text-sm font-semibold text-[#e66d11]">My Go orders <ArrowRight className="ml-1 inline" size={15} /></Link>
        </div>

        {error && <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

        <div className="mt-7 grid gap-7 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section>
            <label className="flex h-12 items-center gap-3 rounded-2xl border border-[#e8e7e0] bg-white px-4"><Search size={18} className="text-[#8a918a]" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search essentials" className="w-full bg-transparent text-sm outline-none" /></label>
            <div className="mt-4 flex gap-2 overflow-auto pb-1">
              <button onClick={() => setSelectedCategory("")} className={`whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold ${!selectedCategory ? "bg-[#18281f] text-white" : "bg-white text-[#59625b] ring-1 ring-[#e8e7e0]"}`}>All products</button>
              {categories.map((category) => <button key={category.id} onClick={() => setSelectedCategory(category.id)} className={`whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold ${selectedCategory === category.id ? "bg-[#18281f] text-white" : "bg-white text-[#59625b] ring-1 ring-[#e8e7e0]"}`}>{category.name}</button>)}
            </div>
            {loading ? <div className="mt-10 flex justify-center text-[#e66d11]"><LoaderCircle className="animate-spin" /></div> : visibleProducts.length ? <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {visibleProducts.map((product) => {
                const prices = (product.branchProducts || []).map((row) => Number(row.price || 0));
                const lowest = prices.length ? Math.min(...prices) : null;
                const limited = (product.branchProducts || []).some((row) => row.availabilityStatus === "limited");
                return <article key={product.id} className="overflow-hidden rounded-2xl border border-[#e9e8e2] bg-white">
                  {product.image ? <img src={product.image} alt={product.name} className="h-36 w-full object-cover" /> : <div className="grid h-36 place-items-center bg-[#f1f0eb] text-[#a0a59f]"><ShoppingBasket size={28} /></div>}
                  <div className="p-4"><p className="text-[11px] font-semibold text-[#858d86]">{product.category?.name || "Essentials"} · {product.unit}</p><h2 className="mt-1 font-bold">{product.name}</h2>{product.brand && <p className="mt-0.5 text-xs text-[#737b74]">{product.brand}</p>}
                    <div className="mt-3 flex items-center justify-between gap-2"><span className="text-sm font-extrabold">{lowest == null ? "Price confirmed by branch" : `From ${money(lowest)}`}</span><button onClick={() => addProduct(product)} className="grid h-9 w-9 place-items-center rounded-xl bg-[#f48525] text-white hover:bg-[#df7018]" aria-label={`Add ${product.name}`}><Plus size={18} /></button></div>
                    <p className="mt-2 text-[11px] leading-4 text-[#777f78]">{limited ? "Limited availability · confirmation required" : "Branch availability is confirmed after checkout"}</p>
                  </div>
                </article>;
              })}
            </div> : <div className="mt-5 rounded-2xl border border-dashed border-[#d8d9d2] bg-white p-10 text-center text-sm text-[#68716a]">No catalogue items match that search.</div>}

            <form onSubmit={addCustom} className="mt-8 rounded-[1.5rem] border border-[#e9e8e2] bg-white p-5 sm:p-6">
              <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-wider text-[#257644]">Request Anything</p><h2 className="mt-1 text-xl font-bold">Need something else?</h2><p className="mt-1 text-xs text-[#747c75]">Add a customer-authorised spending limit for each custom item.</p></div><div className="grid h-10 w-10 place-items-center rounded-xl bg-[#eaf5ee] text-[#257644]"><Plus size={20} /></div></div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <input required value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} placeholder="Item name" className="h-11 rounded-xl border border-[#e8e7e0] px-3 text-sm outline-none focus:border-[#e66d11]" />
                <input value={custom.brand} onChange={(e) => setCustom({ ...custom, brand: e.target.value })} placeholder="Preferred brand (optional)" className="h-11 rounded-xl border border-[#e8e7e0] px-3 text-sm outline-none focus:border-[#e66d11]" />
                <input value={custom.quantity} onChange={(e) => setCustom({ ...custom, quantity: e.target.value })} type="number" min="0.001" step="0.001" placeholder="Quantity" className="h-11 rounded-xl border border-[#e8e7e0] px-3 text-sm outline-none focus:border-[#e66d11]" />
                <input required value={custom.maximumBudget} onChange={(e) => setCustom({ ...custom, maximumBudget: e.target.value })} type="number" min="1" step="1" placeholder="Max item budget (₦)" className="h-11 rounded-xl border border-[#e8e7e0] px-3 text-sm outline-none focus:border-[#e66d11]" />
                <input value={custom.description} onChange={(e) => setCustom({ ...custom, description: e.target.value })} placeholder="Description or size" className="h-11 rounded-xl border border-[#e8e7e0] px-3 text-sm outline-none focus:border-[#e66d11]" />
                <input value={custom.image} onChange={(e) => setCustom({ ...custom, image: e.target.value })} placeholder="Image link (optional)" className="h-11 rounded-xl border border-[#e8e7e0] px-3 text-sm outline-none focus:border-[#e66d11]" />
                <input value={custom.instructions} onChange={(e) => setCustom({ ...custom, instructions: e.target.value })} placeholder="Instructions (optional)" className="h-11 rounded-xl border border-[#e8e7e0] px-3 text-sm outline-none focus:border-[#e66d11] sm:col-span-2" />
              </div>
              <button className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#eaf5ee] px-4 py-2.5 text-sm font-bold text-[#257644] hover:bg-[#dceee1]"><Plus size={16} /> Add to this order</button>
            </form>
          </section>

          <aside className="h-fit rounded-[1.5rem] border border-[#e9e8e2] bg-white p-5 shadow-[0_8px_30px_rgba(28,38,28,0.04)] lg:sticky lg:top-5">
            <div className="flex items-center justify-between"><h2 className="text-lg font-bold">Your request</h2><span className="rounded-full bg-[#f4f3ef] px-2.5 py-1 text-xs font-bold">{cart.length}</span></div>
            <div className="mt-4 max-h-[330px] space-y-3 overflow-auto">
              {!cart.length ? <p className="rounded-xl bg-[#f8f7f3] p-5 text-center text-sm text-[#747c75]">Your basket is ready for essentials.</p> : cart.map((item) => <div key={item.productId || item.key} className="flex items-start gap-3 border-b border-[#f0efea] pb-3">
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{item.name}</p><p className="mt-0.5 text-xs text-[#747c75]">{item.custom ? `Budget up to ${money(item.maximumBudgetKobo)}` : "Price confirmed by selected branch"}</p><div className="mt-2 flex items-center gap-2"><button onClick={() => updateQuantity(item.productId || item.key, item.quantity - 1)} className="grid h-7 w-7 place-items-center rounded-lg border border-[#e8e7e0]">−</button><span className="min-w-5 text-center text-xs font-bold">{item.quantity}</span><button onClick={() => updateQuantity(item.productId || item.key, item.quantity + 1)} className="grid h-7 w-7 place-items-center rounded-lg border border-[#e8e7e0]">+</button><button onClick={() => removeItem(item)} className="ml-auto text-[#9a6259]" aria-label="Remove item"><Trash2 size={15} /></button></div></div>
              </div>)}
            </div>
            <div className="mt-4"><label className="text-xs font-semibold text-[#606960]">Delivery address</label>{addresses.length ? <div className="relative mt-1.5"><select value={addressId} onChange={(e) => setAddressId(e.target.value)} className="h-11 w-full appearance-none rounded-xl border border-[#e8e7e0] bg-white px-3 pr-9 text-xs outline-none"><option value="">Choose an address</option>{addresses.map((address) => { const id = address._id || address.id; return <option key={id} value={id}>{address.label || "Address"} · {address.addressLine || address.formattedAddress}</option>; })}</select><ChevronDown className="pointer-events-none absolute right-3 top-3.5 text-[#737b74]" size={15} /></div> : <Link href="/profile/address" className="mt-2 block rounded-xl bg-[#fff3e8] p-3 text-xs font-semibold text-[#ba5a11]">Add a saved address to continue →</Link>}</div>
            <textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} rows={2} placeholder="Shopping instructions (optional)" className="mt-3 w-full resize-none rounded-xl border border-[#e8e7e0] px-3 py-2.5 text-xs outline-none focus:border-[#e66d11]" />
            <div className="mt-4 space-y-2 border-t border-[#efeee9] pt-4 text-xs"><div className="flex justify-between text-[#68716a]"><span>Estimated item budget</span><span className="font-semibold">{money(subtotalEstimate)}</span></div><p className="leading-5 text-[#7a827b]">Delivery and service fees are calculated for the selected branch and shown before payment.</p></div>
            <button disabled={!cart.length || busy || !addresses.length} onClick={createOrder} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#f48525] text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? <LoaderCircle className="animate-spin" size={17} /> : <>Review and checkout <ArrowRight size={16} /></>}</button>
          </aside>
        </div>
      </div>

      {review && <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4" role="dialog" aria-modal="true"><section className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"><div className="grid h-12 w-12 place-items-center rounded-2xl bg-[#eaf5ee] text-[#257644]"><Check size={23} /></div><h2 className="mt-4 text-xl font-extrabold">Review your request</h2><p className="mt-1 text-sm text-[#68716a]">Order {review.order.orderReference}. Your shopping spend is capped at the authorised amount.</p><div className="mt-5 space-y-3 rounded-2xl bg-[#f8f7f3] p-4 text-sm"><div className="flex justify-between"><span>Authorised shopping budget</span><b>{money(review.order.authorisedShoppingBudget)}</b></div><div className="flex justify-between"><span>Shopping service fee</span><b>{money(review.order.serviceFee)}</b></div><div className="flex justify-between"><span>Delivery fee</span><b>{money(review.order.deliveryFee)}</b></div><div className="flex justify-between border-t border-[#e5e4de] pt-3 text-base font-extrabold"><span>Total payable</span><span>{money(review.totalKobo)}</span></div>{review.quote?.distanceMeters && <p className="text-[11px] text-[#778078]">Geographic distance estimate: {(review.quote.breakdown.distanceMeters / 1000).toFixed(1)} km</p>}</div><p className="mt-3 text-xs leading-5 text-[#778078]">Branch prices and availability can change during sourcing. We’ll ask you to approve any proposed changes before the Agent proceeds.</p><div className="mt-5 flex gap-3"><button onClick={() => setReview(null)} className="h-11 flex-1 rounded-xl border border-[#e4e3dd] text-sm font-semibold">Back</button><button onClick={payForOrder} disabled={busy} className="h-11 flex-1 rounded-xl bg-[#f48525] text-sm font-bold text-white">{busy ? "Opening payment…" : "Pay securely"}</button></div></section></div>}
    </main>
  );
}
