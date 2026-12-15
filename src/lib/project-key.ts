/**
 * Project keys ("PMS") prefix every work item key ("PMS-142"). Mirrors ProjectKeys on the backend:
 * 2–10 capital letters or digits, starting with a letter; suggested from the project name.
 */
export const PROJECT_KEY_PATTERN = /^[A-Z][A-Z0-9]{1,9}$/;

export function suggestProjectKey(name: string): string {
  const words = name.split(/[^A-Za-z0-9]+/).filter((w) => w && /[A-Za-z]/.test(w[0]));
  let key =
    words.length >= 2
      ? words
          .slice(0, 4)
          .map((w) => w[0].toUpperCase())
          .join("")
      : (words[0] ?? "").replace(/[^A-Za-z0-9]/g, "").slice(0, 4).toUpperCase();
  if (key.length < 2) key = (key + "PRJ").slice(0, 3);
  return key;
}
