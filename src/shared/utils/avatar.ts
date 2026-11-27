import { escapeXml, getInitials } from "@/shared/utils/format";

const AVATAR_PALETTES = [
  { bg: "#e0e7ff", fg: "#3730a3" },
  { bg: "#d1fae5", fg: "#065f46" },
  { bg: "#ede9fe", fg: "#5b21b6" },
  { bg: "#fef3c7", fg: "#92400e" },
  { bg: "#ffe4e6", fg: "#9f1239" },
] as const;

export function buildAvatarDataUrl(name: string, indexHint = 0): string {
  const initials = escapeXml(getInitials(name));
  const hash =
    name
      .split("")
      .reduce((acc, ch) => acc + ch.charCodeAt(0), indexHint) %
    AVATAR_PALETTES.length;
  const pal = AVATAR_PALETTES[Math.abs(hash)];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80"><rect width="80" height="80" rx="40" fill="${pal.bg}"/><circle cx="40" cy="30" r="13" fill="${pal.fg}" opacity="0.16"/><path d="M18 68c4-13 13-19 22-19s18 6 22 19" fill="${pal.fg}" opacity="0.16"/><text x="40" y="45" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-size="22" font-weight="700" fill="${pal.fg}">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
