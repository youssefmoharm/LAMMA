export type SendResult = "sent" | "copied" | "failed";

/**
 * Opens the device's own share sheet, or copies the link where there is none.
 * `link` is a page of LAMMA's, language included, or a store's own address.
 */
export async function sendLink(link: string, title: string): Promise<SendResult> {
  const url = new URL(link, window.location.origin).toString();
  if (navigator.share) {
    try {
      await navigator.share({ title, url });
      return "sent";
    } catch (error) {
      // Closing the sheet is a choice, not a failure.
      if (error instanceof DOMException && error.name === "AbortError") return "sent";
    }
  }
  return navigator.clipboard.writeText(url).then(() => "copied", () => "failed");
}
