import type { Metadata } from "next";
import { HomeView } from "@/features/dashboards/home-view";

export const metadata: Metadata = { title: "For you" };

export default function HomePage() {
  return <HomeView />;
}
