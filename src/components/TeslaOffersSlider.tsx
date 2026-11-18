import { Bot, Zap, Sun, BatteryCharging, Warehouse, MapPin, ShoppingBag, Car, ArrowUpRight } from "lucide-react";
import type { ComponentType } from "react";

type Offer = {
  id: string;
  title: string;
  blurb: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
  image?: string; // optional: drop a URL in later, falls back to gradient + icon
  external?: boolean;
};

// Edit this array to change what shows on the home page.
const OFFERS: Offer[] = [
  { id: "optimus", title: "Optimus", blurb: "Humanoid robot", href: "https://www.tesla.com/optimus", icon: Bot, external: true },
  { id: "roadster", title: "Roadster 2026", blurb: "Quickest car ever", href: "https://www.tesla.com/roadster", icon: Car, external: true },
  { id: "solar", title: "Solar", blurb: "Power your home", href: "https://www.tesla.com/solarpanels", icon: Sun, external: true },
  { id: "powerwall", title: "Powerwall", blurb: "Home battery", href: "https://www.tesla.com/powerwall", icon: BatteryCharging, external: true },
  { id: "megapack", title: "Megapack", blurb: "Utility storage", href: "https://www.tesla.com/megapack", icon: Warehouse, external: true },
  { id: "charging", title: "Charging near you", blurb: "Find Superchargers", href: "https://www.tesla.com/findus/list/superchargers", icon: MapPin, external: true },
  { id: "accessories", title: "Accessories", blurb: "Order gear", href: "https://shop.tesla.com", icon: ShoppingBag, external: true },
];

export default function TeslaOffersSlider() {
  return (
    <section aria-label="Tesla products" className="bg-background py-4">
      <div className="mx-auto max-w-6xl px-4">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <Zap className="h-3.5 w-3.5" /> Explore Tesla
        </div>
        <div
          className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {OFFERS.map((o) => {
            const Icon = o.icon;
            return (
              <a
                key={o.id}
                href={o.href}
                target={o.external ? "_blank" : undefined}
                rel={o.external ? "noopener noreferrer" : undefined}
                className="group relative w-[150px] shrink-0 snap-start overflow-hidden rounded-xl border border-border bg-card transition-shadow hover:shadow-md"
              >
                <div className="relative flex h-[84px] items-center justify-center bg-gradient-to-br from-slate-800 to-slate-950">
                  {o.image ? (
                    <img src={o.image} alt={o.title} loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <Icon className="h-8 w-8 text-white/90" />
                  )}
                </div>
                <div className="p-2.5">
                  <p className="truncate text-[13px] font-semibold leading-tight">{o.title}</p>
                  <p className="truncate text-[11px] text-muted-foreground">{o.blurb}</p>
                  <span className="mt-1.5 inline-flex items-center gap-0.5 text-[11px] font-semibold text-blue-600">
                    View <ArrowUpRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </span>
                </div>
              </a>
            );
          })}
        </div>
      </div>
    </section>
  );
}
