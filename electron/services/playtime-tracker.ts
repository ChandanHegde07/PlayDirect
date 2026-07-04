import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import log from 'electron-log';
import type { GameRecord } from '../../src/types/game';
import { addPlaytimeSession } from '../database/db';

const execFileAsync = promisify(execFile);
const POLL_INTERVAL_MS = 15_000;
const START_GRACE_MS = 120_000;

interface ActiveSession {
  gameId: string;
  startedAt: number;
  executableName: string | null;
  installDir: string;
  detectedProcessName: string | null;
  seenRunning: boolean;
  timer: NodeJS.Timeout;
  polling: boolean;
}

const activeSessions = new Map<string, ActiveSession>();

interface RunningProcess {
  name: string;
  command: string;
}

interface WindowsProcessJson {
  ProcessId?: number;
  ExecutablePath?: string;
}

function stripExecutableExtension(name: string): string {
  return name.replace(/\.exe$/i, '').toLowerCase();
}

function normalizePath(value: string, platform: NodeJS.Platform = process.platform): string {
  const normalized = value.replace(/\\/g, '/').replace(/\/+$/, '');
  return platform === 'win32' ? normalized.toLowerCase() : normalized;
}

function resolveExecutableName(game: GameRecord): string | null {
  if (!game.executablePath || game.executablePath === game.installDir) return null;

  const normalized = game.executablePath.replace(/\\/g, '/');
  if (normalized.toLowerCase().endsWith('.app')) {
    return path.basename(normalized, path.extname(normalized)).trim() || null;
  }

  const baseName = path.basename(normalized).trim();
  if (!baseName) return null;

  return baseName;
}

/** @internal Exported for platform-independent parser tests. */
export function parseWindowsProcessJson(stdout: string): RunningProcess[] {
  const trimmed = stdout.trim();
  if (!trimmed) return [];

  const parsed = JSON.parse(trimmed) as WindowsProcessJson | WindowsProcessJson[];
  const rows = Array.isArray(parsed) ? parsed : [parsed];
  return rows.flatMap((row) => {
    if (!row.ExecutablePath) return [];
    const command = normalizePath(row.ExecutablePath, 'win32');
    return [{ name: stripExecutableExtension(path.basename(command)), command }];
  });
}

/** @internal Exported for platform-independent parser tests. */
export function parseTasklistFallback(stdout: string): RunningProcess[] {
  return stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .flatMap((line) => {
      const match = line.match(/^"([^"]+)"/);
      if (!match) return [];
      return [{ name: stripExecutableExtension(match[1]), command: normalizePath(match[1], 'win32') }];
    });
}

async function listWindowsProcesses(): Promise<RunningProcess[]> {
  const script = [
    'Get-CimInstance Win32_Process',
    'Where-Object { $_.ExecutablePath }',
    'Select-Object ProcessId, ExecutablePath',
    'ConvertTo-Json -Compress',
  ].join(' | ');

  try {
    const command = `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; ${script}`;
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', command],
      { windowsHide: true, timeout: 10_000, maxBuffer: 10 * 1024 * 1024 },
    );
    const processes = parseWindowsProcessJson(stdout);
    if (processes.length > 0) return processes;
    log.debug('Windows process path query returned no accessible processes; falling back to tasklist');
  } catch (error) {
    // Some managed Windows installations restrict CIM. Process-name matching
    // still keeps exact executable integrations working in that environment.
    log.debug('Windows process path query failed; falling back to tasklist', error);
  }

  const { stdout } = await execFileAsync('tasklist', ['/FO', 'CSV', '/NH'], { windowsHide: true });
  return parseTasklistFallback(stdout);
}

async function listRunningProcesses(): Promise<RunningProcess[]> {
  if (process.platform === 'win32') return listWindowsProcesses();

  const { stdout } = await execFileAsync('ps', ['-A', '-o', 'comm=']);
  return stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((command) => ({
      name: stripExecutableExtension(path.basename(command)),
      command: normalizePath(command),
    }));
}

function findMatchingProcess(session: ActiveSession, running: RunningProcess[]): RunningProcess | null {
  const installPrefix = session.installDir ? `${session.installDir}/` : null;
  if (installPrefix) {
    const insideInstall = running.find((processInfo) => processInfo.command.startsWith(installPrefix));
    if (insideInstall) return insideInstall;
  }

  if (session.executableName) {
    const target = stripExecutableExtension(session.executableName);
    const exactMatch = running.find((processInfo) => processInfo.name === target);
    if (exactMatch) return exactMatch;
  }

  if (session.detectedProcessName) {
    return running.find((processInfo) => processInfo.name === session.detectedProcessName) ?? null;
  }

  return null;
}

function stopPolling(gameId: string): void {
  const session = activeSessions.get(gameId);
  if (!session) return;
  clearInterval(session.timer);
  activeSessions.delete(gameId);
}

async function finalizeSession(
  session: ActiveSession,
  onCompleted?: (payload: { gameId: string; totalPlaytimeMinutes: number; lastPlayedAt: number; updatedAt: number; sessionMinutes: number }) => void,
) {
  stopPolling(session.gameId);

  const endedAt = Date.now();
  const updatedGame = addPlaytimeSession(session.gameId, session.startedAt, endedAt);
  if (!updatedGame || updatedGame.totalPlaytimeMinutes === null) return;

  const sessionMinutes = Math.max(1, Math.round((endedAt - session.startedAt) / 60_000));
  onCompleted?.({
    gameId: session.gameId,
    totalPlaytimeMinutes: updatedGame.totalPlaytimeMinutes,
    lastPlayedAt: updatedGame.lastPlayedAt ?? endedAt,
    updatedAt: updatedGame.updatedAt,
    sessionMinutes,
  });
}

async function pollSession(
  session: ActiveSession,
  onCompleted?: (payload: { gameId: string; totalPlaytimeMinutes: number; lastPlayedAt: number; updatedAt: number; sessionMinutes: number }) => void,
) {
  if (session.polling) return;
  session.polling = true;

  try {
    const running = await listRunningProcesses();
    const matchingProcess = findMatchingProcess(session, running);

    if (matchingProcess) {
      session.detectedProcessName = matchingProcess.name;
      session.seenRunning = true;
      return;
    }

    if (session.seenRunning) {
      await finalizeSession(session, onCompleted);
      return;
    }

    if (Date.now() - session.startedAt > START_GRACE_MS) {
      stopPolling(session.gameId);
    }
  } catch (error) {
    log.warn(`Playtime polling failed for ${session.gameId}`, error);
  } finally {
    session.polling = false;
  }
}

export function beginPlaytimeTracking(
  game: GameRecord,
  onCompleted?: (payload: { gameId: string; totalPlaytimeMinutes: number; lastPlayedAt: number; updatedAt: number; sessionMinutes: number }) => void,
): boolean {
  if (activeSessions.has(game.id)) return true;

  const executableName = resolveExecutableName(game);
  const installDir = normalizePath(game.installDir);
  if (!executableName && !installDir) return false;

  const session: ActiveSession = {
    gameId: game.id,
    startedAt: Date.now(),
    executableName,
    installDir,
    detectedProcessName: null,
    seenRunning: false,
    polling: false,
    timer: setInterval(() => {
      void pollSession(session, onCompleted);
    }, POLL_INTERVAL_MS),
  };

  activeSessions.set(game.id, session);
  void pollSession(session, onCompleted);
  return true;
}
