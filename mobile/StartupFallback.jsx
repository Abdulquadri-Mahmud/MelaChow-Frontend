// Rendered in the exported HTML before the mobile React bundle hydrates.
// Keep this neutral (never splash artwork) so deep links like Paystack
// /verify-payment returns never flash the startup splash screen.
// Cold-start splash is handled natively by Android SplashScreen + RootPage.
export default function StartupFallback() {
  return (
    <div
      className="fixed inset-0 bg-white dark:bg-zinc-950"
      role="status"
      aria-label="Loading MelaChow"
    />
  );
}
