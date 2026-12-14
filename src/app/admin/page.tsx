import { redirect } from "next/navigation";

type AdminLoginRedirectProps = {
  searchParams: Promise<{ next?: string }>;
};

export default async function AdminLoginRedirect({
  searchParams,
}: AdminLoginRedirectProps) {
  const params = await searchParams;
  const next = params.next ? `?next=${encodeURIComponent(params.next)}` : "";
  redirect(`/login${next}`);
}
