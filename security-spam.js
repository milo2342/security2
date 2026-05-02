import { getGuild } from './storage.js';
import { punish } from './security-punish.js';
import { logEvent, buildModEmbed } from './util-log.js';

// Map<guildId, Map<userId, { msgs: number[], lastContent: string, dupeCount: number }>>
const msgTracker = new Map();
// Map<guildId, Map<userId, number[]>> — thread creation timestamps
const threadTracker = new Map();
// Map<guildId, Map<userId, number[]>> — reaction timestamps
const reactionTracker = new Map();
// Map<guildId, Map<channelId, number[]>> — per-channel message timestamps for slowmode
const channelRateTracker = new Map();

function getGMap(map, guildId) {
  if (!map.has(guildId)) map.set(guildId, new Map());
  return map.get(guildId);
}

export async function handleSpam(message) {
  if (!message.guild || message.author.bot) return;
  const cfg = getGuild(message.guild.id).antiSpam;
  if (!cfg.enabled) return;

  const member = message.member;
  if (!member) return;
  if (cfg.exemptChannels.includes(message.channelId)) return;
  if (member.roles.cache.some(r => cfg.exemptRoles.includes(r.id))) return;

  const guildId = message.guild.id;
  const userId = message.author.id;
  const now = Date.now();

  const gMap = getGMap(msgTracker, guildId);
  if (!gMap.has(userId)) gMap.set(userId, { msgs: [], lastContent: '', dupeCount: 0 });
  const ud = gMap.get(userId);

  ud.msgs = ud.msgs.filter(t => now - t < cfg.intervalMs);
  ud.msgs.push(now);

  if (message.content && message.content === ud.lastContent) {
    ud.dupeCount++;
  } else {
    ud.dupeCount = 0;
    ud.lastContent = message.content;
  }

  const isSpam = ud.msgs.length > cfg.maxMessages || (cfg.dupeMsgFilter !== false && ud.dupeCount >= 3);
  if (!isSpam) {
    // Slowmode enforcer
    if (cfg.slowmodeEnforcer) await enforceSlowmode(message, cfg, now);
    return;
  }

  ud.msgs = [];
  ud.dupeCount = 0;

  try { await message.delete(); } catch {}

  const reason = `Auto-mod: Spam (${cfg.maxMessages}+ msgs/${cfg.intervalMs / 1000}s or duplicate messages)`;

  if (cfg.warnBeforePunish) {
    try {
      const w = await message.channel.send({ content: `⚠️ <@${userId}> Slow down! Spam is not allowed.` });
      setTimeout(() => w.delete().catch(() => {}), 5000);
    } catch {}
  }

  await punish(message.guild, message.author, cfg.punishment, reason, message.client, cfg.muteDuration);
  await logEvent(message.guild, 'modAction', buildModEmbed(cfg.punishment, message.author, message.client.user, reason));
}

async function enforceSlowmode(message, cfg, now) {
  const channelId = message.channelId;
  const guildId = message.guild.id;
  const cMap = getGMap(channelRateTracker, guildId);
  if (!cMap.has(channelId)) cMap.set(channelId, []);
  const times = cMap.get(channelId).filter(t => now - t < 5000);
  times.push(now);
  cMap.set(channelId, times);

  if (times.length >= cfg.slowmodeThreshold) {
    try {
      const ch = message.channel;
      if (ch.rateLimitPerUser < cfg.slowmodeSeconds) {
        await ch.setRateLimitPerUser(cfg.slowmodeSeconds, 'Auto slowmode: high message rate');
        // Remove slowmode after 60 seconds
        setTimeout(async () => {
          try { await ch.setRateLimitPerUser(0, 'Auto slowmode: rate normalised'); } catch {}
        }, 60000);
      }
    } catch {}
  }
}

export async function handleThreadCreate(thread) {
  if (!thread.guild || thread.ownerId === thread.client.user.id) return;
  const cfg = getGuild(thread.guild.id).antiSpam;
  if (!cfg.enabled || !cfg.threadSpam) return;

  const userId = thread.ownerId;
  if (!userId) return;
  const now = Date.now();

  const gMap = getGMap(threadTracker, thread.guild.id);
  if (!gMap.has(userId)) gMap.set(userId, []);
  const times = gMap.get(userId).filter(t => now - t < cfg.threadIntervalMs);
  times.push(now);
  gMap.set(userId, times);

  if (times.length >= cfg.maxThreads) {
    gMap.set(userId, []);
    try { await thread.delete('Anti-spam: Thread spam detected'); } catch {}
    const member = await thread.guild.members.fetch(userId).catch(() => null);
    if (member) {
      const reason = 'Auto-mod: Thread spam';
      await punish(thread.guild, member.user, 'mute', reason, thread.client, 10);
      await logEvent(thread.guild, 'modAction', buildModEmbed('mute', member.user, thread.client.user, reason));
    }
  }
}

export async function handleReactionAdd(reaction, user) {
  if (!reaction.message?.guild || user.bot) return;
  const cfg = getGuild(reaction.message.guild.id).antiSpam;
  if (!cfg.enabled || !cfg.reactionSpam) return;

  const now = Date.now();
  const gMap = getGMap(reactionTracker, reaction.message.guild.id);
  if (!gMap.has(user.id)) gMap.set(user.id, []);
  const times = gMap.get(user.id).filter(t => now - t < cfg.reactionIntervalMs);
  times.push(now);
  gMap.set(user.id, times);

  if (times.length >= cfg.maxReactions) {
    gMap.set(user.id, []);
    const reason = 'Auto-mod: Reaction spam';
    const guild = reaction.message.guild;
    const member = await guild.members.fetch(user.id).catch(() => null);
    if (member) {
      await punish(guild, user, 'mute', reason, reaction.client, 5);
      await logEvent(guild, 'modAction', buildModEmbed('mute', user, reaction.client.user, reason));
    }
  }
}
