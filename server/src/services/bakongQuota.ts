import fs from 'fs';
import path from 'path';
import { bakongConfig } from '../config/bakong';

/**
 * The public Bakong Open API is limited to 100 requests/day (non-commercial use).
 * Track every outgoing request locally so polling never burns the whole quota
 * and pauses cleanly until the daily reset when the limit/outage is hit.
 */

export class BakongQuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BakongQuotaError';
  }
}

interface UsageState {
  date: string;
  count: number;
  cooldownUntil: number;
}

const STATE_FILE = path.join(__dirname, '..', '..', '.bakong-usage.json');
const DAILY_LIMIT = Math.max(1, Number(process.env.BAKONG_DAILY_REQUEST_LIMIT) || 100);
const MIN_INTERVAL_MS = Math.max(200, Number(process.env.BAKONG_MIN_INTERVAL_MS) || 1500);
const SHORT_OUTAGE_COOLDOWN_MS = 15 * 60 * 1000;

let state: UsageState | null = null;
let lastRequestAt = 0;
let queue: Promise<unknown> = Promise.resolve();

function utcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function nextUtcMidnight(): number {
  const now = new Date();
  const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return midnight + 60 * 1000; // small buffer after reset
}

function loadState(): UsageState {
  const today = utcDate();
  if (state && state.date === today) return state;

  let loaded: UsageState = { date: today, count: 0, cooldownUntil: 0 };
  try {
    if (fs.existsSync(STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      if (parsed && parsed.date === today) {
        loaded = {
          date: today,
          count: Math.max(0, Number(parsed.count) || 0),
          cooldownUntil: Math.max(0, Number(parsed.cooldownUntil) || 0),
        };
      }
    }
  } catch {
    // Ignore corrupt state file and start fresh for today.
  }
  state = loaded;
  return loaded;
}

function saveState(current: UsageState) {
  state = current;
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(current), 'utf8');
  } catch {
    // State persistence is best-effort.
  }
}

function classifyResponse(status: number, data: any) {
  const current = loadState();
  const errorCode = Number(data?.errorCode);

  // errorCode 20 / HTTP 429 indicate the daily quota or service throttle.
  if (status === 429 || errorCode === 20) {
    saveState({ ...current, cooldownUntil: nextUtcMidnight() });
    return;
  }
  if (status >= 500) {
    saveState({ ...current, cooldownUntil: Date.now() + SHORT_OUTAGE_COOLDOWN_MS });
  }
}

export function getBakongQuotaStatus() {
  const current = loadState();
  return {
    date: current.date,
    used: current.count,
    limit: DAILY_LIMIT,
    remaining: Math.max(0, DAILY_LIMIT - current.count),
    paused: current.cooldownUntil > Date.now(),
    cooldownUntil: current.cooldownUntil > Date.now() ? new Date(current.cooldownUntil).toISOString() : null,
  };
}

export function isBakongPaused(): boolean {
  return loadState().cooldownUntil > Date.now();
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Serializes and budgets every outgoing Bakong Open API request. */
export async function bakongRequest(path: string, body: unknown): Promise<{ status: number; data: any }> {
  const run = async (): Promise<{ status: number; data: any }> => {
    const current = loadState();
    const now = Date.now();

    if (current.cooldownUntil > now) {
      const resetAt = new Date(current.cooldownUntil).toISOString();
      throw new BakongQuotaError(
        `Bakong API is temporarily paused until ${resetAt} (daily request limit or gateway outage). Admins can confirm received payments manually.`
      );
    }

    if (current.count >= DAILY_LIMIT) {
      const until = nextUtcMidnight();
      saveState({ ...current, cooldownUntil: until });
      throw new BakongQuotaError(
        `Bakong API daily request limit (${DAILY_LIMIT}/day) reached. Automatic verification will resume after the daily reset; admins can confirm received payments manually.`
      );
    }

    const waitMs = Math.max(0, MIN_INTERVAL_MS - (now - lastRequestAt));
    if (waitMs > 0) await sleep(waitMs);

    saveState({ ...current, count: current.count + 1 });
    lastRequestAt = Date.now();

    const response = await fetch(`${bakongConfig.apiBaseUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(bakongConfig.accessToken ? { Authorization: `Bearer ${bakongConfig.accessToken}` } : {}),
      },
      body: JSON.stringify(body),
    });

    const data: any = await response.json().catch(() => ({}));
    classifyResponse(response.status, data);
    return { status: response.status, data };
  };

  const next = queue.then(run, run);
  queue = next.catch(() => undefined);
  return next;
}
