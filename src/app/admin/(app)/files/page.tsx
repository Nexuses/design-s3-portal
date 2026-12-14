import type { Metadata } from "next";
import { FilesHubClient } from "./files-hub-client";

export const metadata: Metadata = {
  title: "File Management · Nexuses",
  description: "Browse and manage project folders and files.",
};

export default function FilesHubPage() {
  return <FilesHubClient />;
}
