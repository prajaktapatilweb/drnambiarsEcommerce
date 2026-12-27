import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { getUploadsDir } from "@/lib/image-upload";

const uuidWebpRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/i;

interface RouteParams {
  params: Promise<{ filename: string }>;
}

/**
 * Serves locally uploaded UUID WebP images safely for development.
 * In production, Nginx serves /uploads/ directly as read-only static media with nosniff.
 */
export async function GET(_req: NextRequest, { params }: RouteParams) {
  const { filename } = await params;
  if (!uuidWebpRegex.test(filename)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  try {
    const filePath = path.join(getUploadsDir(), filename);
    const data = await readFile(filePath);
    return new NextResponse(data, {
      status: 200,
      headers: {
        "Content-Type": "image/webp",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
}
