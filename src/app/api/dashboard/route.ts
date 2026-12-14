import { NextResponse } from "next/server";
import { getDashboardData } from "@/lib/projects";
import { requestOrigin, requireAdmin } from "@/lib/require-auth";

export async function GET(request: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const data = await getDashboardData(requestOrigin(request));
    return NextResponse.json(data);
  } catch (err) {
    console.error("Dashboard fetch failed:", err);
    return NextResponse.json(
      { error: "Unable to load dashboard." },
      { status: 500 },
    );
  }
}
