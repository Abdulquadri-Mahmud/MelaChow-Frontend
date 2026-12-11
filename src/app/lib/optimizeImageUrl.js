/**
 * Inserts Cloudinary auto-format, auto-quality, and responsive width transforms
 * so mobile clients on 3G/4G download ~20-60KB thumbnails instead of multi-MB originals.
 */
export function optimizeImageUrl(url, { width = 480, quality = "auto" } = {}) {
  if (!url || typeof url !== "string") return url;
  if (!url.includes("res.cloudinary.com/") || !url.includes("/upload/")) return url;
  if (/\/upload\/[^/]*(?:f_auto|w_\d+|q_auto)/.test(url)) return url;
  return url.replace("/upload/", `/upload/f_auto,q_${quality},w_${width},c_limit/`);
}
