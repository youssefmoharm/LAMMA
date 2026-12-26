import { publicKeys } from "@/lib/stores/identity";

/** The public half of the key that signs LAMMA's requests to stores. */
export function GET() {
  return new Response(JSON.stringify(publicKeys), {
    headers: { "Content-Type": "application/http-message-signatures-directory+json", "Cache-Control": "public, max-age=3600" },
  });
}
