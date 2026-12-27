import { NextResponse } from "next/server";
import { getPublicCategories } from "@/lib/catalog";

export async function GET() {
  const categories = await getPublicCategories();
  return NextResponse.json(
    { data: categories },
    { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } }
  );
}
