import { getGuild, updateGuild } from './storage.js';
import { logEvent, buildModEmbed } from './util-log.js';
import { triggerLockdown } from './security-lockdown.js';

// Map<guildId, number[]> — join timestamps
const joinTracker = new Map();
// Map<guildId, Map<userId, { joins: number[], leaves: number[] }>> — join-leave cycle tracker
const cycleTracker = new Map();

function getGMap(map, gId) {
  if (!map.has(gId)) map.set(gId, new Map());
  return map.get(gId);
}

export async function handleJoin(member) {
  const cfg = getGuild(member.guild.id).antiRaid;
  if (!cfg.enabled) return;

  const gId = member.guild.id;
  const now = Date.now();

  // ── Alt account detection ──────────────────────────────────────────────────
  const ageDays = (now - member.user.createdTimestamp) / 86400000;
  if (cfg.altCheck && ageDays < cfg.minAccountAgeDays) {
    const reason = `Anti-raid: Account too new (${ageDays.toFixed(1)} days old, minimum ${cfg.minAccountAgeDays})`;
    try { await member.send(`You were ${cfg.altAction}ed from **${member.guild.name}**. Reason: ${reason}`); } catch {}
    if (cfg.altAction === 'ban') {
      await member.guild.bans.create(member.id, { reason }).catch(() => {});
    } else {
      await member.kick(reason).catch(() => {});
    }
    await logEvent(member.guild, 'modAction', buildModEmbed(cfg.altAction, member.user, member.client.user, reason));
    return;
  }

  // ── Username hoisting check (here too, for new joins) ─────────────────────
  const name = member.nickname || member.user.username;
  if (/^[^a-zA-Z0-9\u00C0-\u024F\u0370-\u03FF\u4E00-\u9FFF]/.test(name)) {
    const amCfg = getGuild(gId).autoMod;
    if (amCfg.antiHoisting) {
      try { await member.setNickname('\u1CBC ' + name, 'Anti-hoisting'); } catch {}
    }
  }

  // ── Join-leave cycle detection ─────────────────────────────────────────────
  if (cfg.joinLeaveCycleDetect) {
    const cMap = getGMap(cycleTracker, gId);
    if (!cMap.has(member.id)) cMap.set(member.id, { joins: [], leaves: [] });
    const ud = cMap.get(member.id);
    ud.joins = ud.joins.filter(t => now - t < cfg.joinLeaveCycleWindowMs);
    ud.joins.push(now);
    if (ud.joins.length >= cfg.joinLeaveCycleThreshold) {
      cMap.delete(member.id);
      const reason = `Anti-raid: Join-leave cycling (ban evasion suspected — ${ud.joins.length} rejoins)`;
      try { await member.send(`You have been banned from **${member.guild.name}** for suspicious join-leave activity.`); } catch {}
      await member.guild.bans.create(member.id, { reason, deleteMessageSeconds: 86400 }).catch(() => {});
      await logEvent(member.guild, 'modAction', buildModEmbed('ban', member.user, member.client.user, reason));
      return;
    }
  }

  // ── Raid detection: mass joins ─────────────────────────────────────────────
  if (!joinTracker.has(gId)) joinTracker.set(gId, []);
  const joins = joinTracker.get(gId).filter(t => now - t < cfg.joinIntervalMs);
  joins.push(now);
  joinTracker.set(gId, joins);

  if (joins.length >= cfg.joinThreshold) {
    joinTracker.set(gId, []);
    const reason = `Anti-raid: ${joins.length} joins in ${cfg.joinIntervalMs / 1000}s (threshold: ${cfg.joinThreshold})`;
    if (cfg.action === 'lockdown') {
      await triggerLockdown(member.guild, member.client.user, reason);
    } else if (cfg.action === 'kick') {
      await member.kick(reason).catch(() => {});
    } else if (cfg.action === 'ban') {
      await member.guild.bans.create(member.id, { reason }).catch(() => {});
    }
    await logEvent(member.guild, 'modAction',
      buildModEmbed(cfg.action === 'lockdown' ? 'lockdown' : cfg.action, member.user, member.client.user, reason));
  }
}

export function trackLeave(member) {
  const cfg = getGuild(member.guild.id).antiRaid;
  if (!cfg.enabled || !cfg.joinLeaveCycleDetect) return;
  const gId = member.guild.id;
  const now = Date.now();
  const cMap = getGMap(cycleTracker, gId);
  if (!cMap.has(member.id)) cMap.set(member.id, { joins: [], leaves: [] });
  const ud = cMap.get(member.id);
  ud.leaves = ud.leaves.filter(t => now - t < cfg.joinLeaveCycleWindowMs);
  ud.leaves.push(now);
}
