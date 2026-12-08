"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Package, ShoppingCart } from "lucide-react";
import { goApi } from "@/lib/api/go";

const naira = (kobo) => `₦${Math.round(Number(kobo || 0) / 100).toLocaleString()}`;
const formatStatus = (status = "") => String(status).replaceAll("_", " ");
const statusTone = (status = "") => {
  if (status === "delivered") return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900";
  if (status === "awaiting_customer_approval") return "bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900";
  if (["cancelled", "failed", "failed_pickup", "failed_delivery", "refund_pending", "return_pending"].includes(status)) return "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900";
  return "bg-[#FFF3E8] text-[#FF6B00] border-[#FFD6B5] dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-900";
};

export default function GoOrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.allSettled([goApi.shopOrders(), goApi.sendOrders()])
      .then(([shopRes, sendRes]) => {
        if (!active) return;
        const shopOrders = shopRes.status === "fulfilled" ? (shopRes.value?.orders || []) : [];
        const sendOrders = sendRes.status === "fulfilled" ? (sendRes.value?.orders || []) : [];
        if (shopRes.status === "rejected" && sendRes.status === "rejected") {
          setError(
            shopRes.reason?.response?.data?.message ||
            sendRes.reason?.response?.data?.message ||
            "Sign in to view your MelaChow Go orders."
          );
          return;
        }
        const rows = [
          ...shopOrders.map((o) => ({ ...o, service: "shop" })),
          ...sendOrders.map((o) => ({ ...o, service: "send" })),
        ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        setOrders(rows);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const filtered = useMemo(() => {
    if (filter === "all") return orders;
    return orders.filter((o) => o.service === filter);
  }, [orders, filter]);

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
                  router.push("/home");
                }
              }}
              aria-label="Go back"
              className="grid h-8 w-8 place-items-center rounded-full bg-[#FFF3E8] text-[#4A1E0A] dark:bg-zinc-800 dark:text-zinc-100"
            >
              <ArrowLeft size={16} />
            </button>
            <div>
              <p className="text-[10px] font-bold text-[#FF6B00]">MelaChow Go</p>
              <h1 className="text-base font-extrabold leading-tight">My Go Orders</h1>
            </div>
          </div>
          <div className="flex gap-1.5">
            <Link href="/go/shop" className="rounded-full bg-[#FF6B00] px-3 py-1 text-[11px] font-extrabold text-white">Shop</Link>
            <Link href="/go/send" className="rounded-full bg-[#4A1E0A] px-3 py-1 text-[11px] font-extrabold text-white dark:bg-zinc-800">Send</Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-xl px-3 pt-3">
        <div className="flex gap-2">
          {[
            { id: "all", label: "All", count: orders.length },
            { id: "shop", label: "Shop", count: orders.filter((o) => o.service === "shop").length },
            { id: "send", label: "Send", count: orders.filter((o) => o.service === "send").length },
          ].map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                disabled={loading}
                onClick={() => setFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold transition ${
                  active ? "bg-[#FF6B00] text-white shadow-sm" : "border border-[#FFE3CC] bg-white dark:border-zinc-800 dark:bg-zinc-900"
                }`}
              >
                <span>{tab.label}</span>
                {loading ? (
                  <span
                    className={`inline-block h-3 w-4 animate-pulse rounded-full ${
                      active ? "bg-white/35" : "bg-zinc-200 dark:bg-zinc-700"
                    }`}
                  />
                ) : (
                  <span className={`tabular-nums ${active ? "text-white/90" : "text-zinc-500 dark:text-zinc-400"}`}>
                    ({tab.count})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-semibold text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
            {error}
          </div>
        )}

        {loading ? (
          <div className="mt-4 space-y-3">
            {[1, 2, 3].map((n) => <div key={n} className="h-24 animate-pulse rounded-2xl border border-[#FFE5D0] bg-white dark:border-zinc-800 dark:bg-zinc-900" />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-6 rounded-3xl border border-[#FFE5D0] bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-sm font-extrabold">No MelaChow Go orders yet</p>
            <p className="mt-1 text-xs text-[#6B4423]/75 dark:text-zinc-400">Order everyday essentials or send a parcel across town.</p>
            <div className="mt-4 flex justify-center gap-3">
              <Link href="/go/shop" className="rounded-full bg-[#FF6B00] px-5 py-2.5 text-xs font-extrabold text-white">Explore Shop</Link>
              <Link href="/go/send" className="rounded-full bg-[#4A1E0A] px-5 py-2.5 text-xs font-extrabold text-white dark:bg-zinc-800">Send a Parcel</Link>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {filtered.map((order) => {
              const total = order.service === "shop"
                ? Number(order.totalPaid || 0) || (Number(order.authorisedShoppingBudget || 0) + Number(order.serviceFee || 0) + Number(order.deliveryFee || 0))
                : Number(order.quotedTotal || 0);
              const pendingApprovals = (order.approvals || []).filter((a) => a.customerDecision === "pending").length;
              return (
                <Link
                  key={`${order.service}-${order.id}`}
                  href={`/go/orders/${order.id}?type=${order.service}`}
                  className="block rounded-2xl border border-[#FFE5D0] bg-white p-4 shadow-sm transition hover:border-[#FF6B00] dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className={`grid h-10 w-10 place-items-center rounded-xl text-white ${order.service === "shop" ? "bg-[#FF6B00]" : "bg-[#4A1E0A]"}`}>
                        {order.service === "shop" ? <ShoppingCart size={18} /> : <Package size={18} />}
                      </span>
                      <div>
                        <p className="text-[11px] font-bold uppercase text-[#6B4423] dark:text-zinc-400">Go · {order.service}</p>
                        <h2 className="text-sm font-extrabold">{order.orderReference}</h2>
                      </div>
                    </div>
                    <span className={`rounded-full border px-2.5 py-1 text-[10px] font-extrabold capitalize ${statusTone(order.status)}`}>
                      {formatStatus(order.status)}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-[#FFF3E8] pt-2.5 text-xs dark:border-zinc-800">
                    <span className="text-[#6B4423]/80 dark:text-zinc-400">
                      {order.service === "shop" ? `${order.items?.length || 0} item(s)` : order.parcelDescription?.slice(0, 40)}
                      {" · "}
                      {new Date(order.createdAt).toLocaleDateString()}
                    </span>
                    <span className="inline-flex items-center gap-1 font-extrabold">
                      {naira(total)} <ArrowRight size={14} className="text-[#FF6B00]" />
                    </span>
                  </div>
                  {pendingApprovals > 0 && (
                    <p className="mt-2 rounded-xl bg-amber-50 px-3 py-1.5 text-[11px] font-extrabold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                      Action needed: {pendingApprovals} item approval(s) awaiting your response
                    </p>
                  )}
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
