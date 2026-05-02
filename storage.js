import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.join(__dirname, 'data');
const WARN_DIR = path.join(DATA_DIR, 'warnings');
const TEMPBAN_DIR = path.join(DATA_DIR, 'tempbans');
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(WARN_DIR, { recursive: true });
fs.mkdirSync(TEMPBAN_DIR, { recursive: true });

const DEFAULTS = {
  antiSpam: {
    enabled: false,
    maxMessages: 5,
    intervalMs: 5000,
    punishment: 'mute',
    muteDuration: 10,
    exemptRoles: [],
    exemptChannels: [],
    warnBeforePunish: true,
    threadSpam: false,
    maxThreads: 3,
    threadIntervalMs: 30000,
    reactionSpam: false,
    maxReactions: 8,
    reactionIntervalMs: 5000,
    slowmodeEnforcer: false,
    slowmodeThreshold: 10,
    slowmodeSeconds: 5,
  },
  antiRaid: {
    enabled: false,
    joinThreshold: 10,
    joinIntervalMs: 10000,
    action: 'lockdown',
    minAccountAgeDays: 7,
    altCheck: true,
    altAction: 'kick',
    joinLeaveCycleDetect: true,
    joinLeaveCycleThreshold: 3,
    joinLeaveCycleWindowMs: 300000,
  },
  autoMod: {
    enabled: false,
    inviteFilter: false,
    linkFilter: false,
    phishingFilter: true,
    scamFilter: true,
    capsFilter: false,
    capsPercent: 70,
    capsMinLength: 8,
    mentionLimit: 5,
    zalgoFilter: false,
    emojiFilter: false,
    maxEmoji: 10,
    dupeMsgFilter: false,
    dupeMsgWindow: 5000,
    attachmentFilter: false,
    allowedAttachments: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'mp4', 'mp3', 'pdf'],
    wordBlacklist: [],
    domainWhitelist: [],
    antiHoisting: false,
    usernameScanner: false,
    impersonationCheck: false,
    staffRoleIds: [],
  },
  verification: {
    enabled: false,
    channel: null,
    role: null,
    type: 'button',
  },
  punishments: {
    enabled: true,
    thresholds: { 3: 'mute', 5: 'kick', 7: 'ban' },
    muteDuration: 60,
    tempBanDuration: 1440,
  },
  logging: {
    enabled: false,
    channel: null,
    events: {
      messageDelete: true,
      messageEdit: true,
      memberJoin: true,
      memberLeave: true,
      modAction: true,
      roleChange: true,
      channelChange: true,
      webhookCreate: true,
      botAdd: true,
      nukeAttempt: true,
    },
  },
  lockdown: {
    active: false,
    savedPerms: {},
  },
  audit: {
    enabled: false,
    alertChannel: null,
    nukeProtection: true,
    nukeThreshold: 3,
    nukeWindowMs: 10000,
    webhookAlert: true,
    botAuthRequired: false,
    botAuthChannel: null,
    dangerousPermAlert: true,
    roleProtection: false,
    protectedRoleIds: [],
  },
  // ── Role & Channel Creation Protection ─────────────────────────────────────
  roleProtection: {
    enabled: false,
    maxCreations: 3,
    windowMs: 60000,
    allowedRoleIds: [],   // roles whose members are allowed to create roles freely
    action: 'ban',        // 'ban' | 'kick' | 'alert'
    deleteOnViolation: true,
  },
  channelProtection: {
    enabled: false,
    maxCreations: 3,
    windowMs: 60000,
    allowedRoleIds: [],   // roles whose members are allowed to create channels freely
    action: 'ban',
    deleteOnViolation: true,
  },
  // ── Bot-managed roles ───────────────────────────────────────────────────────
  managedRoles: {
    mutedRoleId: null,
    unverifiedRoleId: null,
  },
};

const cache = new Map();

function fp(guildId) { return path.join(DATA_DIR, `${guildId}.json`); }

export function getGuild(guildId) {
  if (cache.has(guildId)) return cache.get(guildId);
  let data = {};
  try { data = JSON.parse(fs.readFileSync(fp(guildId), 'utf8')); } catch {}
  const merged = deepMerge(JSON.parse(JSON.stringify(DEFAULTS)), data);
  cache.set(guildId, merged);
  return merged;
}

export function saveGuild(guildId, data) {
  cache.set(guildId, data);
  fs.writeFileSync(fp(guildId), JSON.stringify(data, null, 2));
}

export function updateGuild(guildId, fn) {
  const data = getGuild(guildId);
  fn(data);
  saveGuild(guildId, data);
}

// ── Warnings ─────────────────────────────────────────────────────────────────
const warnCache = new Map();
function wf(g) { return path.join(WARN_DIR, `${g}.json`); }

export function getWarnings(guildId, userId) {
  if (!warnCache.has(guildId)) {
    let d = {}; try { d = JSON.parse(fs.readFileSync(wf(guildId), 'utf8')); } catch {}
    warnCache.set(guildId, d);
  }
  return (warnCache.get(guildId)[userId] || []);
}

export function addWarning(guildId, userId, reason, modId) {
  if (!warnCache.has(guildId)) getWarnings(guildId, userId);
  const d = warnCache.get(guildId);
  if (!d[userId]) d[userId] = [];
  d[userId].push({ reason, modId, at: Date.now() });
  fs.writeFileSync(wf(guildId), JSON.stringify(d, null, 2));
  return d[userId].length;
}

export function clearWarnings(guildId, userId) {
  if (!warnCache.has(guildId)) getWarnings(guildId, userId);
  const d = warnCache.get(guildId);
  d[userId] = [];
  fs.writeFileSync(wf(guildId), JSON.stringify(d, null, 2));
}

// ── Temp Bans ─────────────────────────────────────────────────────────────────
function tbf(g) { return path.join(TEMPBAN_DIR, `${g}.json`); }
const tbCache = new Map();

export function getTempBans(guildId) {
  if (!tbCache.has(guildId)) {
    let d = {}; try { d = JSON.parse(fs.readFileSync(tbf(guildId), 'utf8')); } catch {}
    tbCache.set(guildId, d);
  }
  return tbCache.get(guildId);
}

export function addTempBan(guildId, userId, expiresAt, reason) {
  const d = getTempBans(guildId);
  d[userId] = { expiresAt, reason };
  tbCache.set(guildId, d);
  fs.writeFileSync(tbf(guildId), JSON.stringify(d, null, 2));
}

export function removeTempBan(guildId, userId) {
  const d = getTempBans(guildId);
  delete d[userId];
  tbCache.set(guildId, d);
  fs.writeFileSync(tbf(guildId), JSON.stringify(d, null, 2));
}

export function getAllGuildIds() {
  return fs.readdirSync(DATA_DIR)
    .filter(f => f.endsWith('.json'))
    .map(f => f.replace('.json', ''));
}

function deepMerge(target, src) {
  for (const key of Object.keys(target)) {
    if (src[key] !== undefined) {
      if (typeof target[key] === 'object' && target[key] !== null && !Array.isArray(target[key])) {
        deepMerge(target[key], src[key]);
      } else {
        target[key] = src[key];
      }
    }
  }
  for (const key of Object.keys(src)) {
    if (!(key in target)) target[key] = src[key];
  }
  return target;
}
