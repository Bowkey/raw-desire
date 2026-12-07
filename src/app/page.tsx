import { cacheLife } from "next/cache";
import { LandingPage } from "@/components/LandingPage";

async function getCurrentYear() {
  "use cache";
  cacheLife("days");
  return new Date().getFullYear();
}

export default async function Home() {
  const currentYear = await getCurrentYear();
  return <LandingPage currentYear={currentYear} />;
}
