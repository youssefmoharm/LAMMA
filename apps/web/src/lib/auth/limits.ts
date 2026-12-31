import "server-only";
import { forget, hour, limit, minute, network, take } from "@/lib/limits";

// Many people share one address on a phone network, so those limits are wide.
const guesses = async (email: string) => [
  limit(10, 15 * minute, "guess", email, await network()),
  limit(100, hour, "guess", email),
];

/** Before checking a password. */
export async function mayGuess(email: string): Promise<boolean> {
  return take([...(await guesses(email)), limit(300, 15 * minute, "guesses", await network())]);
}

/** After a correct password. */
export async function forgetGuesses(email: string): Promise<void> {
  await forget(await guesses(email));
}

/** Before anything that sends an email, whether or not the address has an account. */
export async function mayEmail(email: string): Promise<boolean> {
  return take([limit(5, hour, "email", email), limit(60, hour, "emails", await network())]);
}
