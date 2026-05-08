import { isValidSuiAddress } from "@mysten/sui/utils";

export function shortAddr(addr: string, len = 4): string {
  if (!addr) return "";
  if (addr.length <= 2 + len * 2) return addr;
  return `${addr.slice(0, 2 + len)}…${addr.slice(-len)}`;
}

export function isAddress(s: string): boolean {
  if (!s) return false;
  return isValidSuiAddress(s);
}

export function fmtRelative(ms: number): string {
  if (!ms) return "";
  const diff = Date.now() - ms;
  const sec = Math.round(diff / 1000);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.round(hr / 24);
  if (day < 30) return `${day}d ago`;
  const mo = Math.round(day / 30);
  if (mo < 12) return `${mo}mo ago`;
  const yr = Math.round(mo / 12);
  return `${yr}y ago`;
}

export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function bytesToString(b: Uint8Array): string {
  return new TextDecoder().decode(b);
}

export function stringToBytes(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}

/** Best-effort SuiNS validity. */
export function looksLikeSuiNS(s: string): boolean {
  return /^[a-zA-Z0-9-]{1,63}\.sui$/.test(s);
}
