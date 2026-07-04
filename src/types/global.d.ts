import type { PlayDirectApi } from '../../electron/preload/index';

declare global {
  interface Window {
    playdirect: PlayDirectApi;
  }
}

export {};
