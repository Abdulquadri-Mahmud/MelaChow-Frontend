// Shared Nigerian mobile phone sanitizer & validator
// Accepts local 11-digit format (070, 071, 080, 081, 090, 091 + 8 digits)
// and international +234 / 234 + 10 digits, normalizing cleanly to 0XXXXXXXXXX.

const NG_LOCAL_REGEX = /^0[789][01]\d{8}$/;
const NG_PREFIX_PARTIAL = /^(0|0[789]|0[789][01]\d{0,8})$/;

/**
 * Normalizes a Nigerian phone string (+234..., 234..., or 0...) to 11-digit local 0XXXXXXXXXX.
 */
export function normalizeNigerianPhone(raw = "") {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.startsWith("234") && digits.length === 13) {
    return `0${digits.slice(3)}`;
  }
  if (digits.startsWith("2340") && digits.length === 14) {
    return digits.slice(3);
  }
  if (/^[789][01]\d{8}$/.test(digits)) {
    return `0${digits}`;
  }
  return digits;
}

/**
 * Sanitizes live user typing/pasting into a clean 11-digit Nigerian mobile number.
 * Automatically converts pasted +234 / 234 numbers into 0XXXXXXXXXX and caps at 11 digits.
 */
export function sanitizeNigerianPhoneInput(raw = "") {
  const trimmed = String(raw || "").trim();
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return "";

  // Handle pasted or typed +234 / 234 numbers
  if (digits.startsWith("234")) {
    const rest = digits.slice(3).replace(/^0/, "");
    return `0${rest}`.slice(0, 11);
  }

  // If user starts typing 7, 8, or 9 directly (e.g. pasted 8031234567), auto-prepend 0 when 10 digits
  if (/^[789]/.test(digits) && digits.length === 10) {
    return `0${digits}`;
  }

  return digits.slice(0, 11);
}

/**
 * Validates a Nigerian mobile number and returns rich live UX feedback.
 */
export function validateNigerianPhone(raw = "") {
  const normalized = normalizeNigerianPhone(raw);
  if (!normalized) {
    return { valid: false, normalized: "", digitCount: 0, error: "" };
  }
  if (NG_LOCAL_REGEX.test(normalized)) {
    return { valid: true, normalized, digitCount: 11, error: "" };
  }
  if (normalized.length >= 3 && !NG_PREFIX_PARTIAL.test(normalized)) {
    return {
      valid: false,
      normalized,
      digitCount: normalized.length,
      error: "Start with 070, 080, 081, 090, or 091",
    };
  }
  if (normalized.length > 0 && !normalized.startsWith("0")) {
    return {
      valid: false,
      normalized,
      digitCount: normalized.length,
      error: "Start with 0 (e.g. 08012345678)",
    };
  }
  return {
    valid: false,
    normalized,
    digitCount: normalized.length,
    error: normalized.length < 11 ? `Enter ${11 - normalized.length} more digit${11 - normalized.length === 1 ? "" : "s"}` : "Invalid Nigerian phone number",
  };
}
