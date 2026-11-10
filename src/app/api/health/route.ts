import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json(
    {
      success: true,
      data: {
        status: "ok",
        service: "inkspace",
        timestamp: new Date().toISOString(),
      },
    },
    { status: 200 },
  );
}
