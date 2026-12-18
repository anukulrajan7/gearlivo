const tokenInPath = /^\/l\/([^/]+)\/?$/;
const termsInPath = /^\/l\/terms\/([^/]+)\/?$/;

export interface LinkLocation {
  readonly pathname: string;
}

export interface LinkHistory {
  replaceState: (data: unknown, unused: string, url: string) => void;
}

// LNK-001, LNK-033: read the token once from the path and rewrite the address to /l in place, so it is not in history, a screenshot or a copied address.
// replaceState swaps the current entry, so the history length does not change.
export function takeLinkToken(location: LinkLocation, history: LinkHistory): string | undefined {
  const token = tokenInPath.exec(location.pathname)?.[1];
  if (token !== undefined) history.replaceState(null, '', '/l');
  return token;
}

// GP-052: /l/terms/<version> shows the text of one terms version. It carries no token.
export function termsVersionInPath(location: LinkLocation): string | undefined {
  const raw = termsInPath.exec(location.pathname)?.[1];
  if (raw === undefined) return undefined;
  try {
    return decodeURIComponent(raw);
  } catch {
    return undefined;
  }
}
