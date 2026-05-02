import { getGuild, addWarning, addTempBan, removeTempBan } from './storage.js';
import { logEvent, buildModEmbed } from './util-log.js';

export async function punish(guild, user, action, reason, client, muteMins = 60, tempBanMins = 1440) {
  const member = await guild.members.fetch(user.id).catch(() => null);

  if (action === 'mute' || action === 'timeout') {
    if (!member) return;
    const ms = Math.min(muteMins * 60 * 1000, 28 * 24 * 60 * 60 * 1000); // max 28 days
    await member.timeout(ms, reason).catch(() => {});
  } else if (action === 'kick') {
    if (!member) return;
    try { await user.send(`You were kicked from **${guild.name}**. Reason: ${reason}`); } catch {}
    await member.kick(reason).catch(() => {});
  } else if (action === 'ban') {
    try { await user.send(`You were banned from **${guild.name}**. Reason: ${reason}`); } catch {}
    await guild.bans.create(user.id, { reason, deleteMessageSeconds: 86400 }).catch(() => {});
  } else if (action === 'tempban') {
    const expiresAt = Date.now() + tempBanMins * 60 * 1000;
    try { await user.send(`You were temporarily banned from **${guild.name}** for ${tempBanMins} minutes. Reason: ${reason}`); } catch {}
    await guild.bans.create(user.id, { reason: `[TEMPBAN ${tempBanMins}min] ${reason}`, deleteMessageSeconds: 86400 }).catch(() => {});
    addTempBan(guild.id, user.id, expiresAt, reason);
    // Schedule auto-unban
    setTimeout(async () => {
      try {
        await guild.bans.remove(user.id, 'Temp ban expired');
        removeTempBan(guild.id, user.id);
      } catch {}
    }, tempBanMins * 60 * 1000);
  } else if (action === 'warn') {
    if (!member) return;
    try { await user.send(`⚠️ You received a warning in **${guild.name}**. Reason: ${reason}`); } catch {}
  }
}

export async function warnUser(guild, user, reason, modId, client) {
  const cfg = getGuild(guild.id).punishments;
  if (!cfg.enabled) return { count: 0, escalated: null };

  const count = addWarning(guild.id, user.id, reason, modId);

  const thresholds = Object.entries(cfg.thresholds)
    .map(([k, v]) => ({ at: parseInt(k), action: v }))
    .sort((a, b) => b.at - a.at);

  let escalated = null;
  for (const t of thresholds) {
    if (count >= t.at) { escalated = t.action; break; }
  }

  if (escalated) {
    await punish(guild, user, escalated, `Auto-escalation: ${count} warnings — ${reason}`, client, cfg.muteDuration, cfg.tempBanDuration || 1440);
    await logEvent(guild, 'modAction', buildModEmbed(escalated, user, client.user, `Auto-escalation at ${count} warnings`));
  } else {
    try {
      const msgLines = [
        `⚠️ Warning #${count} in **${guild.name}**`,
        `Reason: ${reason}`,
      ];
      const upcoming = thresholds.filter(t => t.at > count).sort((a, b) => a.at - b.at)[0];
      if (upcoming) msgLines.push(`At ${upcoming.at} warnings you will receive a **${upcoming.action}**.`);
      await user.send(msgLines.join('\n')).catch(() => {});
    } catch {}
    await logEvent(guild, 'modAction', buildModEmbed('warn', user, client.user, `Warning #${count}: ${reason}`));
  }

  return { count, escalated };
}

export async function restoreScheduledTempBans(client) {
  const { getAllGuildIds, getTempBans, removeTempBan } = await import('./storage.js');
  for (const guildId of getAllGuildIds()) {
    const bans = getTempBans(guildId);
    const now = Date.now();
    for (const [userId, data] of Object.entries(bans)) {
      if (data.expiresAt <= now) {
        // Already expired — unban immediately
        try {
          const guild = await client.guilds.fetch(guildId).catch(() => null);
          if (guild) await guild.bans.remove(userId, 'Temp ban expired').catch(() => {});
        } catch {}
        removeTempBan(guildId, userId);
      } else {
        // Schedule future unban
        const delay = data.expiresAt - now;
        setTimeout(async () => {
          try {
            const guild = await client.guilds.fetch(guildId).catch(() => null);
            if (guild) await guild.bans.remove(userId, 'Temp ban expired').catch(() => {});
          } catch {}
          removeTempBan(guildId, userId);
        }, delay);
      }
    }
  }
}
