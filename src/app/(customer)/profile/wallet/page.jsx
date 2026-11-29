"use client";

import React, { useState, useEffect, useMemo, useCallback, Suspense } from "react";
import { useProfile } from "@/app/context/ProfileContext";
import { getWallet, fundWallet, verifyWalletTransaction } from "@/app/lib/api";
import {
  Wallet,
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  CreditCard,
  Loader2,
  Eye,
  EyeOff,
  Search,
  Filter,
  ChevronRight,
  X,
  RefreshCw,
  Copy,
  Check,
  CheckCircle2,
  Clock,
  XCircle,
  AlertTriangle,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  ExternalLink,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import toast from "react-hot-toast";
import Header2 from "@/app/components/App_Header/Header2";

const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: Number(amount || 0) % 1 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));

const formatChannel = (tx) => {
  const raw = String(tx?.channel || "").toLowerCase();
  if (raw === "card") {
    const brand = tx.cardBrand ? String(tx.cardBrand).trim() : "Card";
    return tx.cardLast4 ? `${brand} •••• ${tx.cardLast4}` : brand;
  }
  if (raw === "bank_transfer" || raw === "dedicated_nuban") return "Bank Transfer";
  if (raw === "ussd") return "USSD";
  if (raw === "bank") return tx.bank || "Bank";
  if (raw === "mobile_money") return "Mobile Money";
  if (raw) return raw.replace(/_/g, " ");
  return tx?.source === "paystack" ? "Paystack Checkout" : "MelaChow Wallet";
};

const formatDateGroupKey = (rawDate) => {
  const date = new Date(rawDate);
  if (Number.isNaN(date.getTime())) return "Earlier";
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString("en-NG", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

const groupTransactionsByDate = (transactions) => {
  const groups = {};
  for (const tx of transactions) {
    const key = formatDateGroupKey(tx.date || tx.createdAt);
    if (!groups[key]) groups[key] = [];
    groups[key].push(tx);
  }
  return groups;
};

const getStatusStyle = (status) => {
  switch (String(status || "success").toLowerCase()) {
    case "success":
      return {
        label: "Successful",
        pill: "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
        Icon: CheckCircle2,
      };
    case "pending":
      return {
        label: "Pending",
        pill: "bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
        Icon: Clock,
      };
    case "abandoned":
      return {
        label: "Unfinished",
        pill: "bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700",
        Icon: AlertTriangle,
      };
    case "failed":
    default:
      return {
        label: "Failed",
        pill: "bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
        Icon: XCircle,
      };
  }
};

function WalletPageContent() {
  const { userProfile, isLoading: isProfileLoading } = useProfile();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [walletData, setWalletData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isFunding, setIsFunding] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [amount, setAmount] = useState("");
  const [showFundModal, setShowFundModal] = useState(false);
  const [showBalance, setShowBalance] = useState(true);

  const [activeTab, setActiveTab] = useState("ALL"); // ALL | PAYSTACK | WALLET
  const [filterType, setFilterType] = useState("ALL"); // ALL | CREDIT | DEBIT | SUCCESS | FAILED
  const [searchQuery, setSearchQuery] = useState("");
  const [showDateFilters, setShowDateFilters] = useState(false);
  const [dateFilterMode, setDateFilterMode] = useState("ALL"); // ALL | DATE | MONTH | YEAR
  const [dateFilterValue, setDateFilterValue] = useState("");

  const [selectedTransaction, setSelectedTransaction] = useState(null);
  const [copiedRef, setCopiedRef] = useState(false);

  const PRESET_AMOUNTS = [1000, 2000, 5000, 10000, 20000];

  const fetchWalletData = useCallback(async ({ silent = false } = {}) => {
    try {
      if (silent) setIsRefreshing(true);
      else setIsLoading(true);
      const data = await getWallet();
      setWalletData({
        ...(data?.wallet || {}),
        paystackTransactions:
          data?.wallet?.paystackTransactions || data?.paystackTransactions || [],
      });
    } catch {
      toast.error("Could not load your wallet right now.");
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchWalletData();
  }, [fetchWalletData]);

  useEffect(() => {
    const reference = searchParams?.get("reference") || searchParams?.get("trxref");
    if (!reference) return;
    let active = true;
    const verify = async () => {
      setIsVerifying(true);
      try {
        window.history.replaceState({}, document.title, window.location.pathname);
        await verifyWalletTransaction(reference);
        if (active) {
          toast.success("Wallet funded successfully!");
          fetchWalletData({ silent: true });
        }
      } catch {
        if (active) toast.error("Failed to verify transaction.");
      } finally {
        if (active) setIsVerifying(false);
      }
    };
    verify();
    return () => {
      active = false;
    };
  }, [searchParams, fetchWalletData]);

  const handleFundWallet = async (e) => {
    if (e) e.preventDefault();
    const numericAmount = Number(amount);
    if (!numericAmount || Number.isNaN(numericAmount) || numericAmount < 100) {
      toast.error("Please enter an amount of at least ₦100.");
      return;
    }

    const email = userProfile?.user?.email || userProfile?.email;
    if (!email) {
      toast.error("User email not found. Please update your profile.");
      return;
    }

    try {
      setIsFunding(true);
      const res = await fundWallet({ amount: numericAmount, email });
      if (res.success && res.authorization_url) {
        window.location.href = res.authorization_url;
      } else {
        toast.error("Failed to initialize Paystack payment.");
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || "Payment initialization failed.");
    } finally {
      setIsFunding(false);
    }
  };

  const handleCopyReference = async (ref) => {
    if (!ref) return;
    try {
      await navigator.clipboard.writeText(String(ref));
      setCopiedRef(true);
      toast.success("Reference copied");
      window.setTimeout(() => setCopiedRef(false), 1800);
    } catch {
      toast.error("Could not copy reference");
    }
  };

  const walletTransactions = useMemo(
    () =>
      (walletData?.transactions || []).map((tx) => ({
        ...tx,
        source: tx.source || "wallet",
        status: tx.status || "success",
      })),
    [walletData]
  );

  const paystackTransactions = useMemo(
    () =>
      (walletData?.paystackTransactions || []).map((tx) => ({
        ...tx,
        source: "paystack",
      })),
    [walletData]
  );

  // Unified timeline deduplicates Paystack wallet top-ups that also created a WalletTransaction row
  const allTransactions = useMemo(() => {
    const paystackRefs = new Set(
      paystackTransactions.map((tx) => String(tx.reference || "")).filter(Boolean)
    );
    const nonDuplicateWalletTxs = walletTransactions.filter((tx) => {
      const ref = String(tx.reference || "").trim();
      if (ref && paystackRefs.has(ref)) return false;
      const descMatch = String(tx.description || "").match(/(W_FUND_[A-Za-z0-9_-]+)/);
      if (descMatch && paystackRefs.has(descMatch[1])) return false;
      return true;
    });
    return [...paystackTransactions, ...nonDuplicateWalletTxs].sort(
      (a, b) => new Date(b.date || b.createdAt).getTime() - new Date(a.date || a.createdAt).getTime()
    );
  }, [walletTransactions, paystackTransactions]);

  const activeSourceList = useMemo(() => {
    if (activeTab === "PAYSTACK") return paystackTransactions;
    if (activeTab === "WALLET") return walletTransactions;
    return allTransactions;
  }, [activeTab, paystackTransactions, walletTransactions, allTransactions]);

  const filteredTransactions = useMemo(() => {
    return activeSourceList
      .filter((tx) => {
        const isCredit = tx.type === "credit" || tx.type === "deposit";
        if (filterType === "CREDIT" && !isCredit) return false;
        if (filterType === "DEBIT" && isCredit) return false;
        if (filterType === "SUCCESS" && tx.status !== "success") return false;
        if (filterType === "FAILED" && tx.status === "success") return false;

        if (searchQuery.trim()) {
          const needle = searchQuery.trim().toLowerCase();
          const hay = [
            tx.description,
            tx.reference,
            tx.orderCode,
            tx.channel,
            tx.bank,
            tx.cardLast4,
            tx.amount?.toString(),
            tx.status,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          if (!hay.includes(needle)) return false;
        }

        if (dateFilterMode !== "ALL" && dateFilterValue) {
          const txDate = new Date(tx.date || tx.createdAt);
          if (Number.isNaN(txDate.getTime())) return false;
          const txYear = String(txDate.getFullYear());
          const txMonth = `${txYear}-${String(txDate.getMonth() + 1).padStart(2, "0")}`;
          const txDay = txDate.toISOString().slice(0, 10);
          if (dateFilterMode === "DATE" && dateFilterValue !== txDay) return false;
          if (dateFilterMode === "MONTH" && dateFilterValue !== txMonth) return false;
          if (dateFilterMode === "YEAR" && dateFilterValue !== txYear) return false;
        }

        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.date || b.createdAt).getTime() - new Date(a.date || a.createdAt).getTime()
      );
  }, [activeSourceList, filterType, searchQuery, dateFilterMode, dateFilterValue]);

  const groupedTransactions = useMemo(
    () => groupTransactionsByDate(filteredTransactions),
    [filteredTransactions]
  );

  const summary = useMemo(() => {
    if (walletData?.summary) return walletData.summary;
    const totalWalletCredits = walletTransactions
      .filter((tx) => tx.type === "credit" || tx.type === "deposit")
      .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
    const totalWalletDebits = walletTransactions
      .filter((tx) => tx.type !== "credit" && tx.type !== "deposit")
      .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
    const successfulPaystack = paystackTransactions.filter((tx) => tx.status === "success");
    const totalPaystackSpent = successfulPaystack
      .filter((tx) => tx.purpose !== "wallet_funding")
      .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
    return {
      balance: Number(walletData?.balance || 0),
      totalWalletCredits,
      totalWalletDebits,
      totalPaystackSpent,
      totalPaystackTransactions: paystackTransactions.length,
      successfulPaystackCount: successfulPaystack.length,
    };
  }, [walletData, walletTransactions, paystackTransactions]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || filterType !== "ALL" || (dateFilterMode !== "ALL" && dateFilterValue)
  );

  if (isProfileLoading || isLoading) {
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 transition-colors">
        <Header2 />
        <div className="mx-auto max-w-3xl space-y-5 px-4 py-6">
          <div className="h-48 animate-pulse rounded-3xl bg-zinc-200/80 dark:bg-zinc-900" />
          <div className="grid grid-cols-3 gap-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-2xl bg-zinc-200/70 dark:bg-zinc-900" />
            ))}
          </div>
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-18 animate-pulse rounded-2xl bg-zinc-200/60 dark:bg-zinc-900" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 pb-24 font-sans transition-colors duration-300 dark:bg-zinc-950">
      <Header2 />

      <div className="mx-auto max-w-3xl space-y-5 px-3.5 py-4 sm:px-6 sm:py-6">
        {isVerifying && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs font-semibold text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300"
          >
            <Loader2 size={16} className="animate-spin shrink-0" />
            <span>Verifying your Paystack transaction...</span>
          </motion.div>
        )}

        {/* HERO WALLET BALANCE CARD */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-2xl bg-zinc-950 text-white shadow-lg shadow-orange-500/10 border-t-2 border-t-orange-500 ring-1 ring-orange-500/20 dark:shadow-black/40"
        >
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute -right-16 -top-20 h-52 w-52 rounded-full bg-orange-500/25 blur-3xl" />
            <div className="absolute -bottom-20 -left-12 h-40 w-40 rounded-full bg-amber-500/15 blur-3xl" />
            <div
              className="absolute inset-0 opacity-[0.05]"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 1px 1px, #ffffff 1px, transparent 0)",
                backgroundSize: "16px 16px",
              }}
            />
          </div>

          <div className="relative z-10 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-white/90 backdrop-blur-md">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                  MelaChow Wallet
                </span>
                <button
                  type="button"
                  onClick={() => setShowBalance((prev) => !prev)}
                  aria-label={showBalance ? "Hide balance" : "Show balance"}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-white/75 transition hover:bg-white/20 hover:text-white"
                >
                  {showBalance ? <Eye size={14} /> : <EyeOff size={14} />}
                </button>
              </div>

              <button
                type="button"
                onClick={() => fetchWalletData({ silent: true })}
                disabled={isRefreshing}
                aria-label="Refresh wallet"
                className="inline-flex h-7 items-center gap-1.5 rounded-full border border-white/10 bg-white/10 px-2.5 text-[11px] font-semibold text-white/85 transition hover:bg-white/20 disabled:opacity-60"
              >
                <RefreshCw size={12} className={isRefreshing ? "animate-spin" : ""} />
                <span>Sync</span>
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-400">
                  Available Balance
                </p>
                <div className="mt-0.5 flex items-baseline gap-1">
                  {showBalance ? (
                    <h1 className="text-3xl font-black tracking-tight tabular-nums text-white sm:text-4xl">
                      <span className="mr-0.5 text-xl font-bold text-orange-400 sm:text-2xl">
                        ₦
                      </span>
                      {Number(walletData?.balance || 0).toLocaleString("en-NG", {
                        minimumFractionDigits: Number(walletData?.balance || 0) % 1 ? 2 : 0,
                        maximumFractionDigits: 2,
                      })}
                    </h1>
                  ) : (
                    <h1 className="text-3xl font-black tracking-[0.22em] text-white/90">
                      ••••••
                    </h1>
                  )}
                </div>
                <p className="mt-1 flex items-center gap-1.5 text-[11px] text-zinc-400">
                  <ShieldCheck size={12} className="text-emerald-400" />
                  Instant checkout &amp; refund protection
                </p>
              </div>

              <div className="flex items-center gap-2">
                {/* Fund Wallet CTA temporarily disabled
                <button
                  type="button"
                  onClick={() => setShowFundModal(true)}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-orange-600/30 transition hover:from-orange-400 hover:to-orange-600 active:scale-[0.98]"
                >
                  <Plus size={15} strokeWidth={2.75} />
                  <span>Fund Wallet</span>
                </button>
                */}

                <Link
                  href="/orders"
                  className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-orange-400/35 bg-orange-500/20 px-3.5 py-1.5 text-xs font-bold text-orange-100 backdrop-blur-md transition hover:bg-orange-500 hover:text-white hover:border-orange-400 active:scale-[0.98]"
                >
                  <ShoppingBag size={13} />
                  <span>My Orders</span>
                </Link>
              </div>
            </div>
          </div>
        </motion.section>

        {/* QUICK SUMMARY METRICS */}
        <section className="grid grid-cols-3 gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => {
              setActiveTab("PAYSTACK");
              setFilterType("ALL");
            }}
            className={`rounded-2xl border p-3.5 text-left transition ${
              activeTab === "PAYSTACK"
                ? "border-sky-400/80 bg-sky-50/70 ring-1 ring-sky-400/40 dark:border-sky-500/50 dark:bg-sky-500/10"
                : "border-zinc-200/80 bg-white hover:border-sky-300 dark:border-zinc-800 dark:bg-zinc-900"
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400">
                <CreditCard size={14} />
              </span>
              <span className="rounded-full bg-sky-100/80 px-2 py-0.5 text-[10px] font-bold tabular-nums text-sky-700 dark:bg-sky-500/20 dark:text-sky-300">
                {summary.totalPaystackTransactions}
              </span>
            </div>
            <p className="mt-2.5 text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Paystack Paid
            </p>
            <p className="mt-0.5 truncate text-sm font-black tabular-nums text-zinc-900 dark:text-white sm:text-base">
              {showBalance ? formatCurrency(summary.totalPaystackSpent) : "••••"}
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("WALLET");
              setFilterType("CREDIT");
            }}
            className="rounded-2xl border border-zinc-200/80 bg-white p-3.5 text-left transition hover:border-emerald-300 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
              <ArrowDownLeft size={15} />
            </span>
            <p className="mt-2.5 text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Wallet In
            </p>
            <p className="mt-0.5 truncate text-sm font-black tabular-nums text-emerald-600 dark:text-emerald-400 sm:text-base">
              {showBalance ? formatCurrency(summary.totalWalletCredits) : "••••"}
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("WALLET");
              setFilterType("DEBIT");
            }}
            className="rounded-2xl border border-zinc-200/80 bg-white p-3.5 text-left transition hover:border-orange-300 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400">
              <ArrowUpRight size={15} />
            </span>
            <p className="mt-2.5 text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Wallet Out
            </p>
            <p className="mt-0.5 truncate text-sm font-black tabular-nums text-zinc-900 dark:text-white sm:text-base">
              {showBalance ? formatCurrency(summary.totalWalletDebits) : "••••"}
            </p>
          </button>
        </section>

        {/* TRANSACTIONS PANEL */}
        <section className="space-y-4">
          {/* Source Tabs: All Activity | Paystack | Wallet */}
          <div className="rounded-2xl border border-orange-100/90 bg-white p-3 shadow-sm shadow-orange-500/5 dark:border-zinc-800 dark:bg-zinc-900 sm:p-4">
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-950">
              {[
                { id: "ALL", label: "All Activity", count: allTransactions.length },
                { id: "PAYSTACK", label: "Paystack", count: paystackTransactions.length },
                { id: "WALLET", label: "Wallet", count: walletTransactions.length },
              ].map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      setFilterType("ALL");
                    }}
                    className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-bold transition ${
                      active
                        ? "bg-orange-600 text-white shadow-sm"
                        : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
                    }`}
                  >
                    <span className="truncate">{tab.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                        active
                          ? "bg-white/20 text-white"
                          : "bg-zinc-200/80 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Search + Sub-filters */}
            <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <Search
                  size={15}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400"
                />
                <input
                  type="text"
                  placeholder="Search reference, order #, or amount..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 pl-10 pr-9 text-xs font-medium text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-orange-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-white dark:focus:bg-zinc-900"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowDateFilters((open) => !open)}
                className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition ${
                  showDateFilters || (dateFilterMode !== "ALL" && dateFilterValue)
                    ? "border-orange-300 bg-orange-50 text-orange-700 dark:border-orange-500/40 dark:bg-orange-500/15 dark:text-orange-300"
                    : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
                }`}
              >
                <Filter size={13} />
                <span>Date</span>
              </button>
            </div>

            {/* Secondary Chips */}
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {(activeTab === "PAYSTACK"
                ? [
                    { id: "ALL", label: "All Paystack" },
                    { id: "SUCCESS", label: "Successful" },
                    { id: "FAILED", label: "Pending / Failed" },
                    { id: "DEBIT", label: "Orders" },
                    { id: "CREDIT", label: "Wallet Top-ups" },
                  ]
                : [
                    { id: "ALL", label: "All" },
                    { id: "CREDIT", label: "Money In" },
                    { id: "DEBIT", label: "Money Out" },
                  ]
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setFilterType(chip.id)}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                    filterType === chip.id
                      ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950"
                      : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300"
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {/* Collapsible Date Filter */}
            <AnimatePresence>
              {showDateFilters && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                    {["ALL", "DATE", "MONTH", "YEAR"].map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setDateFilterMode(mode);
                          if (mode === "ALL") setDateFilterValue("");
                        }}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                          dateFilterMode === mode
                            ? "bg-orange-600 text-white"
                            : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                        }`}
                      >
                        {mode === "ALL" ? "Any time" : mode.charAt(0) + mode.slice(1).toLowerCase()}
                      </button>
                    ))}
                    {dateFilterMode === "DATE" && (
                      <input
                        type="date"
                        value={dateFilterValue}
                        onChange={(e) => setDateFilterValue(e.target.value)}
                        className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs text-zinc-900 outline-none focus:border-orange-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
                      />
                    )}
                    {dateFilterMode === "MONTH" && (
                      <input
                        type="month"
                        value={dateFilterValue}
                        onChange={(e) => setDateFilterValue(e.target.value)}
                        className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs text-zinc-900 outline-none focus:border-orange-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
                      />
                    )}
                    {dateFilterMode === "YEAR" && (
                      <input
                        type="number"
                        min="2020"
                        max="2100"
                        placeholder="YYYY"
                        value={dateFilterValue}
                        onChange={(e) => setDateFilterValue(e.target.value)}
                        className="w-24 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs text-zinc-900 outline-none focus:border-orange-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
                      />
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* TRANSACTION LIST */}
          {Object.keys(groupedTransactions).length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-zinc-200 bg-white px-6 py-16 text-center dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-orange-500 dark:bg-orange-500/10">
                <Receipt size={26} />
              </div>
              <h3 className="mt-4 text-base font-bold text-zinc-900 dark:text-white">
                {activeTab === "PAYSTACK"
                  ? "No Paystack transactions yet"
                  : activeTab === "WALLET"
                    ? "No wallet transactions yet"
                    : "No matching transactions"}
              </h3>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                {hasActiveFilters
                  ? "Try clearing your search or date filter to see more transactions."
                  : "All your Paystack order checkouts, wallet top-ups, and refunds will appear here automatically."}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setFilterType("ALL");
                    setDateFilterMode("ALL");
                    setDateFilterValue("");
                  }}
                  className="mt-4 rounded-xl bg-orange-600 px-4 py-2 text-xs font-bold text-white hover:bg-orange-700"
                >
                  Clear Filters
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {Object.entries(groupedTransactions).map(([dateLabel, txs]) => (
                <div key={dateLabel} className="space-y-2">
                  <div className="flex items-center gap-3 px-1">
                    <h4 className="text-[11px] font-bold uppercase tracking-widest text-zinc-400 dark:text-zinc-500">
                      {dateLabel}
                    </h4>
                    <div className="h-px flex-1 bg-zinc-200/70 dark:bg-zinc-800" />
                  </div>

                  <div className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
                    {txs.map((tx, idx) => {
                      const isCredit = tx.type === "credit" || tx.type === "deposit";
                      const isPaystack = tx.source === "paystack";
                      const statusMeta = getStatusStyle(tx.status);
                      const timeText = new Date(tx.date || tx.createdAt).toLocaleTimeString(
                        "en-NG",
                        { hour: "2-digit", minute: "2-digit" }
                      );

                      return (
                        <button
                          key={`${tx.source}-${tx._id || tx.reference || idx}`}
                          type="button"
                          onClick={() => setSelectedTransaction(tx)}
                          className={`group flex w-full items-center gap-3 px-3.5 py-3.5 text-left transition hover:bg-zinc-50 active:bg-zinc-100/80 dark:hover:bg-zinc-800/60 sm:px-4 ${
                            idx !== txs.length - 1
                              ? "border-b border-zinc-100 dark:border-zinc-800/80"
                              : ""
                          }`}
                        >
                          <div
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                              isPaystack
                                ? tx.status === "success"
                                  ? "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400"
                                  : tx.status === "pending"
                                    ? "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400"
                                    : "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400"
                                : isCredit
                                  ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400"
                                  : "bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400"
                            }`}
                          >
                            {isPaystack ? (
                              <CreditCard size={18} />
                            ) : isCredit ? (
                              <ArrowDownLeft size={18} />
                            ) : (
                              <ArrowUpRight size={18} />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-bold text-zinc-900 dark:text-white">
                              {tx.description || (isCredit ? "Wallet Credit" : "Order Payment")}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                              <span
                                className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                  isPaystack
                                    ? "bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
                                    : "bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300"
                                }`}
                              >
                                {isPaystack ? "Paystack" : "Wallet"}
                              </span>
                              <span>{timeText}</span>
                              {isPaystack && tx.channel && (
                                <>
                                  <span className="text-zinc-300 dark:text-zinc-700">•</span>
                                  <span className="truncate capitalize">{formatChannel(tx)}</span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="shrink-0 text-right">
                            <p
                              className={`text-sm font-black tabular-nums ${
                                tx.status !== "success"
                                  ? "text-zinc-400 line-through dark:text-zinc-500"
                                  : isCredit
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : "text-zinc-900 dark:text-white"
                              }`}
                            >
                              {isCredit ? "+" : "-"}
                              {formatCurrency(tx.amount)}
                            </p>
                            <div className="mt-1 flex items-center justify-end gap-1">
                              <span
                                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${statusMeta.pill}`}
                              >
                                {statusMeta.label}
                              </span>
                              <ChevronRight size={13} className="text-zinc-400" />
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* FUND WALLET MODAL */}
      <AnimatePresence>
        {showFundModal && (
          <div className="fixed inset-0 z-[10050] flex items-end justify-center p-0 sm:items-center sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowFundModal(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, y: 40, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 40, scale: 0.98 }}
              className="relative z-10 w-full max-w-md overflow-hidden rounded-t-3xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 sm:rounded-3xl"
            >
              <div className="relative bg-zinc-950 p-6 text-white">
                <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-orange-500/30 blur-3xl" />
                <button
                  type="button"
                  onClick={() => setShowFundModal(false)}
                  aria-label="Close fund wallet"
                  className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
                >
                  <X size={17} />
                </button>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-orange-300">
                  <Sparkles size={11} /> Secured by Paystack
                </span>
                <h3 className="mt-2 text-2xl font-black">Fund Wallet</h3>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Top up instantly with card, bank transfer, or USSD.
                </p>
              </div>

              <form onSubmit={handleFundWallet} className="space-y-5 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6">
                <div>
                  <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Amount (NGN)
                  </label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-black text-orange-500">
                      ₦
                    </span>
                    <input
                      type="number"
                      min="100"
                      inputMode="numeric"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="0"
                      className="w-full rounded-2xl border border-zinc-200 bg-zinc-50 py-3.5 pl-10 pr-4 text-2xl font-black text-zinc-900 outline-none transition focus:border-orange-500 focus:bg-white focus:ring-4 focus:ring-orange-500/10 dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Quick Select
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {PRESET_AMOUNTS.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setAmount(String(amt))}
                        className={`rounded-xl border px-3 py-2 text-xs font-bold transition active:scale-95 ${
                          Number(amount) === amt
                            ? "border-orange-500 bg-orange-50 text-orange-700 dark:border-orange-500 dark:bg-orange-500/20 dark:text-orange-300"
                            : "border-zinc-200 bg-white text-zinc-700 hover:border-orange-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                        }`}
                      >
                        ₦{amt.toLocaleString()}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isFunding}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 to-orange-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-orange-600/25 transition hover:from-orange-600 hover:to-orange-700 active:scale-[0.98] disabled:opacity-60"
                >
                  {isFunding ? (
                    <Loader2 size={18} className="animate-spin" />
                  ) : (
                    <>
                      <span>Continue to Paystack</span>
                      <ArrowUpRight size={16} />
                    </>
                  )}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* TRANSACTION RECEIPT MODAL */}
      <AnimatePresence>
        {selectedTransaction && (
          <div className="fixed inset-0 z-[10050] flex items-end justify-center p-0 sm:items-center sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedTransaction(null)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            />
            {(() => {
              const tx = selectedTransaction;
              const isCredit = tx.type === "credit" || tx.type === "deposit";
              const isPaystack = tx.source === "paystack";
              const statusMeta = getStatusStyle(tx.status);
              const StatusIcon = statusMeta.Icon;
              const txDate = new Date(tx.date || tx.createdAt);

              return (
                <motion.div
                  initial={{ opacity: 0, y: 40, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 40, scale: 0.98 }}
                  className="relative z-10 max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 sm:rounded-3xl"
                >
                  <div className="relative bg-zinc-950 p-5 text-white">
                    <button
                      type="button"
                      onClick={() => setSelectedTransaction(null)}
                      aria-label="Close receipt"
                      className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
                    >
                      <X size={16} />
                    </button>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${statusMeta.pill}`}
                    >
                      <StatusIcon size={12} />
                      {statusMeta.label}
                    </span>
                    <p
                      className={`mt-3 text-3xl font-black tabular-nums ${
                        isCredit ? "text-emerald-400" : "text-white"
                      }`}
                    >
                      {isCredit ? "+" : "-"}
                      {formatCurrency(tx.amount)}
                    </p>
                    <p className="mt-1 text-xs font-medium text-zinc-400">
                      {tx.description || (isCredit ? "Wallet Credit" : "Payment")}
                    </p>
                  </div>

                  <div className="space-y-3 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-xs">
                    <div className="flex items-center justify-between border-b border-zinc-100 pb-2.5 dark:border-zinc-800">
                      <span className="text-zinc-500 dark:text-zinc-400">Payment Source</span>
                      <span className="font-bold text-zinc-900 dark:text-white">
                        {isPaystack ? "Paystack" : "MelaChow Wallet"}
                      </span>
                    </div>

                    <div className="flex items-center justify-between border-b border-zinc-100 pb-2.5 dark:border-zinc-800">
                      <span className="text-zinc-500 dark:text-zinc-400">Method / Channel</span>
                      <span className="font-bold capitalize text-zinc-900 dark:text-white">
                        {formatChannel(tx)}
                      </span>
                    </div>

                    {tx.bank && (
                      <div className="flex items-center justify-between border-b border-zinc-100 pb-2.5 dark:border-zinc-800">
                        <span className="text-zinc-500 dark:text-zinc-400">Bank</span>
                        <span className="font-bold text-zinc-900 dark:text-white">{tx.bank}</span>
                      </div>
                    )}

                    {tx.orderCode && (
                      <div className="flex items-center justify-between border-b border-zinc-100 pb-2.5 dark:border-zinc-800">
                        <span className="text-zinc-500 dark:text-zinc-400">Order Code</span>
                        <span className="font-bold text-orange-600 dark:text-orange-400">
                          #{tx.orderCode}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center justify-between border-b border-zinc-100 pb-2.5 dark:border-zinc-800">
                      <span className="text-zinc-500 dark:text-zinc-400">Date &amp; Time</span>
                      <span className="font-bold text-zinc-900 dark:text-white">
                        {!Number.isNaN(txDate.getTime())
                          ? txDate.toLocaleString("en-NG", {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })
                          : "—"}
                      </span>
                    </div>

                    {(tx.reference || tx._id) && (
                      <div className="flex items-center justify-between gap-3 border-b border-zinc-100 pb-2.5 dark:border-zinc-800">
                        <span className="shrink-0 text-zinc-500 dark:text-zinc-400">
                          Reference
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyReference(tx.reference || tx._id)}
                          className="inline-flex min-w-0 items-center gap-1.5 rounded-lg bg-zinc-100 px-2.5 py-1 font-mono text-[11px] font-semibold text-zinc-800 transition hover:bg-zinc-200 dark:bg-zinc-900 dark:text-zinc-200"
                        >
                          <span className="truncate">{tx.reference || tx._id}</span>
                          {copiedRef ? (
                            <Check size={12} className="shrink-0 text-emerald-500" />
                          ) : (
                            <Copy size={12} className="shrink-0 text-zinc-400" />
                          )}
                        </button>
                      </div>
                    )}

                    {(tx.failureReason || tx.gatewayResponse) && (
                      <div className="rounded-xl bg-zinc-50 p-3 text-[11px] text-zinc-600 dark:bg-zinc-900 dark:text-zinc-300">
                        <span className="font-bold text-zinc-800 dark:text-zinc-100">
                          Paystack note:{" "}
                        </span>
                        {tx.failureReason || tx.gatewayResponse}
                      </div>
                    )}

                    <div className="flex gap-2.5 pt-2">
                      {tx.orderId && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTransaction(null);
                            router.push(`/track-orders/${tx.orderId}`);
                          }}
                          className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-orange-200 bg-orange-50 px-4 py-2 text-xs font-bold text-orange-700 transition hover:bg-orange-100 dark:border-orange-500/30 dark:bg-orange-500/15 dark:text-orange-300"
                        >
                          <ExternalLink size={14} />
                          <span>View Order</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedTransaction(null)}
                        className="min-h-[42px] flex-1 rounded-xl bg-orange-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-orange-700"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                </motion.div>
              );
            })()}
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function UserWalletPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 dark:bg-zinc-950">
          <Loader2 className="animate-spin text-orange-500" size={36} />
        </div>
      }
    >
      <WalletPageContent />
    </Suspense>
  );
}
