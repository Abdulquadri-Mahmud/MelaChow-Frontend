"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Package, ShoppingCart } from "lucide-react";
import { goApi } from "@/lib/api/go";

const naira = (kobo) => `₦${Math.round(Number(kobo || 0) / 100).toLocaleString()}`;
const formatStatus = (status = "") => String(status).replaceAll("_", " ");
const statusTone = (status = "") => {
  if (status === "delivered") {
    return "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900";
  }
  if (status === "awaiting_customer_approval") {
    return "bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900";
  }
  if (["cancelled", "failed", "failed_pickup", "failed_delivery", "refund_pending", "return_pending"].includes(status)) {
    return "bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900";
  }
  return "bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-200 dark:border-zinc-700";
};

function GoOrderCardSkeleton() {
  return (
    <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-10 w-10 shrink-0 animate-pulse rounded-xl bg-zinc-200/80 dark:bg-zinc-800" />
          <div className="space-y-1.5">
            <div className="h-2.5 w-16 animate-pulse rounded bg-zinc-200/80 dark:bg-zinc-800" />
            <div className="h-3.5 w-36 animate-pulse rounded bg-zinc-200 dark:bg-zinc-700" />
          </div>
        </div>
        <div className="h-6 w-20 animate-pulse rounded-full bg-zinc-200/80 dark:bg-zinc-800" />
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
        <div className="h-3 w-32 animate-pulse rounded bg-zinc-200/80 dark:bg-zinc-800" />
        <div className="h-3.5 w-16 animate-pulse rounded bg-zinc-200 dark:bg-zinc-700" />
      </div>
    </div>
  );
}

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
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    if (filter === "all") return orders;
    return orders.filter((o) => o.service === filter);
  }, [orders, filter]);

  return (
    <main className="min-h-screen bg-zinc-50 pb-28 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      {/* Static Header */}
      <header className="sticky top-0 z-20 border-b border-zinc-200/80 bg-white/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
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
              className="grid h-8 w-8 place-items-center rounded-full border border-zinc-200 bg-zinc-100 text-zinc-900 transition hover:bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            >
              <ArrowLeft size={16} />
            </button>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">MelaChow Go</p>
              <h1 className="text-base font-bold leading-tight text-zinc-900 dark:text-white">My Go Orders</h1>
            </div>
          </div>
          <div className="flex gap-1.5">
            <Link
              href="/go/shop"
              className="rounded-full border border-zinc-200 bg-white px-3 py-1 text-[11px] font-semibold text-zinc-800 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            >
              Shop
            </Link>
            <Link
              href="/go/send"
              className="rounded-full bg-zinc-900 px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-900"
            >
              Send
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-xl px-3 pt-3">
        {/* Static Filter Tabs with Skeleton Count Pills while Loading */}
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
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                    : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                }`}
              >
                <span>{tab.label}</span>
                {loading ? (
                  <span
                    className={`inline-block h-3 w-4 animate-pulse rounded-full ${
                      active ? "bg-white/30 dark:bg-zinc-900/25" : "bg-zinc-200 dark:bg-zinc-700"
                    }`}
                  />
                ) : (
                  <span className={`tabular-nums text-[11px] ${active ? "opacity-80" : "text-zinc-400"}`}>
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-medium text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
            {error}
          </div>
        )}

        {loading ? (
          <div className="mt-3.5 space-y-2.5">
            {Array.from({ length: 4 }).map((_, idx) => (
              <GoOrderCardSkeleton key={idx} />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-zinc-200/80 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
              <Package size={20} />
            </div>
            <p className="text-sm font-bold text-zinc-900 dark:text-white">No MelaChow Go orders yet</p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Order everyday essentials or send a parcel across town.
            </p>
            <div className="mt-4 flex justify-center gap-2.5">
              <Link
                href="/go/shop"
                className="rounded-full bg-zinc-900 px-5 py-2.5 text-xs font-semibold text-white dark:bg-white dark:text-zinc-900"
              >
                Explore Shop
              </Link>
              <Link
                href="/go/send"
                className="rounded-full border border-zinc-200 bg-white px-5 py-2.5 text-xs font-semibold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              >
                Send a Parcel
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-3.5 space-y-2.5">
            {filtered.map((order) => {
              const total =
                order.service === "shop"
                  ? Number(order.totalPaid || 0) ||
                    Number(order.authorisedShoppingBudget || 0) +
                      Number(order.serviceFee || 0) +
                      Number(order.deliveryFee || 0)
                  : Number(order.quotedTotal || 0);
              const pendingApprovals = (order.approvals || []).filter(
                (a) => a.customerDecision === "pending"
              ).length;
              return (
                <Link
                  key={`${order.service}-${order.id}`}
                  href={`/go/orders/${order.id}?type=${order.service}`}
                  className="block rounded-2xl border border-zinc-200/80 bg-white p-4 transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border ${
                          order.service === "shop"
                            ? "border-zinc-200 bg-zinc-100 text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                            : "border-zinc-800 bg-zinc-900 text-white dark:border-zinc-700 dark:bg-zinc-800"
                        }`}
                      >
                        {order.service === "shop" ? <ShoppingCart size={17} /> : <Package size={17} />}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[10.5px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                          Go · {order.service}
                        </p>
                        <h2 className="truncate text-sm font-bold text-zinc-900 dark:text-white">
                          {order.orderReference}
                        </h2>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-semibold capitalize ${statusTone(
                        order.status
                      )}`}
                    >
                      {formatStatus(order.status)}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-2.5 text-xs dark:border-zinc-800">
                    <span className="truncate text-zinc-500 dark:text-zinc-400">
                      {order.service === "shop"
                        ? `${order.items?.length || 0} item(s)`
                        : order.parcelDescription?.slice(0, 40)}
                      {" · "}
                      {new Date(order.createdAt).toLocaleDateString()}
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 font-bold text-zinc-900 dark:text-white">
                      {naira(total)} <ArrowRight size={14} className="text-zinc-400" />
                    </span>
                  </div>
                  {pendingApprovals > 0 && (
                    <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200">
                      Action needed: {pendingApprovals} shopper update awaiting your approval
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
