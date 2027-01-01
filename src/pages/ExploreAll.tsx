// src/pages/ExploreAll.tsx
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Zap } from "lucide-react";
import { PRODUCTS } from "@/lib/teslaProducts";
import { useAuth } from "@/hooks/useAuth";
import { ProductImage } from "@/components/ProductImage";

export default function ExploreAll() {
  // Signed-in users go back to their products page; visitors to the homepage.
  const { user } = useAuth();
  return (
    <div className="mx-auto max-w-6xl px-4 pb-28 pt-8 md:pb-12 md:pt-12">
      <Link
        to={user ? "/dashboard/cars" : "/"}
        className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Back
      </Link>

      <div className="mb-6 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        <Zap className="h-3.5 w-3.5" /> Explore Tesla
      </div>
      <h1 className="mb-8 text-2xl font-semibold tracking-tight md:text-3xl">
        All products
      </h1>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {PRODUCTS.map((p) => (
          <Link
            key={p.id}
            to={`/explore/${p.id}`}
            className="group overflow-hidden rounded-xl border border-border bg-card transition-shadow hover:shadow-md"
          >
            <div className="relative h-[130px] overflow-hidden bg-slate-900 md:h-[160px]">
              <ProductImage
                src={p.image}
                alt={p.title}
                Icon={p.icon}
                className="transition-transform duration-500 group-hover:scale-105"
              />
            </div>
            <div className="p-3">
              <p className="truncate text-sm font-semibold leading-tight">{p.title}</p>
              <p className="truncate text-xs text-muted-foreground">{p.blurb}</p>
              <span className="mt-2 inline-flex items-center gap-0.5 text-xs font-semibold text-blue-600">
                View{" "}
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
