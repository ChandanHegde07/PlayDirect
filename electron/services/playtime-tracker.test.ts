import { describe, expect, it } from 'vitest';
import { parseTasklistFallback, parseWindowsProcessJson } from './playtime-tracker';

describe('Windows playtime process parsing', () => {
  it('parses a single PowerShell process and normalizes its path', () => {
    const processes = parseWindowsProcessJson(
      JSON.stringify({ ProcessId: 42, ExecutablePath: 'D:\\Games\\Example\\Game.EXE' }),
    );

    expect(processes).toEqual([{ name: 'game', command: 'd:/games/example/game.exe' }]);
  });

  it('parses PowerShell arrays and ignores inaccessible processes', () => {
    const processes = parseWindowsProcessJson(
      JSON.stringify([
        { ProcessId: 42, ExecutablePath: 'C:\\Games\\One.exe' },
        { ProcessId: 43, ExecutablePath: null },
        { ProcessId: 44, ExecutablePath: 'D:\\Games\\Two.exe' },
      ]),
    );

    expect(processes.map((processInfo) => processInfo.name)).toEqual(['one', 'two']);
  });

  it('parses tasklist output when process paths are unavailable', () => {
    const processes = parseTasklistFallback(
      '"Game.exe","1234","Console","1","100,000 K"\r\n"Steam.exe","456","Console","1","50,000 K"',
    );

    expect(processes).toEqual([
      { name: 'game', command: 'game.exe' },
      { name: 'steam', command: 'steam.exe' },
    ]);
  });
});
