/**
 * Compile-time constant injected by Vite's `define` (see vite.config.ts).
 * At build time this is replaced with the RAWG_API_KEY value from `.env`,
 * baking the key into the packaged main-process bundle so shipped apps need
 * no user configuration. Falls back to an empty string when unset.
 */
declare const __RAWG_API_KEY__: string;
