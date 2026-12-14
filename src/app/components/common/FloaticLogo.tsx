import { Layers } from "lucide-react";

/**
 * The Floatic mark: the same Layers icon + lowercase wordmark used at the top-left of /landing/floatic.
 * Uses currentColor, so it follows whichever theme is active.
 */
export function FloaticMark({ className = "h-5 w-5" }: { className?: string }) {
  return <Layers aria-hidden="true" className={className} />;
}

export function FloaticWordmark({ className = "", iconClassName = "h-5 w-5" }: { className?: string; iconClassName?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-bold tracking-[-0.03em] ${className}`} aria-label="Floatic">
      <FloaticMark className={iconClassName} />
      <span aria-hidden="true">floatic.</span>
    </span>
  );
}
