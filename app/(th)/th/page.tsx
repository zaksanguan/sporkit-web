import LandingPage from "@/components/LandingPage";

// Refresh the latest posts about once a minute.
export const revalidate = 60;

export default function ThaiHome() {
  return <LandingPage lang="th" />;
}
