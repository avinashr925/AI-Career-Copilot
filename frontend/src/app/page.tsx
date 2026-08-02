import { Navbar } from "@/components/Landing/Navbar";
import { Hero } from "@/components/Landing/Hero";
import { Features } from "@/components/Landing/Features";
import { HowItWorks } from "@/components/Landing/HowItWorks";
import { Testimonials } from "@/components/Landing/Testimonials";
import { Pricing } from "@/components/Landing/Pricing";
import { FAQ } from "@/components/Landing/FAQ";
import { Footer } from "@/components/Landing/Footer";

export default function Home() {
  return (
    <div className="w-full min-h-screen bg-[#0b0f19]">
      <Navbar />
      <main>
        <Hero />
        <Features />
        <HowItWorks />
        <Testimonials />
        <Pricing />
        <FAQ />
      </main>
      <Footer />
    </div>
  );
}
