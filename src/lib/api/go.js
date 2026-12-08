import axios from "axios";
import { TokenManager } from "../../app/lib/auth-token";

const attachUserToken = (config) => {
  if (typeof window !== "undefined") {
    try {
      const token = TokenManager.getToken("user");
      if (token) config.headers.Authorization = `Bearer ${token}`;
    } catch {}
  }
  return config;
};

const client = axios.create({ baseURL: "/api/go", withCredentials: true, timeout: 20000, headers: { "Content-Type": "application/json" } });
client.interceptors.request.use(attachUserToken);

const rootClient = axios.create({ baseURL: "/api", withCredentials: true, timeout: 20000, headers: { "Content-Type": "application/json" } });
rootClient.interceptors.request.use(attachUserToken);

const unwrap = async (request) => (await request).data;

export const goApi = {
  myAddresses: () => unwrap(rootClient.get("/user/auth/my-address")),
  saveAddress: (payload) => unwrap(rootClient.post("/user/auth/address", payload)),
  myWallet: () => unwrap(rootClient.get("/wallet/balance")).catch(() => null),
  verifyUnifiedPayment: (reference) => unwrap(client.post(`/payments/${encodeURIComponent(reference)}/verify`)),
  categories: () => unwrap(client.get("/shop/categories")),
  markets: (params = {}) => unwrap(client.get("/shop/markets", { params })),
  products: (params = {}) => unwrap(client.get("/shop/products", { params })),
  quoteShopOrder: (payload) => unwrap(client.post("/shop/quote", payload)),
  createShopOrder: (payload) => unwrap(client.post("/shop/orders", payload)),
  initializeShopPayment: (orderId, payload = {}) => unwrap(client.post(`/shop/orders/${encodeURIComponent(orderId)}/payment`, payload)),
  verifyShopOrderPayment: (orderId) => unwrap(client.post(`/shop/orders/${encodeURIComponent(orderId)}/verify-payment`)),
  verifyShopPayment: (reference) => unwrap(client.post(`/shop/payments/${encodeURIComponent(reference)}/verify`)),
  shopOrders: () => unwrap(client.get("/shop/orders")),
  shopOrder: (id) => unwrap(client.get(`/shop/orders/${encodeURIComponent(id)}`)),
  shopDeliveryCode: (id) => unwrap(client.post(`/shop/orders/${encodeURIComponent(id)}/delivery-code`)),
  cancelShopOrder: (id) => unwrap(client.post(`/shop/orders/${encodeURIComponent(id)}/cancel`)),
  respondApproval: (id, decision) => unwrap(client.post(`/shop/approvals/${encodeURIComponent(id)}/respond`, { decision })),
  sendPolicy: () => unwrap(client.get("/send/policy")),
  quoteSend: (payload) => unwrap(client.post("/send/quote", payload)),
  createSendOrder: (payload) => unwrap(client.post("/send/orders", payload)),
  initializeSendPayment: (orderId, payload = {}) => unwrap(client.post(`/send/orders/${encodeURIComponent(orderId)}/payment`, payload)),
  verifySendOrderPayment: (orderId) => unwrap(client.post(`/send/orders/${encodeURIComponent(orderId)}/verify-payment`)),
  verifySendPayment: (reference) => unwrap(client.post(`/send/payments/${encodeURIComponent(reference)}/verify`)),
  sendOrders: () => unwrap(client.get("/send/orders")),
  sendOrder: (id) => unwrap(client.get(`/send/orders/${encodeURIComponent(id)}`)),
  sendPickupCode: (id) => unwrap(client.post(`/send/orders/${encodeURIComponent(id)}/pickup-code`)),
  sendDeliveryCode: (id) => unwrap(client.post(`/send/orders/${encodeURIComponent(id)}/delivery-code`)),
  cancelSendOrder: (id) => unwrap(client.post(`/send/orders/${encodeURIComponent(id)}/cancel`)),
};
