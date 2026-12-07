import { Browser } from "@capacitor/browser";
import { pendingPaymentKey } from "./payment-state.mjs";

export { pendingPaymentKey } from "./payment-state.mjs";

export async function openPayment(response, kind) {
  const url = new URL(response.authorization_url);
  if (url.protocol !== "https:") throw new Error("Payment requires a secure HTTPS URL.");
  const rawReference =
    response.reference ||
    response.paymentReference ||
    response.order?.paymentReference ||
    response.data?.reference;
  if (!rawReference) {
    throw new Error("The payment response did not include a reference. Please contact support before retrying.");
  }

  const path = kind === "wallet" ? "/profile/wallet/verify" : "/verify-payment";
  const reference = String(rawReference);
  localStorage.setItem(pendingPaymentKey, JSON.stringify({
    kind,
    reference,
    path: path + "?reference=" + encodeURIComponent(reference),
    createdAt: Date.now(),
  }));
  await Browser.open({ url: url.href, presentationStyle: "fullscreen" });
}
