// src/components/TeslaOffersSlider.tsx
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Zap, ArrowRight, LayoutGrid, ChevronUp } from "lucide-react";
import { PRODUCTS } from "@/lib/teslaProducts";
import { ProductImage } from "@/components/ProductImage";

const SPEED = 28; // pixels per second — raise for faster scrolling

type Product = (typeof PRODUCTS)[number];

function ProductCard({
  p,
  hidden = false,
  fluid = false,
}: {
  p: Product;
  hidden?: boolean; // duplicate copy in the slider (hidden from a11y tree)
  fluid?: boolean; // grid mode: card fills its cell
}) {
  return (
    <Link
      to={`/explore/${p.id}`}
      aria-hidden={hidden}
      tabIndex={hidden ? -1 : undefined}
      className={`group relative overflow-hidden rounded-xl border border-border bg-card transition-shadow hover:shadow-md ${
        fluid ? "w-full" : "w-[170px] shrink-0"
      }`}
    >
      <div className="relative h-[110px] overflow-hidden bg-slate-900">
        <ProductImage
          src={p.image}
          alt={hidden ? "" : p.title}
          Icon={p.icon}
          className="transition-transform duration-500 group-hover:scale-105"
        />
      </div>
      <div className="p-2.5">
        <p className="truncate text-[13px] font-semibold leading-tight">{p.title}</p>
        <p className="truncate text-[11px] text-muted-foreground">{p.blurb}</p>
        <span className="mt-1.5 inline-flex items-center gap-0.5 text-[11px] font-semibold text-blue-600">
          View{" "}
          <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}

export default function TeslaOffersSlider() {
  const [expanded, setExpanded] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(false);
  const resumeTimer = useRef<number | undefined>(undefined);

  const pause = () => {
    window.clearTimeout(resumeTimer.current);
    pausedRef.current = true;
  };
  const resume = (delay = 1500) => {
    window.clearTimeout(resumeTimer.current);
    resumeTimer.current = window.setTimeout(() => {
      pausedRef.current = false;
    }, delay);
  };

  // Auto-scroll: the list is rendered twice, so when we pass the first copy
  // we jump back by exactly one copy's width and the loop looks seamless.
  // Re-runs when switching back from grid view (track remounts).
  useEffect(() => {
    if (expanded) return;
    const el = trackRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    pausedRef.current = false;
    let raf = 0;
    let pos = el.scrollLeft;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      const half = el.scrollWidth / 2;

      if (pausedRef.current) {
        pos = el.scrollLeft; // follow the user's own scrolling
      } else if (half > el.clientWidth) {
        pos += (SPEED * dt) / 1000;
        if (pos >= half) pos -= half;
        el.scrollLeft = pos;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(resumeTimer.current);
    };
  }, [expanded]);

  return (
    <section aria-label="Tesla products" className="bg-background py-4">
      <div className="mx-auto max-w-6xl px-4">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Zap className="h-3.5 w-3.5" /> Explore Tesla
          </div>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-blue-600 transition-colors hover:bg-accent"
          >
            {expanded ? (
              <>
                Show less <ChevronUp className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                View all <LayoutGrid className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>

        {expanded ? (
          <div className="grid grid-cols-2 gap-3 pb-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {PRODUCTS.map((p) => (
              <ProductCard key={p.id} p={p} fluid />
            ))}
          </div>
        ) : (
          <div
            ref={trackRef}
            onMouseEnter={pause}
            onMouseLeave={() => resume(500)}
            onTouchStart={pause}
            onTouchEnd={() => resume(2000)}
            onWheel={() => {
              pause();
              resume(2000);
            }}
            onFocus={pause}
            onBlur={() => resume(500)}
            className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {[0, 1].map((copy) =>
              PRODUCTS.map((p) => (
                <ProductCard key={`${copy}-${p.id}`} p={p} hidden={copy === 1} />
              ))
            )}
          </div>
        )}
      </div>
    </section>
  );
}
