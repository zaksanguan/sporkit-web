import LandingPage from "@/components/LandingPage";
import ThaiOffer from "@/components/ThaiOffer";
import { landingMetadata } from "@/lib/landingMetadata";

export const metadata = landingMetadata("en");

// Refresh the latest posts about once a minute.
export const revalidate = 60;

export default function Home() {
  return (
    <>
      <ThaiOffer />
      <LandingPage lang="en" />
    </>
  );
}
