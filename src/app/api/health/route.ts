import { NextResponse } from "next/server";
import { pingDatabase } from "@/lib/db";
import { pingValkey } from "@/lib/valkey";

export const dynamic = "force-dynamic";

interface ServiceCheck {
  status: "up" | "down";
  latencyMs: number;
}

async function checkService(fn: () => Promise<boolean>): Promise<ServiceCheck> {
  const start = Date.now();
  try {
    const ok = await fn();
    return {
      status: ok ? "up" : "down",
      latencyMs: Date.now() - start,
    };
  } catch {
    return {
      status: "down",
      latencyMs: Date.now() - start,
    };
  }
}

export async function GET() {
  const [mongodb, valkey] = await Promise.all([
    checkService(pingDatabase),
    checkService(pingValkey),
  ]);

  const healthy = mongodb.status === "up" && valkey.status === "up";

  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      services: {
        mongodb,
        valkey,
      },
    },
    {
      status: healthy ? 200 : 503,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
