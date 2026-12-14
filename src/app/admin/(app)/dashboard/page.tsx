import type { Metadata } from "next";
import { DashboardClient } from "./dashboard-client";

export const metadata: Metadata = {
  title: "Dashboard · Nexuses",
  description: "Overview of projects, files, and storage.",
};

export default function AdminDashboardPage() {
  return <DashboardClient />;
}
