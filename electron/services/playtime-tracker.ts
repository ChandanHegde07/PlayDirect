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

function stripExecutableExtension(name: string): string {
  return name.replace(/\.exe$/i, '').toLowerCase();
}

function normalizePath(value: string): string {
  const normalized = value.replace(/\\/g, '/').replace(/\/+$/, '');
  return process.platform === 'win32' ? normalized.toLowerCase() : normalized;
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

async function listRunningProcesses(): Promise<RunningProcess[]> {
  if (process.platform === 'win32') {
    const { stdout } = await execFileAsync('tasklist', ['/FO', 'CSV', '/NH'], { windowsHide: true });
    return stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => line.replace(/^"([^"]+)".*$/, '$1'))
      .filter(Boolean)
      .map((name) => ({ name: stripExecutableExtension(name), command: name }));
  }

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
  if (session.detectedProcessName) {
    return running.find((processInfo) => processInfo.name === session.detectedProcessName) ?? null;
  }

  if (session.executableName) {
    const target = stripExecutableExtension(session.executableName);
    const exactMatch = running.find((processInfo) => processInfo.name === target);
    if (exactMatch) return exactMatch;
  }

  if (process.platform !== 'win32') {
    const installPrefix = `${session.installDir}/`;
    return running.find((processInfo) => processInfo.command.startsWith(installPrefix)) ?? null;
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
  if (!executableName && (process.platform === 'win32' || !installDir)) return false;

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
