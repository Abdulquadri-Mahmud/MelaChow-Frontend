import { create } from "zustand";

const getInitialLocation = () => {
    if (typeof window === "undefined") return null;
    try {
        const saved = localStorage.getItem("melachow_location");
        return saved ? JSON.parse(saved) : null;
    } catch {
        return null;
    }
};

export const useLocationStore = create((set, get) => ({
    userLocation: getInitialLocation(),

    setLocation: (location) => {
        if (typeof window !== "undefined") {
            if (location) {
                localStorage.setItem("melachow_location", JSON.stringify(location));
            } else {
                localStorage.removeItem("melachow_location");
            }
        }
        set({ userLocation: location || null });
    },

    clearLocation: () => {
        if (typeof window !== "undefined") {
            localStorage.removeItem("melachow_location");
            sessionStorage.removeItem("melachow_guest_loc_prompted");
        }
        set({ userLocation: null });
    },

    syncWithUserAddress: (user) => {
        if (!user) return;
        const currentLoc = get().userLocation;
        if (!Array.isArray(user.addresses) || user.addresses.length === 0) {
            if (currentLoc && (!currentLoc.source || currentLoc.source === "user_address")) {
                if (typeof window !== "undefined") {
                    localStorage.removeItem("melachow_location");
                }
                set({ userLocation: null });
            }
            return;
        }

        const defaultAddr = user.addresses.find((a) => a.isDefault) || user.addresses[0];
        const city = defaultAddr?.city || defaultAddr?.cityName || "";
        const state = defaultAddr?.state || defaultAddr?.stateName || "";
        const lat = Number(defaultAddr?.coordinates?.lat ?? defaultAddr?.latitude);
        const lng = Number(defaultAddr?.coordinates?.lng ?? defaultAddr?.longitude);
        const hasCoords = Number.isFinite(lat) && Number.isFinite(lng);
        const addressLine =
            defaultAddr?.addressLine ||
            defaultAddr?.formattedAddress ||
            [city, state].filter(Boolean).join(", ");

        if (city || state || hasCoords) {
            const newLoc = {
                city,
                state,
                ...(hasCoords ? { lat, lng } : {}),
                ...(addressLine ? { addressLine } : {}),
                source: "user_address",
            };
            const currentLoc = get().userLocation;

            if (
                !currentLoc ||
                currentLoc.city !== newLoc.city ||
                currentLoc.state !== newLoc.state ||
                currentLoc.lat !== newLoc.lat ||
                currentLoc.lng !== newLoc.lng
            ) {
                if (typeof window !== "undefined") {
                    localStorage.setItem("melachow_location", JSON.stringify(newLoc));
                }
                set({ userLocation: newLoc });
            }
        }
    },
}));
