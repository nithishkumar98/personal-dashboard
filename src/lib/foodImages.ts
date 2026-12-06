// Bundled food pictures, keyed by file name without extension, e.g. "mon-breakfast" or "portion-rice".
const files = import.meta.glob("../assets/food/*.webp", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
export const foodImage = (key?: string | null): string | undefined => (key ? files[`../assets/food/${key}.webp`] : undefined);
