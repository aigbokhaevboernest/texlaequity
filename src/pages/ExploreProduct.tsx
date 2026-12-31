// src/pages/ExploreProduct.tsx
import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Check, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductImage } from "@/components/ProductImage";
import { getProduct, mailtoFor, SUPPORT_EMAIL } from "@/lib/teslaProducts";

export default function ExploreProduct() {
  const { id } = useParams<{ id: string }>();
  const product = getProduct(id);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);

  if (!product) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-6 text-center">
        <p className="text-lg font-semibold">We couldn't find that product.</p>
        <Button asChild>
          <Link to="/explore">Back to all products</Link>
        </Button>
      </div>
    );
  }

  const Icon = product.icon;

  return (
    <div className="min-h-screen bg-background pb-28">
      <div className="mx-auto max-w-2xl px-4 pt-6">
        <Link
          to="/explore"
          className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>

        <div className="aspect-[16/10] overflow-hidden rounded-2xl bg-slate-900">
          <ProductImage src={product.image} alt={product.title} Icon={Icon} />
        </div>

        <h1 className="mt-5 font-display text-3xl font-bold">{product.title}</h1>
        <p className="mt-1 text-sm font-medium text-muted-foreground">{product.blurb}</p>
        <p className="mt-4 text-[15px] leading-relaxed">{product.description}</p>

        <ul className="mt-5 space-y-2.5">
          {product.highlights.map((h) => (
            <li key={h} className="flex items-start gap-2.5 text-sm">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              <span>{h}</span>
            </li>
          ))}
        </ul>

        {product.gallery && product.gallery.length > 0 && (
          <div className="mt-6 grid grid-cols-2 gap-3">
            {product.gallery.map((src) => (
              <div key={src} className="aspect-[4/3] overflow-hidden rounded-xl bg-slate-900 empty:hidden">
                <ProductImage src={src} alt={product.title} Icon={Icon} fallback="hide" />
              </div>
            ))}
          </div>
        )}

        <p className="mt-6 text-xs text-muted-foreground">
          Tapping the button opens an email to {SUPPORT_EMAIL}. Our team will reply with next steps.
        </p>
      </div>

      {/* Sticky action bar */}
      <div className="fixed inset-x-0 bottom-0 border-t border-border bg-background/95 p-4 backdrop-blur">
        <div className="mx-auto max-w-2xl">
          <Button asChild className="w-full shadow-elegant" size="lg">
            <a href={mailtoFor(product)}>
              <Mail className="mr-2 h-4 w-4" />
              {product.cta}
            </a>
          </Button>
        </div>
      </div>
    </div>
  );
}
