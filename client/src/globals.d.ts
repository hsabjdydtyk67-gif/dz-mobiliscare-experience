declare module "*.css";
declare module "*.webp" {
  const src: string;
  export default src;
}
declare module "*.png" {
  const src: string;
  export default src;
}
declare module "*.mjs" {
  export function mapsSearchUrl(place: unknown): string | null;
  export function mapsDirectionsUrl(
    destination: unknown,
    options?: { origin?: { lat: number; lng: number }; travelmode?: string },
  ): string | null;
}
