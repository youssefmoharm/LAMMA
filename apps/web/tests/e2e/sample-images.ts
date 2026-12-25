import type { Page } from "@playwright/test";

// Flat drawings for the sample catalogue, on a 100 x 125 or 100 x 100 field.
// Obviously not photographs, so nobody can take them for a real product.
const top = "M36 34 50 40 64 34 84 46 77 63 69 59V96H31V59L23 63 16 46Z";
const trousers = "M35 24H65L70 104H54L50 52 46 104H30Z";
const tote = "M24 46H76L82 90H18ZM37 46C37 22 63 22 63 46H58C58 29 42 29 42 46Z";
const shoe = "M12 44C22 50 32 48 38 38L62 56C74 62 88 60 90 72H12Z";
const drawings: Record<string, { path: string; ink: string; paper: string; square?: boolean }> = {
  "linen-dress": { path: "M40 22 50 28 60 22 64 48 78 108H22L36 48Z", ink: "#B9654A", paper: "#EADCCB" },
  "silk-scarf": { path: "M30 24C46 34 54 34 70 24L74 36C60 46 58 50 62 104H44C46 60 40 46 26 36Z", ink: "#7A2E3A", paper: "#E6D3CF" },
  "leather-tote": { path: tote, ink: "#6B4028", paper: "#E8E0D3", square: true },
  "wool-coat": { path: "M36 22 50 32 64 22 82 36 78 84 68 80V110H32V80L22 84 18 36Z", ink: "#3C4450", paper: "#D5D8D6" },
  "boxy-hoodie": { path: `${top}M40 32C40 18 60 18 60 32L50 44Z`, ink: "#38513F", paper: "#D3DACB" },
  "cargo-trousers": { path: trousers, ink: "#6F6A4C", paper: "#E2DFCF" },
  "graphic-tee": { path: top, ink: "#24282B", paper: "#E4E1DA" },
  "denim-jacket": { path: `${top}M49 42H51V96H49Z`, ink: "#3E5A7C", paper: "#D6DEE4" },
  "court-sneaker": { path: `${shoe}M10 75H91V80H10Z`, ink: "#F4F3EF", paper: "#A9B8A4", square: true },
  "running-shoe": { path: `${shoe}M10 75H91V82H10Z`, ink: "#C9502E", paper: "#E9E2D6", square: true },
  "canvas-low-top": { path: `${shoe}M10 75H91V78H10Z`, ink: "#23324A", paper: "#DADFDF", square: true },
  "gym-bag": { path: "M16 48H84V82H16ZM36 48C36 34 64 34 64 48H60C60 39 40 39 40 48Z", ink: "#2C3A36", paper: "#D9DFD5", square: true },
  "camp-shirt": { path: `${top}M50 40 42 34 50 52 58 34Z`, ink: "#D9B45B", paper: "#EFE6D0" },
  "wide-trousers": { path: "M34 24H66L78 106H56L50 56 44 106H22Z", ink: "#C8B79B", paper: "#F0EAE0" },
  "beach-tote": { path: tote, ink: "#C79A4B", paper: "#DCE5E6", square: true },
};

/** Answers the sample catalogue's photo addresses. The straw hat has none, to show the fallback. */
export async function serveSampleImages(page: Page) {
  await page.route("https://images.example/**", (route) => {
    const drawing = drawings[/([^/]+)\.jpg$/.exec(route.request().url())?.[1] ?? ""];
    if (!drawing) return route.fulfill({ status: 404 });
    const height = drawing.square ? 100 : 125;
    return route.fulfill({
      contentType: "image/svg+xml",
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="${8 * 100}" height="${8 * height}" viewBox="0 0 100 ${height}"><path fill="${drawing.paper}" d="M0 0h100v${height}H0z"/><path fill="${drawing.ink}" fill-rule="evenodd" d="${drawing.path}"/></svg>`,
    });
  });
}
