// Rendered in the exported HTML before the mobile React bundle hydrates.
// Keep this matched to the native #EA580C Android launch surface so cold boots
// never flash a white screen between the native splash and first React paint.
export default function StartupFallback() {
  return (
    <div
      className="fixed inset-0 bg-[#EA580C]"
      role="status"
      aria-label="Loading MelaChow"
    />
  );
}
