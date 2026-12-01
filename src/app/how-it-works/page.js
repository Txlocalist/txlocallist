import { Footer, Navbar } from "@/components";
import HowItWorksContent from "./HowItWorksContent";

export const metadata = {
  title: "How It Works | TX Localist",
  description: "See how locals browse TX Localist and how business owners get listed.",
};

export default function HowItWorksPage() {
  return <>
    <Navbar activeHref="/how-it-works" />
    <HowItWorksContent />
    <Footer compact />
  </>;
}
