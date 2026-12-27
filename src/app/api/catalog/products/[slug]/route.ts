import { NextResponse, type NextRequest } from "next/server";
import { getPublicProductBySlug } from "@/lib/catalog";

interface RouteParams {
  params: Promise<{ slug: string }>;
}

export async function GET(_req: NextRequest, { params }: RouteParams) {
  const { slug } = await params;
  const product = await getPublicProductBySlug(slug);
  if (!product) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Product not found." } },
      { status: 404 }
    );
  }
  return NextResponse.json(
    { data: product },
    { headers: { "Cache-Control": "public, max-age=30, stale-while-revalidate=120" } }
  );
}
