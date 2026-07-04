import { describe, it, expect } from 'vitest';
import { parseVdf } from './vdf';

describe('parseVdf', () => {
  it('parses a simple appmanifest-style document', () => {
    const input = `
"AppState"
{
  "appid"   "570"
  "name"    "Dota 2"
  "installdir"    "dota 2 beta"
  "SizeOnDisk"    "34359738368"
}
`;
    const result = parseVdf(input);
    const state = result.AppState as Record<string, string>;
    expect(state.appid).toBe('570');
    expect(state.name).toBe('Dota 2');
    expect(state.installdir).toBe('dota 2 beta');
  });

  it('parses nested libraryfolders.vdf structure', () => {
    const input = `
"libraryfolders"
{
  "0"
  {
    "path"    "C:\\\\Program Files (x86)\\\\Steam"
  }
  "1"
  {
    "path"    "D:\\\\SteamLibrary"
  }
}
`;
    const result = parseVdf(input);
    const folders = result.libraryfolders as Record<string, { path: string }>;
    expect(folders['0'].path).toContain('Steam');
    expect(folders['1'].path).toContain('SteamLibrary');
  });

  it('handles escaped quotes inside values', () => {
    const input = `"name" "Game \\"Special Edition\\""`;
    const result = parseVdf(input);
    expect(result.name).toBe('Game "Special Edition"');
  });
});
