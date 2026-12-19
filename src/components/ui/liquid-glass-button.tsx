// Bouton « verre liquide » premium (d'après designali-in/liquid-glass-button sur 21st.dev),
// adapté à Globly : texte blanc, coins ronds partout, filtre SVG partagé par toute la page.
import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const liquidButtonVariants = cva(
  "relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium text-white outline-none transition duration-300 hover:scale-[1.03] active:scale-[0.98] focus-visible:ring-[3px] focus-visible:ring-white/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      tone: {
        clear: "",
        brand: "bg-primary/25",
      },
      size: {
        sm: "h-10 px-5 text-sm",
        md: "h-12 px-7 text-[15px]",
        lg: "h-14 px-10 text-base",
        icon: "size-12",
      },
    },
    defaultVariants: { tone: "clear", size: "md" },
  },
);

export interface LiquidButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof liquidButtonVariants> {
  asChild?: boolean;
}

export const LiquidButton = React.forwardRef<HTMLButtonElement, LiquidButtonProps>(
  ({ className, tone, size, asChild = false, children, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp ref={ref} data-slot="button" className={cn(liquidButtonVariants({ tone, size }), className)} {...props}>
        {/* Rebord de verre : reflets clairs en haut à gauche et en bas à droite */}
        <span aria-hidden className="liquid-rim pointer-events-none absolute inset-0 z-0 rounded-full" />
        {/* Le fond vu à travers le verre, légèrement déformé */}
        <span aria-hidden className="liquid-lens pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-full" />
        <span className="pointer-events-none relative z-10 inline-flex items-center gap-2">{children}</span>
      </Comp>
    );
  },
);
LiquidButton.displayName = "LiquidButton";

/**
 * Filtres SVG de la déformation, à monter une seule fois (dans App).
 * « globly-glass » pour les boutons, « globly-glass-soft » pour les grandes cartes.
 */
export function LiquidGlassFilters() {
  return (
    <svg aria-hidden width="0" height="0" style={{ position: "absolute" }}>
      <defs>
        <filter id="globly-glass" x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.05 0.05" numOctaves={1} seed={1} result="turbulence" />
          <feGaussianBlur in="turbulence" stdDeviation={2} result="blurredNoise" />
          <feDisplacementMap in="SourceGraphic" in2="blurredNoise" scale={70} xChannelSelector="R" yChannelSelector="B" result="displaced" />
          <feGaussianBlur in="displaced" stdDeviation={4} result="finalBlur" />
          <feComposite in="finalBlur" in2="finalBlur" operator="over" />
        </filter>
        <filter id="globly-glass-soft" x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.012 0.012" numOctaves={1} seed={3} result="turbulence" />
          <feGaussianBlur in="turbulence" stdDeviation={3} result="blurredNoise" />
          <feDisplacementMap in="SourceGraphic" in2="blurredNoise" scale={40} xChannelSelector="R" yChannelSelector="B" result="displaced" />
          <feGaussianBlur in="displaced" stdDeviation={14} result="finalBlur" />
          <feComposite in="finalBlur" in2="finalBlur" operator="over" />
        </filter>
      </defs>
    </svg>
  );
}
