import axios from "axios";
import { TokenManager } from "@/app/lib/auth-token";
import { resolveApiUrl, isApiUrl } from "./api-url.mjs";
const origin = process.env.NEXT_PUBLIC_MOBILE_API_URL;
const create = axios.create.bind(axios);

const bareRefreshClient = create({
  baseURL: origin,
  timeout: 25000,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
    "X-MelaChow-Client": "customer-capacitor",
  },
});

let mobileRefreshPromise = null;
const refreshMobileAccessToken = () => {
  if (!mobileRefreshPromise) {
    mobileRefreshPromise = bareRefreshClient
      .post("/api/user/auth/refresh", {})
      .then((res) => {
        const accessToken = res.data?.accessToken;
        if (!accessToken) throw new Error("Refresh response did not include an access token");
        TokenManager.setToken(accessToken, "user");
        return accessToken;
      })
      .finally(() => {
        mobileRefreshPromise = null;
      });
  }
  return mobileRefreshPromise;
};

function configure(instance) {
  instance.interceptors.request.use((config) => {
    config.url = resolveApiUrl(config.url, origin);
    if (isApiUrl(instance.getUri(config), origin)) {
      const token = TokenManager.getToken("user");
      if (token) config.headers.set("Authorization", "Bearer " + token);
      config.headers.set("X-MelaChow-Client", "customer-capacitor");
      config.withCredentials = true;
    }
    return config;
  });

  instance.interceptors.response.use(
    (response) => response,
    async (error) => {
      const config = error?.config;
      const status = error?.response?.status;
      const reqUrl = String(config?.url || "");
      const isAuthEndpoint =
        reqUrl.includes("/user/auth/refresh") ||
        reqUrl.includes("/user/auth/login") ||
        reqUrl.includes("/user/auth/signin") ||
        reqUrl.includes("/user/auth/signup") ||
        reqUrl.includes("/user/auth/forgot-password") ||
        reqUrl.includes("/user/auth/reset-password");
      const isNonCustomer =
        reqUrl.includes("/vendors/") ||
        reqUrl.includes("/admin/") ||
        reqUrl.includes("/riders/");

      if (
        status !== 401 ||
        !config ||
        config._mobileAuthRetried ||
        isAuthEndpoint ||
        isNonCustomer ||
        !isApiUrl(instance.getUri(config), origin)
      ) {
        return Promise.reject(error);
      }

      config._mobileAuthRetried = true;
      const hadToken = Boolean(TokenManager.getToken("user"));
      try {
        const nextToken = await refreshMobileAccessToken();
        config.headers = config.headers || {};
        if (typeof config.headers.set === "function") {
          config.headers.set("Authorization", "Bearer " + nextToken);
        } else {
          config.headers.Authorization = "Bearer " + nextToken;
        }
        return instance(config);
      } catch (refreshError) {
        const refreshStatus = Number(refreshError?.response?.status);
        if (refreshStatus === 401 || refreshStatus === 403) {
          TokenManager.clearToken("user");
          try { localStorage.removeItem("melachow_user_cache"); } catch {}
          if (hadToken && !reqUrl.includes("/user/auth/profile") && typeof window !== "undefined") {
            window.dispatchEvent(new Event("user:unauthorized"));
          }
        }
        return Promise.reject(refreshError);
      }
    }
  );
  return instance;
}

const mobileAxios = configure(create({ baseURL: origin, timeout: 25000 }));
mobileAxios.create = (config = {}) => configure(create({
  timeout: 25000,
  ...config,
  baseURL: config.baseURL ? resolveApiUrl(config.baseURL, origin) : origin,
}));
export default mobileAxios;
