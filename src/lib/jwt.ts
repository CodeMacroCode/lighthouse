import { jwtDecode } from "jwt-decode";

export interface DecodedToken {
  id: string;
  username: string;
  role: string;
  schoolId?: string;
  branchId?: string;
  zone?: string;
  zones?: string[];
  region?: string;
  cluster?: string;
  clusters?: string[];
  centres?: string[];
  permissions?: string[];
  exp?: number;
  iat?: number;
}

export const getDecodedToken = (token: string | null | undefined): DecodedToken | null => {
  if (!token || typeof token !== "string") return null;

  // JWT must have 3 parts separated by dots
  const parts = token.split(".");
  if (parts.length !== 3) {
    // console.warn("Malformed JWT token provided");
    return null;
  }

  try {
    const decoded = jwtDecode<DecodedToken>(token);
    if (decoded) {
      const normalizedZones =
        Array.isArray(decoded.zones) && decoded.zones.length > 0
          ? decoded.zones
          : decoded.zone
            ? [decoded.zone]
            : [];
      decoded.zones = normalizedZones;
      if (!decoded.zone && normalizedZones.length > 0) {
        decoded.zone = normalizedZones[0];
      }

      const normalizedClusters =
        Array.isArray(decoded.clusters) && decoded.clusters.length > 0
          ? decoded.clusters
          : decoded.cluster
            ? [decoded.cluster]
            : [];
      decoded.clusters = normalizedClusters;
      if (!decoded.cluster && normalizedClusters.length > 0) {
        decoded.cluster = normalizedClusters[0];
      }
    }
    return decoded;
  } catch (error) {
    // console.error("Error decoding token:", error);
    return null;
  }
};
