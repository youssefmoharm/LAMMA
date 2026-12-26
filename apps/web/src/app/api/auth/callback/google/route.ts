import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth";

/** Google returns here with a one-time code. The library's other addresses stay closed. */
export const GET = (request: NextRequest) => auth.handler(request);
