import type { Metadata } from "next";
import { LoginPageView } from "@/components/admin/login-page";

export const metadata: Metadata = {
  title: "Admin Login · Nexuses",
  description: "Sign in to manage project assets and shared folders.",
};

type LoginPageProps = {
  searchParams: Promise<{ next?: string }>;
};

export default function LoginPage({ searchParams }: LoginPageProps) {
  return <LoginPageView searchParams={searchParams} />;
}
