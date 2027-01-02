import LandingPage from "@/components/LandingPage";
import { landingMetadata } from "@/lib/landingMetadata";

export const metadata = landingMetadata("th");

// Refresh the latest posts about once a minute.
export const revalidate = 60;

export default function ThaiHome() {
  return <LandingPage lang="th" />;
}
