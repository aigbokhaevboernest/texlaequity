import Hero from "@/components/Hero";
import LiveStats from "@/components/LiveStats";
import Vision from "@/components/Vision";
import TeslaInventory from "@/components/TeslaInventory";
import InvestmentPlans from "@/components/InvestmentPlans";
import About from "@/components/About";
import Services from "@/components/Services";
import Leaderboard from "@/components/Leaderboard";
import CTASection from "@/components/CTASection";
import Footer from "@/components/Footer";
import CybercabPromoSection from "@/components/CybercabPromoSection";
import TeslaOffersSlider from "@/components/TeslaOffersSlider";
import { LiveEarningsPopup } from "@/components/LiveEarningsPopup";

const Index = () => {
  return (
    <>
      <main>
        <Hero />
        <TeslaOffersSlider />
        <LiveStats />
        <Vision />
        <CybercabPromoSection />
        <TeslaInventory />
        <InvestmentPlans />
        <Leaderboard />
        <About />
        <Services />
        <CTASection />
      </main>
      <Footer />
      <LiveEarningsPopup />
    </>
  );
};

export default Index;
