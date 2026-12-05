// Public profile identifiers only. Never accept a direct-thread URL, guessed ID,
// credentials, query parameters or a redirect as a recipient identity.
const reserved = new Set(["accounts", "direct", "explore", "p", "reel", "reels", "stories", "about", "legal", "developer", "challenge", "web"]);
export function instagramIdentity(url = "", handle = "") {
  let fromUrl = "";
  if (url) {
    const match = /^https:\/\/www\.instagram\.com\/([a-z0-9._]{1,30})\/?$/i.exec(url);
    if (!match) throw new Error("Use the exact https://www.instagram.com/handle/ profile URL without query parameters.");
    fromUrl = match[1].toLowerCase();
  }
  const name = (handle.replace(/^@/, "") || fromUrl).toLowerCase();
  if (!name && !url) return { instagramUrl: "", instagramHandle: "" };
  if (!/^[a-z0-9_](?:[a-z0-9._]{0,28}[a-z0-9_])?$/.test(name) || name.includes("..") || reserved.has(name))
    throw new Error("Use an exact Instagram handle of 1–30 letters, numbers, underscores or periods.");
  if (fromUrl && fromUrl !== name) throw new Error("The Instagram URL and handle identify different recipients.");
  return { instagramUrl: `https://www.instagram.com/${name}/`, instagramHandle: name };
}
