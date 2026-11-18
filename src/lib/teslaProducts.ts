// src/lib/teslaProducts.ts
// One place to edit products. Used by the home slider AND the detail page.
//
// Images: put your photos in  public/tesla/  using the file names below.
// If an image is missing, the slider falls back to the old gradient + icon,
// and missing gallery images are simply hidden.
import { Bot, Sun, BatteryCharging, Warehouse, MapPin, ShoppingBag, Car } from "lucide-react";
import type { ComponentType } from "react";

export const SUPPORT_EMAIL = "support@teslagrowthequity.com";

export type Product = {
  id: string;
  title: string;
  blurb: string; // short line shown on the slider card
  description: string; // paragraph shown on the detail page
  highlights: string[];
  image: string; // main image (slider + detail hero)
  gallery?: string[]; // extra images on the detail page
  cta: string; // button label, e.g. "Order Powerwall"
  icon: ComponentType<{ className?: string }>; // fallback if the image is missing
};

export const PRODUCTS: Product[] = [
  {
    id: "optimus",
    title: "Optimus",
    blurb: "Humanoid robot",
    description:
      "Optimus is Tesla's general-purpose humanoid robot, designed to take on unsafe, repetitive and boring tasks so people can focus on more meaningful work.",
    highlights: [
      "Built for general-purpose, everyday tasks",
      "Powered by Tesla's AI and autonomy technology",
      "Designed to be produced at scale",
    ],
    image: "/tesla/optimus.jpg",
    gallery: ["/tesla/optimus-2.jpg", "/tesla/optimus-3.jpg"],
    cta: "Enquire about Optimus",
    icon: Bot,
  },
  {
    id: "roadster",
    title: "Roadster",
    blurb: "Quickest car ever",
    description:
      "The next-generation Tesla Roadster, shown at its 2026 unveil and billed as the quickest car ever made. Our team can help with reservations and order questions.",
    highlights: [
      "Tesla's flagship performance car",
      "Billed as the quickest car ever made",
      "Reservation and order help from our support team",
    ],
    image: "/tesla/roadster-2026.jpg",
    gallery: ["/tesla/roadster-2.jpg", "/tesla/roadster-3.jpg"],
    cta: "Reserve your Roadster",
    icon: Car,
  },
  {
    id: "solar",
    title: "Solar",
    blurb: "Power your home",
    description:
      "Tesla Solar turns your roof into a clean power source for your home, and pairs with Powerwall to store the energy you generate.",
    highlights: [
      "Solar panels and Solar Roof options",
      "Pairs with Powerwall for storage and backup",
      "Monitor production in the Tesla app",
    ],
    image: "/tesla/solar.jpg",
    gallery: ["/tesla/solar-2.jpg", "/tesla/solar-3.jpg"],
    cta: "Get a solar quote",
    icon: Sun,
  },
  {
    id: "powerwall",
    title: "Powerwall",
    blurb: "Home battery",
    description:
      "Powerwall is a home battery that stores energy from solar or the grid and keeps your essentials running when the power goes out.",
    highlights: [
      "Backup power during outages",
      "Stores solar energy for use at night",
      "Monitored and controlled from the Tesla app",
      "Add more units for extra capacity",
    ],
    image: "/tesla/powerwall.jpg",
    gallery: ["/tesla/powerwall-2.jpg", "/tesla/powerwall-3.jpg"],
    cta: "Order Powerwall",
    icon: BatteryCharging,
  },
  {
    id: "megapack",
    title: "Megapack",
    blurb: "Utility storage",
    description:
      "Megapack is Tesla's utility-scale battery for grids, businesses and large sites, storing renewable energy and keeping supply stable.",
    highlights: [
      "Utility-scale energy storage",
      "Helps stabilise the grid and store renewable energy",
      "Delivered pre-assembled for faster deployment",
    ],
    image: "/tesla/megapack.jpg",
    gallery: ["/tesla/megapack-2.jpg", "/tesla/megapack-3.jpg"],
    cta: "Request a quote",
    icon: Warehouse,
  },
  {
    id: "charging",
    title: "Charging",
    blurb: "Find Superchargers",
    description:
      "Tesla's Supercharger network is built for fast charging on the road, so long trips stay simple.",
    highlights: [
      "Fast charging for road trips",
      "Stations shown in the Tesla app and in-car navigation",
      "Charging billed to your Tesla account",
    ],
    image: "/tesla/supercharger.jpg",
    gallery: ["/tesla/supercharger-2.jpg", "/tesla/supercharger-3.jpg"],
    cta: "Ask about charging",
    icon: MapPin,
  },
  {
    id: "accessories",
    title: "Accessories",
    blurb: "Order gear",
    description:
      "Tesla gear, apparel and vehicle accessories. Tell our team what you're looking for and we'll help you order it.",
    highlights: [
      "Vehicle accessories and Tesla gear",
      "Order help from our support team",
    ],
    image: "/tesla/accessories.jpg",
    gallery: ["/tesla/accessories-2.jpg", "/tesla/accessories-3.jpg"],
    cta: "Order accessories",
    icon: ShoppingBag,
  },
];

export const getProduct = (id?: string) => PRODUCTS.find((p) => p.id === id);

export const mailtoFor = (p: Product) => {
  const subject = encodeURIComponent(`${p.cta}: ${p.title}`);
  const body = encodeURIComponent(
    `Hello,\n\nI'm interested in: ${p.title}.\n\nName:\nPhone:\nMessage:\n`
  );
  return `mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`;
};
