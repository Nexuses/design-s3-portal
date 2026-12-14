import type { Metadata } from "next";
import { ProjectsClient } from "./projects-client";

export const metadata: Metadata = {
  title: "Projects · Nexuses",
  description: "Manage projects, logos, storage, and sharing links.",
};

export default function ProjectsPage() {
  return <ProjectsClient />;
}
