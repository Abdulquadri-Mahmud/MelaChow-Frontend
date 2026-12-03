"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import axios from "axios";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Clock, 
  Flame, 
  MapPin, 
  Search, 
  SlidersHorizontal, 
  Store, 
  Truck, 
  ArrowLeft, 
  Star, 
  Plus,
  Check,
  Heart,
  Globe,
  Bike,
  Sparkles,
  X,
  ChevronRight
} from "lucide-react";
import { useSearchParams, useRouter } from "next/navigation";
import { useApi } from "@/app/context/ApiContext";
import Link from "next/link";
import NoFoodsFound from "../NoFoodsFound";
import SearchFoodSkeleton from "@/app/skeleton/SearchFoodSkeleton";
import { isVendorOpen } from "@/app/lib/utils";
import { useCategories } from "@/app/hooks/useCategories";
import { useFoodModalStore } from "@/app/store/foodModalStore";
import { useComboModalStore } from "@/app/store/comboModalStore";
import { useUserStorage } from "@/app/hooks/useUserStorage";
import { useLocationStore } from "@/app/store/userLocationStore";
import { getCoordinates } from "@/app/lib/deliveryEta";
import { TokenManager } from "@/app/lib/auth-token";
import { getVendorOpenAndCloseStatus } from "@/app/lib/vendor-time/OpenOrClose";
import { ANALYTICS_EVENTS, trackEvent } from "@/app/lib/analytics/posthog";
import { setFoodDiscoveryContext, setRestaurantDiscoveryContext } from "@/app/lib/analytics/discoveryAttribution";

export const dynamic = "force-dynamic";

const DIETARY_COLORS = {
  veg: "bg-green-500 text-white shadow-lg shadow-green-500/20",
  vegan: "bg-emerald-500 text-white shadow-lg shadow-emerald-500/20",
  halal: "bg-teal-500 text-white shadow-lg shadow-teal-500/20",
  kosher: "bg-blue-500 text-white shadow-lg shadow-blue-500/20",
  "non-veg": "bg-red-500 text-white shadow-lg shadow-red-500/20",
};

const FoodItemRow = ({ food, onSelect }) => {
    // Explicitly handle undefined/null as true for availability to prevent false 'Sold Out' states
    const isAvailable = food.is_available !== false;
    const isInStock = food.is_in_stock !== false;
    const isUnavailable = !isAvailable || !isInStock;

    const vendor = food.restaurant || food.vendor;
    const price = food.portions?.min_price_naira || food.portions?.default_price_naira || food.price || 0;

    return (
        <div 
            onClick={() => !isUnavailable && onSelect(food)}
            className={`group flex items-center gap-3 py-2 border-b border-zinc-100 dark:border-zinc-800/70 last:border-0 cursor-pointer active:scale-[0.99] transition-all duration-200 ${isUnavailable ? 'opacity-50 grayscale pointer-events-none' : ''}`}
        >
            {/* Text Content */}
            <div className="flex-1 min-w-0 space-y-0.5">
                <div className="flex items-center gap-1.5">
                    <h3 className="text-[13px] font-extrabold text-zinc-900 dark:text-white tracking-tight truncate group-hover:text-orange-600 transition-colors duration-200 uppercase italic">
                        {food.name}
                    </h3>
                    {food.is_popular && <Flame size={11} className="text-orange-500 shrink-0 animate-pulse" />}
                </div>
 
                <p className="text-[9px] text-zinc-400 dark:text-zinc-500 font-black uppercase tracking-widest truncate mb-0.5">
                    {vendor?.storeName} • {
                      Number.isFinite(Number(food.distanceKm ?? vendor?.distanceKm))
                        ? `${Number(food.distanceKm ?? vendor?.distanceKm).toFixed(1)} km away`
                        : (vendor?.city || vendor?.address?.city || "Nearby")
                    }
                </p>
 
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-relaxed font-medium">
                    {food?.description || "Freshly prepared with premium ingredients."}
                </p>

                <div className="flex items-center gap-2.5 pt-0.5">
                    <div className="flex items-center gap-1">
                        <span className="text-[13px] font-black text-orange-600">₦{price.toLocaleString()}</span>
                    </div>
                    <div className="h-2.5 w-px bg-zinc-200 dark:bg-zinc-800" />
                    <div className="flex items-center gap-1">
                        <Star size={9} className="fill-amber-400 text-amber-400" />
                        <span className="text-[10px] font-black text-zinc-600 dark:text-zinc-400">
                            {Number(food.rating || vendor?.rating || 0).toFixed(1)}
                        </span>
                    </div>
                </div>
            </div>

            {/* Image + Add Button */}
            <div className="relative w-[70px] h-[70px] rounded-xl overflow-hidden shrink-0 bg-zinc-100 dark:bg-zinc-800 shadow-md group-hover:shadow-orange-200 dark:group-hover:shadow-orange-900/30 transition-shadow duration-300">
                <img 
                    src={food.image || "/placeholder.jpg"} 
                    alt={food.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    onError={(e) => { e.target.src = '/placeholder.jpg'; e.target.onerror = null; }}
                />
 
                {/* Add Button */}
                {!isUnavailable && (
                    <div className="absolute bottom-1 right-1">
                        <div className="w-7 h-7 bg-orange-500 rounded-lg flex items-center justify-center text-white shadow-lg shadow-orange-500/40 group-active:scale-90 transition-transform">
                            <Plus size={14} strokeWidth={3} />
                        </div>
                    </div>
                )}
 
                {isUnavailable && (
                    <div className="absolute inset-0 bg-zinc-900/50 backdrop-blur-[1px] flex items-center justify-center">
                        <span className="bg-white/95 px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-widest text-zinc-800">
                            Sold Out
                        </span>
                    </div>
                )}
            </div>
        </div>
    );
};

export default function FoodSearchMobile() {
  const { baseUrl } = useApi();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useUserStorage();
  const { userLocation } = useLocationStore();

  const [foods, setFoods] = useState([]);
  const [restaurants, setRestaurants] = useState([]);
  const [query, setQuery] = useState(() => searchParams.get("q") || "");
  const [debouncedQuery, setDebouncedQuery] = useState(() => (searchParams.get("q") || "").trim());
  const [activeCategory, setActiveCategory] = useState("");
  const [sort, setSort] = useState("relevance");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [settledSearchKey, setSettledSearchKey] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [error, setError] = useState(null);
  const [retrySearch, setRetrySearch] = useState(0);
  const [trending, setTrending] = useState([]);
  const [loadingTrending, setLoadingTrending] = useState(true);
  const [recentSearches, setRecentSearches] = useState([]);
  const [autocomplete, setAutocomplete] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const dropdownRef = useRef(null);
  const inputRef = useRef(null);
  const committedSearchRef = useRef("");
  const [showSortPanel, setShowSortPanel] = useState(false);
  const selectedCategory = searchParams.get("category");
  const openFoodModal = useFoodModalStore(state => state.openFoodModal);
  const openComboModal = useComboModalStore(state => state.openComboModal);

  const customerAddress = useMemo(
    () => user?.addresses?.find((address) => address.isDefault) || user?.addresses?.[0] || null,
    [user]
  );
  const customerAddressId = customerAddress?._id || customerAddress?.id || "";
  const customerCoords = useMemo(
    () => getCoordinates(customerAddress) || getCoordinates(userLocation),
    [customerAddress, userLocation]
  );
  const resolvedCity = userLocation?.city || customerAddress?.city || customerAddress?.cityName || "";
  const resolvedState = userLocation?.state || customerAddress?.state || customerAddress?.stateName || "";

  const locationParams = useMemo(() => {
    const params = {};
    if (customerAddressId) params.addressId = customerAddressId;
    if (customerCoords?.lat != null && customerCoords?.lng != null) {
      params.lat = customerCoords.lat;
      params.lng = customerCoords.lng;
    }
    if (resolvedCity) params.city = resolvedCity;
    if (resolvedState) params.state = resolvedState;
    return params;
  }, [customerAddressId, customerCoords, resolvedCity, resolvedState]);

  const locationKey = `${locationParams.addressId || ""}|${locationParams.lat ?? ""}|${locationParams.lng ?? ""}|${locationParams.city || ""}|${locationParams.state || ""}`;

  const authHeaders = useMemo(() => {
    const token = hydrated ? TokenManager.getToken() : null;
    return token ? { Authorization: `Bearer ${token}` } : undefined;
  }, [hydrated, user]);
  const isComboItem = (item) => item?.type === "combo" || item?.item_type === "combo";
  const getItemId = (item) => item?._id || item?.id;

  const handleItemTap = (item, position) => {
    const selectedId = getItemId(item);
    if (selectedId) {
      setFoodDiscoveryContext(selectedId, {
        discovery_source: debouncedQuery ? "search" : selectedCategory ? "category" : "search_page",
        position,
        is_popular: Boolean(item.is_popular),
        search_query: debouncedQuery || undefined,
        category_name: selectedCategory || undefined,
      });
    }
    if (isComboItem(item)) {
      if (item.is_available === false) return;
      const selectedComboId = getItemId(item);
      if (!selectedComboId) return;
      openComboModal(selectedComboId, { combo: item, vendor: item.restaurant || item.vendor });
      return;
    }
    if (item.is_available === false || item.is_in_stock === false) return;
    const selectedFoodId = getItemId(item);
    if (!selectedFoodId) return;
    openFoodModal(selectedFoodId, { food: item });
  };

  const { data: categories = [] } = useCategories();

  // Hydration
  useEffect(() => {
    setHydrated(true);
    try {
      const savedSearches = JSON.parse(localStorage.getItem("melachow_recent_searches") || "[]");
      if (Array.isArray(savedSearches)) setRecentSearches(savedSearches.filter((term) => typeof term === "string"));
    } catch {
      setRecentSearches([]);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    setActiveCategory(selectedCategory || "");
    setPage(1);
  }, [selectedCategory, debouncedQuery, sort, locationKey]);

  useEffect(() => {
    const nextQuery = searchParams.get("q") || "";
    committedSearchRef.current = nextQuery.trim();
    setShowDropdown(false);
    setQuery(nextQuery);
    setDebouncedQuery(nextQuery.trim());
  }, [searchParams]);

  // Fetch trending searches scoped to customer's nearby restaurants within admin km radius
  useEffect(() => {
    if (!hydrated) return;
    const controller = new AbortController();
    const fetchTrending = async () => {
      setLoadingTrending(true);
      try {
        const res = await axios.get(`${baseUrl}/search/food/trending`, {
          params: { limit: 8, ...locationParams },
          headers: authHeaders,
          withCredentials: true,
          signal: controller.signal,
        });
        setTrending(res.data.trending || []);
      } catch (err) {
        if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") return;
        console.error("Trending Error:", err);
      } finally {
        if (!controller.signal.aborted) {
          setLoadingTrending(false);
        }
      }
    };
    fetchTrending();
    return () => controller.abort();
  }, [baseUrl, hydrated, locationParams, authHeaders]);

  // Fetch foods based on category or query within admin-configured km radius
  useEffect(() => {
    const hasActiveFetchIntent = Boolean(debouncedQuery || selectedCategory);
    const requestKey = `${debouncedQuery}|${selectedCategory || ""}|${sort}|${locationKey}`;
    if (!hydrated || !hasActiveFetchIntent) {
      setFoods([]);
      setRestaurants([]);
      setError(null);
      setLoading(false);
      setSettledSearchKey("");
      return;
    }

    const controller = new AbortController();
    const fetchFoods = async () => {
      try {
        setLoading(true);
        setError(null);

        const params = {
          q: debouncedQuery,
          ...locationParams,
          ...(selectedCategory ? { category: selectedCategory } : {}),
          ...(sort !== "relevance" ? { sort } : {}),
          page,
          limit: 20,
        };

        const res = await axios.get(`${baseUrl}/search/food/search`, {
          params,
          headers: authHeaders,
          withCredentials: true,
          signal: controller.signal,
        });
        const nextFoods = Array.isArray(res.data?.data)
          ? res.data.data
          : Array.isArray(res.data?.foods)
            ? res.data.foods
            : Array.isArray(res.data?.results)
              ? res.data.results
              : [];
        setFoods((current) => page === 1 ? nextFoods : [...current, ...nextFoods.filter((item) => !current.some((existing) => existing._id === item._id))]);
        const nextVendors = Array.isArray(res.data?.vendors) ? res.data.vendors : [];
        if (page === 1) setRestaurants(nextVendors);
        if (page === 1 && debouncedQuery) {
          trackEvent(
            ANALYTICS_EVENTS.FOOD_ITEM_SEARCH_PERFORMED,
            {
              search_query: debouncedQuery,
              results_count: nextFoods.length,
              restaurant_results_count: nextVendors.length,
              category_name: selectedCategory || undefined,
              sort_by: sort,
              search_scope: "nearby_radius",
            },
            { dedupeKey: `food_search:${debouncedQuery}:${selectedCategory || ""}:${sort}`, dedupeWindowMs: 1500 }
          );
          if (nextVendors.length > 0) {
            trackEvent(
              ANALYTICS_EVENTS.RESTAURANT_SEARCH_PERFORMED,
              {
                search_query: debouncedQuery,
                results_count: nextVendors.length,
                search_scope: "nearby_radius",
              },
              { dedupeKey: `rest_search_global:${debouncedQuery}`, dedupeWindowMs: 1500 }
            );
          }
        }
        setHasMore(Number(res.data?.currentPage || page) < Number(res.data?.totalPages || 0));
        setSettledSearchKey(requestKey);
      } catch (err) {
        if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") return;
        console.error("Fetch Foods Error:", err?.response?.data || err.message || err);
        setError(err?.response?.data?.message || "Check your connection and try the search again.");
        setSettledSearchKey(requestKey);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    fetchFoods();
    return () => controller.abort();
  }, [baseUrl, hydrated, debouncedQuery, selectedCategory, sort, page, retrySearch, locationParams, locationKey, authHeaders]);

  // Autocomplete scoped to nearby restaurants within admin km radius
  useEffect(() => {
    if (!hydrated) return;
    const controller = new AbortController();
    const fetchSearch = async () => {
      const sanitizedQuery = (query || "").trim();

      if (sanitizedQuery.length < 2 || sanitizedQuery === committedSearchRef.current) {
        setAutocomplete([]);
        setShowDropdown(false);
        return;
      }

      try {
        const res = await axios.get(`${baseUrl}/search/food/autocomplete`, {
          params: { q: sanitizedQuery, ...locationParams },
          headers: authHeaders,
          withCredentials: true,
          signal: controller.signal,
        });

        if (controller.signal.aborted || sanitizedQuery === committedSearchRef.current) return;
        setAutocomplete(res.data?.suggestions || []);
        setShowDropdown(true);
      } catch (err) {
        if (controller.signal.aborted) return;
        console.error("Autocomplete Error:", err);
        setAutocomplete([]);
        setShowDropdown(false);
      }
    };

    const timeout = setTimeout(fetchSearch, 300);
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [query, baseUrl, hydrated, locationParams, authHeaders]);

  // Click outside dropdown
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // The API already applies the selected category and admin km radius.
  const trimmedQuery = query.trim();
  const hasSearchIntent = Boolean(trimmedQuery || selectedCategory);
  const currentSearchKey = `${trimmedQuery}|${selectedCategory || ""}|${sort}|${locationKey}`;
  const isDebouncing = Boolean(trimmedQuery && trimmedQuery !== debouncedQuery);
  const isSearching = hasSearchIntent && (!hydrated || loading || isDebouncing || settledSearchKey !== currentSearchKey);
  const displayedFoods = foods;

  const foodsByCategory = useMemo(() => {
    if (!Array.isArray(displayedFoods) || displayedFoods.length === 0) return {};
    return displayedFoods.reduce((acc, food) => {
      const primaryCategory = food.platform_category?.parent?.name 
        || food.platform_category?.name
        || (Array.isArray(food.categories) && food.categories[0])
        || food.category
        || "Others";
      if (!acc[primaryCategory]) acc[primaryCategory] = [];
      acc[primaryCategory].push(food);
      return acc;
    }, {});
  }, [displayedFoods]);

  // Category filtering is performed by the search API.
  const handleCategoryClick = async (category) => {
    committedSearchRef.current = "";
    setShowDropdown(false);
    setAutocomplete([]);
    inputRef.current?.blur();
    if (activeCategory === category) {
      setActiveCategory("");
      router.push("/search/");
      return;
    }
    setActiveCategory(category);
    trackEvent(ANALYTICS_EVENTS.FOOD_CATEGORY_SELECTED, {
      category_name: category,
      discovery_source: "search_page",
    });
    setQuery("");
    router.push(`/search/?category=${encodeURIComponent(category)}`);
  };

  const rememberSearch = (value) => {
    const term = String(value || "").trim();
    if (!term) return;
    setRecentSearches((current) => {
      const next = [term, ...current.filter((item) => item.toLowerCase() !== term.toLowerCase())].slice(0, 8);
      try {
        localStorage.setItem("melachow_recent_searches", JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const submitSearch = (value) => {
    const term = String(value || "").trim();
    if (!term) return;
    rememberSearch(term);
    setQuery(term);
    setDebouncedQuery(term);
    setActiveCategory("");
    committedSearchRef.current = term;
    setShowDropdown(false);
    setAutocomplete([]);
    inputRef.current?.blur();
    router.push(`/search/?q=${encodeURIComponent(term)}`);
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem("melachow_recent_searches");
    } catch {}
  };

  const clearSearchQuery = () => {
    setQuery("");
    setDebouncedQuery("");
    committedSearchRef.current = "";
    setAutocomplete([]);
    setShowDropdown(false);
    if (selectedCategory) {
      router.push(`/search/?category=${encodeURIComponent(selectedCategory)}`);
    } else {
      router.push("/search/");
    }
    inputRef.current?.focus();
  };

  const sortOptions = [
    { id: "relevance", label: "Relevance" },
    { id: "rating_desc", label: "Top Rated" },
    { id: "newest", label: "Newest" },
  ];

  const renderCategoryButtons = () => categories.map((category) => {
    const isSelected = activeCategory === category.name;
    return (
      <motion.button
        key={category._id}
        type="button"
        whileTap={{ scale: 0.96 }}
        onClick={() => handleCategoryClick(category.name)}
        aria-pressed={isSelected}
        className={`relative flex shrink-0 flex-col items-center gap-1.5 rounded-2xl border p-1.5 text-xs font-semibold transition-colors ${
          isSelected
            ? "border-orange-500 text-orange-700 dark:text-orange-300"
            : "border-transparent text-zinc-700 dark:text-zinc-200"
        }`}
      >
        <span className="relative grid size-[62px] place-items-center overflow-hidden rounded-xl bg-zinc-100 dark:bg-zinc-800">
          {category.image ? (
            <img src={category.image} alt="" loading="lazy" className="size-full object-cover" />
          ) : (
            <Store size={22} className="text-zinc-400" aria-hidden="true" />
          )}
          {isSelected && (
            <span className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-orange-500 text-white shadow-md">
              <Check size={15} strokeWidth={3} aria-hidden="true" />
            </span>
          )}
        </span>
        <span className="max-w-[66px] truncate text-center text-[11px]">{category.name}</span>
      </motion.button>
    );
  });

  // Search submit
  const handleSearchSubmit = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    submitSearch(query);
  };

  // Dropdown selection
  const handleDropdownSelect = async (value, type, item = null) => {
    if (type === "restaurant" && item?._id) {
      setRestaurantDiscoveryContext(item._id, {
        discovery_source: "search",
        arrived_via_search: true,
        search_query: trimmedQuery || undefined,
      });
      setShowDropdown(false);
      setAutocomplete([]);
      inputRef.current?.blur();
      router.push(`/restaurants/${item._id}`);
      return;
    }
    if (type === "category") {
      handleCategoryClick(value);
    } else {
      submitSearch(value);
    }
    setShowDropdown(false);
    setAutocomplete([]);
    inputRef.current?.blur();
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 pb-20 selection:bg-orange-500/30">
      <style jsx global>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>

      {/* 🎭 Premium Floating Search Header */}
      <div className="sticky top-0 z-50 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-2xl border-b border-orange-100/80 dark:border-b-orange-500/20 transition-all duration-300">
        <div className="max-w-xl mx-auto px-4 py-2">
          <div className="flex items-center justify-between mb-2">
            <motion.button
              whileTap={{ scale: 0.9 }}
              onClick={() => router.back()}
              className="p-2 rounded-xl bg-orange-50/80 dark:bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-200/70 dark:border-orange-500/25 transition-colors hover:bg-orange-500 hover:text-white"
            >
              <ArrowLeft size={16} strokeWidth={2.5} />
            </motion.button>
 
            <div className="flex flex-col items-center">
                <span className="text-[8px] font-black uppercase text-orange-500 tracking-[0.2em] italic opacity-70 leading-none mb-0.5">Explore</span>
                <h1 className="text-md font-black text-zinc-900 dark:text-zinc-100 uppercase italic tracking-tighter leading-none">Cravings</h1>
            </div>
 
            <motion.button 
                whileHover={{ rotate: 180 }}
                className="p-2 rounded-xl bg-orange-50/80 dark:bg-orange-500/10 text-orange-500 border border-orange-200/70 dark:border-orange-500/25"
            >
                <Sparkles size={16} />
            </motion.button>
          </div>

          {/* 🔍 Elite Search Bar */}
          <div className="relative">
            <form onSubmit={handleSearchSubmit} className="relative group">
              <div className="absolute -inset-1 bg-gradient-to-r from-orange-500/20 to-amber-500/20 rounded-[22px] blur opacity-0 group-focus-within:opacity-100 transition duration-500" />
              
              <div className="relative flex items-center gap-3.5 bg-white dark:bg-zinc-900 border border-orange-200/80 dark:border-orange-500/25 h-13 px-4.5 rounded-[18px] transition-all duration-300 group-focus-within:border-orange-500 group-focus-within:shadow-2xl group-focus-within:shadow-orange-500/15">
                <Search size={17} className="text-orange-500 transition-colors shrink-0" />
                
                <input
                  ref={inputRef}
                  type="text"
                  placeholder="Search meals, restaurants, or cravings…"
                  className="flex-1 min-w-0 outline-none bg-transparent text-[14px] font-semibold text-zinc-900 dark:text-zinc-100 placeholder-zinc-400/80"
                  value={query || ""}
                  onChange={(e) => {
                    setQuery(e.target.value || "");
                    committedSearchRef.current = "";
                    setShowDropdown(true);
                  }}
                  onFocus={() => { if (query.trim() !== committedSearchRef.current) setShowDropdown(true); }}
                />

                <div className="flex items-center gap-1.5">
                  {query && (
                    <button
                      type="button"
                      onClick={clearSearchQuery}
                      aria-label="Clear search"
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 transition hover:bg-orange-100 hover:text-orange-600 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-orange-500/20 dark:hover:text-orange-400"
                    >
                      <X size={14} strokeWidth={2.5} />
                    </button>
                  )}
                  <div className="h-5 w-px bg-zinc-200 dark:bg-zinc-800" />
                  <button
                    type="button"
                    onClick={() => setShowSortPanel((prev) => !prev)}
                    aria-label="Toggle sort options"
                    aria-expanded={showSortPanel}
                    className={`rounded-lg p-1.5 transition shrink-0 ${
                      showSortPanel || sort !== "relevance"
                        ? "bg-orange-500 text-white shadow-sm shadow-orange-500/30"
                        : "text-zinc-400 hover:text-orange-500"
                    }`}
                  >
                    <SlidersHorizontal size={15} strokeWidth={2.5} />
                  </button>
                </div>
              </div>

              <AnimatePresence>
                {showSortPanel && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-xl border border-orange-100/90 bg-orange-50/40 px-2.5 py-2 dark:border-zinc-800 dark:bg-zinc-900/90">
                      <span className="mr-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Sort by:
                      </span>
                      {sortOptions.map((option) => {
                        const active = sort === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => setSort(option.id)}
                            className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                              active
                                ? "bg-orange-600 text-white shadow-xs"
                                : "border border-zinc-200 bg-white text-zinc-600 hover:border-orange-300 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                            }`}
                          >
                            {option.label}
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Inline search suggestions */}
              <AnimatePresence>
                {showDropdown && query.trim().length >= 2 && (autocomplete.length > 0 || trending.length > 0) && (
                  <motion.div
                    ref={dropdownRef}
                    initial={{ opacity: 0, height: 0, y: -6 }}
                    animate={{ opacity: 1, height: "auto", y: 0 }}
                    exit={{ opacity: 0, height: 0, y: -6 }}
                    transition={{ duration: 0.18, ease: "easeOut" }}
                    className="relative mt-1 max-h-[min(26dvh,13rem)] w-full overflow-y-auto overscroll-contain rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
                  >
                    <div className="p-1.5 sm:p-2">
                        {autocomplete.length > 0 && (
                        <div className="mb-2">
                            <div className="flex items-center gap-2 px-2 py-1">
                                <span className="text-[10px] font-black uppercase tracking-widest text-orange-500 italic">Matching now</span>
                            </div>
                            <div className="space-y-1">
                            {autocomplete.map((item, idx) => (
                                <motion.button
                                    key={`auto-${item._id || idx}`}
                                    type="button"
                                    whileHover={{ x: 4 }}
                                    onClick={() => handleDropdownSelect(item.name, item.type === "restaurant" ? "restaurant" : "autocomplete", item)}
                                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-zinc-800 transition-colors hover:bg-zinc-50 dark:text-zinc-200 dark:hover:bg-zinc-800"
                                >
                                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-400 dark:bg-zinc-800">
                                        {item.type === "restaurant" ? <Store size={14} className="text-orange-500" /> : <Search size={14} />}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <span className="block truncate font-bold">{item.name}</span>
                                        {item.type === "restaurant" ? (
                                            <span className="text-[10px] font-semibold text-zinc-400">
                                                Restaurant{Number.isFinite(Number(item.distanceKm)) ? ` • ${Number(item.distanceKm).toFixed(1)} km` : ""}
                                            </span>
                                        ) : item.restaurant?.storeName ? (
                                            <span className="block truncate text-[10px] font-medium text-zinc-400">
                                                {item.restaurant.storeName}{Number.isFinite(Number(item.distanceKm)) ? ` • ${Number(item.distanceKm).toFixed(1)} km` : ""}
                                            </span>
                                        ) : null}
                                    </div>
                                </motion.button>
                            ))}
                            </div>
                        </div>
                        )}

                        {trending.length > 0 && (
                        <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800/50">
                            <div className="px-4 py-2 flex items-center gap-2">
                                <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Trending searches</span>
                            </div>
                            <div className="flex flex-wrap gap-2 px-3 pb-2">
                            {trending.map((trend) => (
                                <motion.button
                                    key={`trend-${trend._id}`}
                                    type="button"
                                    whileHover={{ scale: 1.05 }}
                                    whileTap={{ scale: 0.95 }}
                                    onClick={() => handleDropdownSelect(trend.keyword, "trending")}
                                    className="px-4 py-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 rounded-xl hover:border-orange-500/40 hover:text-orange-600 cursor-pointer text-[11px] font-black uppercase tracking-tight flex items-center gap-2 transition-all"
                                >
                                    <Flame size={12} className="text-orange-500" />
                                    <span>{trend.keyword}</span>
                                </motion.button>
                            ))}
                            </div>
                        </div>
                        )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </form>
          </div>
        </div>

        {/* 🚀 Category Pill Navigation (Horizontal Segmented Style) */}
      </div>

      {/* 📊 Refinement Toolbar / Result Counter */}
      {hasSearchIntent && categories.length > 0 && (
        <section className="mx-auto max-w-xl px-4 pt-3">
          <h2 className="mb-2 text-sm font-bold text-zinc-900 dark:text-white">Cuisines</h2>
          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">{renderCategoryButtons()}</div>
        </section>
      )}

      {hasSearchIntent && <div className="max-w-xl mx-auto px-4 pt-2.5">
          <motion.div 
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            className="flex flex-wrap items-center justify-between gap-2 border-b border-orange-100/80 dark:border-zinc-800 pb-2"
          >
              <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span className="text-[10px] font-bold uppercase text-zinc-400 tracking-wider leading-none truncate">
                        {query ? `Results for "${query}"` : selectedCategory ? `Category: ${selectedCategory}` : 'Discovery Feed'}
                    </span>
                    {selectedCategory && (
                      <button
                        type="button"
                        onClick={() => handleCategoryClick(selectedCategory)}
                        className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2 py-0.5 text-[9px] font-bold text-orange-700 hover:bg-orange-200 dark:bg-orange-500/20 dark:text-orange-300"
                      >
                        {selectedCategory} <X size={10} />
                      </button>
                    )}
                  </div>
                  <p className="text-xs font-bold text-zinc-900 dark:text-white tracking-tight">
                      {isSearching ? (
                        <span className="text-zinc-400">Searching nearby restaurants…</span>
                      ) : (
                        <>
                          <span className="text-orange-600 dark:text-orange-400">{displayedFoods.length}</span> {displayedFoods.length === 1 ? "meal" : "meals"}
                          {restaurants.length > 0 ? <> · <span className="text-orange-600 dark:text-orange-400">{restaurants.length}</span> {restaurants.length === 1 ? "restaurant" : "restaurants"}</> : ""}
                        </>
                      )}
                  </p>
              </div>
 
              <div className="inline-flex items-center gap-1 rounded-lg border border-orange-200/70 bg-orange-50/70 p-0.5 dark:border-orange-500/20 dark:bg-zinc-900">
                {sortOptions.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setSort(option.id)}
                    className={`rounded-md px-2 py-1 text-[10px] font-bold transition ${
                      sort === option.id
                        ? "bg-orange-600 text-white shadow-xs"
                        : "text-zinc-600 hover:text-orange-600 dark:text-zinc-400 dark:hover:text-orange-400"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
          </motion.div>
      </div>}
 
      {/* 🍱 Results Feed */}
      <div className="max-w-xl mx-auto mt-1">
        {!hasSearchIntent ? (
          <div className="space-y-4 px-4 pb-24 pt-1">
            <section>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-base font-bold text-zinc-900 dark:text-white">Recent Searches</h2>
                  {recentSearches.length > 0 && <button type="button" onClick={clearRecentSearches} className="text-xs font-semibold text-orange-600">Clear All</button>}
                </div>
                {recentSearches.length > 0 ? (
                  <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                    {recentSearches.map((term) => (
                      <button key={term} type="button" onClick={() => submitSearch(term)} className="inline-flex shrink-0 items-center gap-2 rounded-full border border-orange-200/70 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 transition hover:border-orange-400 hover:bg-orange-50/60 hover:text-orange-700 dark:border-orange-500/20 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-orange-500/50">
                        <Clock size={14} className="text-zinc-400" />{term}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-zinc-500">Your recent searches will appear here.</p>
                )}
            </section>

            {(loadingTrending || trending.length > 0) && (
              <section>
                <h2 className="mb-3 text-base font-bold text-zinc-900 dark:text-white">Popular Searches</h2>
                {loadingTrending && trending.length === 0 ? (
                  <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                    {[96, 112, 84, 120, 92, 104].map((w, idx) => (
                      <div
                        key={idx}
                        style={{ width: `${w}px` }}
                        className="h-9 shrink-0 rounded-full bg-zinc-200/80 dark:bg-zinc-800 animate-pulse"
                      />
                    ))}
                  </div>
                ) : (
                  <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                    {trending.map((trend) => (
                      <button key={trend._id || trend.keyword} type="button" onClick={() => submitSearch(trend.keyword)} className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-orange-200/70 bg-orange-50/40 px-3 py-2 text-xs font-semibold text-zinc-800 shadow-sm transition hover:border-orange-400 hover:bg-orange-50 hover:text-orange-600 dark:border-orange-500/20 dark:bg-orange-500/5 dark:text-zinc-100 dark:hover:border-orange-500/50">
                        <Flame size={15} className="text-orange-500" />{trend.keyword}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}

            {categories.length > 0 && (
              <section>
                <h2 className="mb-3 text-base font-bold text-zinc-900 dark:text-white">Cuisines</h2>
                <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">{renderCategoryButtons()}</div>
              </section>
            )}

          </div>
        ) : isSearching ? (
          <div className="px-2">
            <SearchFoodSkeleton items={6} />
          </div>
        ) : error ? (
          <div className="mx-4 rounded-2xl border border-rose-100 bg-white px-5 py-8 text-center dark:border-rose-900/40 dark:bg-zinc-900">
            <p className="text-sm font-semibold text-zinc-900 dark:text-white">Search couldn&apos;t load</p>
            <p className="mt-1 text-xs text-zinc-500">{error}</p>
            <button type="button" onClick={() => setRetrySearch((attempt) => attempt + 1)} className="mt-4 rounded-xl bg-orange-500 px-5 py-2.5 text-xs font-bold text-white hover:bg-orange-600">Try again</button>
          </div>
        ) : displayedFoods.length === 0 && restaurants.length === 0 ? (
          <div className="animate-in fade-in slide-in-from-bottom-5 duration-700">
            <NoFoodsFound />
          </div>
        ) : (
          <div className="space-y-4 pb-24 px-4 overflow-hidden">
            {restaurants.length > 0 && (
              <section className="rounded-2xl border border-orange-100/90 border-t-2 border-t-orange-500 bg-white p-3.5 shadow-sm dark:border-zinc-800 dark:border-t-orange-500/80 dark:bg-zinc-900">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-[10px] font-black uppercase tracking-widest text-orange-600 dark:text-orange-400">
                    Nearby Restaurants
                  </p>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-400">
                    <MapPin size={10} className="text-orange-500" />
                    Within delivery range
                  </span>
                </div>
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {restaurants.slice(0, 5).map((restaurant, rIdx) => (
                    <button
                      key={restaurant._id}
                      type="button"
                      onClick={() => {
                        setRestaurantDiscoveryContext(restaurant._id, {
                          discovery_source: "search",
                          position: rIdx + 1,
                          arrived_via_search: true,
                          search_query: debouncedQuery || undefined,
                        });
                        trackEvent(ANALYTICS_EVENTS.RESTAURANT_SEARCH_RESULT_CLICKED, {
                          restaurant_id: restaurant._id,
                          restaurant_name: restaurant.storeName,
                          search_query: debouncedQuery || undefined,
                          position: rIdx + 1,
                          search_scope: "nearby_radius",
                        });
                        router.push(`/restaurants/${restaurant._id}`);
                      }}
                      className="flex w-full items-center gap-3 py-2.5 text-left transition hover:bg-orange-50/40 dark:hover:bg-orange-500/5 rounded-xl px-1.5 -mx-1.5 group"
                    >
                      <div className="size-10 shrink-0 overflow-hidden rounded-xl border border-orange-100 bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800">
                        {restaurant.logo ? (
                          <img src={restaurant.logo} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-orange-500">
                            <Store size={16} />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-zinc-900 dark:text-white group-hover:text-orange-600 dark:group-hover:text-orange-400 transition-colors">
                          {restaurant.storeName}
                        </span>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                          {Number.isFinite(Number(restaurant.distanceKm)) && (
                            <span className="inline-flex items-center gap-0.5">
                              <MapPin size={10} className="text-orange-500" />
                              {Number(restaurant.distanceKm).toFixed(1)} km away
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                        <Star size={10} className="fill-amber-500 text-amber-500" />
                        {Number(restaurant.rating || 0).toFixed(1)}
                      </span>
                      <ChevronRight size={15} className="shrink-0 text-zinc-300 group-hover:text-orange-500 transition-colors dark:text-zinc-600" />
                    </button>
                  ))}
                </div>
              </section>
            )}
            <AnimatePresence mode="popLayout">
                {Object.entries(foodsByCategory).map(([category, categoryFoods], sectionIdx) => (
                <motion.div 
                    key={category} 
                    layout
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: sectionIdx * 0.1 }}
                    className="relative"
                >
                    {/* Floating Glow in Background */}
                    <div className="absolute top-0 right-0 w-32 h-32 bg-orange-500/5 rounded-full blur-3xl pointer-events-none" />
                    
                    {/* Categories serve heading removed as per user instruction */}

                    <div className="flex flex-col">
                    {categoryFoods.map((food, foodIdx) => (
                        <motion.div 
                            key={food._id} 
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: (sectionIdx * 0.1) + (foodIdx * 0.05) }}
                        >
                            <FoodItemRow food={food} onSelect={(selectedFood) => handleItemTap(selectedFood, foodIdx + 1)} />
                        </motion.div>
                    ))}
                    </div>
                </motion.div>
                ))}
            </AnimatePresence>
            {hasMore && <button type="button" onClick={() => setPage((current) => current + 1)} disabled={loading} className="mx-auto mt-2 block rounded-lg border border-orange-200 bg-white px-5 py-3 text-xs font-semibold text-orange-600 disabled:opacity-50 dark:border-orange-500/30 dark:bg-zinc-900">{loading ? "Loading…" : "Show more"}</button>}
          </div>
        )}
      </div>

      <div className="fixed bottom-18 right-6 z-50 hidden sm:block">
        <button 
           onClick={() => router.push('/home')}
           className="bg-orange-500 text-white rounded-full p-4 hover:bg-orange-600 transition-all hover:scale-110 active:scale-95 shadow-2xl shadow-orange-500/40"
        >
          <Store size={24} />
        </button>
      </div>


    </div>
  );
}
