const version = "2026-08-25";
const spec = `https://ucp.dev/${version}`;

/** What LAMMA asks of a store that speaks the Universal Commerce Protocol: to search its catalogue, and nothing else. */
export function GET() {
  return Response.json({
    ucp: {
      version,
      services: {
        "dev.ucp.shopping": [{ version, spec: `${spec}/specification/overview`, transport: "mcp", schema: `${spec}/services/shopping/mcp.openrpc.json` }],
      },
      capabilities: {
        "dev.ucp.shopping.catalog.search": [{ version, schema: `${spec}/schemas/shopping/catalog_search.json` }],
        "dev.ucp.shopping.catalog.lookup": [{ version, schema: `${spec}/schemas/shopping/catalog_lookup.json` }],
        "dev.shopify.catalog": [{
          version,
          schema: `https://shopify.dev/ucp/schemas/${version}/shopify_catalog.json`,
          extends: ["dev.ucp.shopping.catalog.search", "dev.ucp.shopping.catalog.lookup"],
        }],
      },
      payment_handlers: {},
    },
  }, { headers: { "Cache-Control": "public, max-age=3600" } });
}
