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
        if (typeof window !== "undefined" && location) {
            localStorage.setItem("melachow_location", JSON.stringify(location));
        }
        set({ userLocation: location });
    },

    syncWithUserAddress: (user) => {
        if (!user || !Array.isArray(user.addresses) || user.addresses.length === 0) return;

        const defaultAddr = user.addresses.find((a) => a.isDefault) || user.addresses[0];
        const city = defaultAddr?.city || defaultAddr?.cityName;
        const state = defaultAddr?.state || defaultAddr?.stateName;

        if (city && state) {
            const newLoc = { city, state };
            const currentLoc = get().userLocation;

            // Only update if the location is completely missing or different
            if (
                !currentLoc ||
                currentLoc.city !== newLoc.city ||
                currentLoc.state !== newLoc.state
            ) {
                if (typeof window !== "undefined") {
                    localStorage.setItem("melachow_location", JSON.stringify(newLoc));
                }
                set({ userLocation: newLoc });
            }
        }
    },
}));

