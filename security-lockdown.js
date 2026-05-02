import { PermissionFlagsBits } from 'discord.js';
import { getGuild, updateGuild } from './storage.js';
import { logEvent, buildModEmbed } from './util-log.js';

export async function triggerLockdown(guild, mod, reason = 'Manual lockdown') {
  const cfg = getGuild(guild.id);
  if (cfg.lockdown.active) return { alreadyActive: true };

  const savedPerms = {};
  const channels = guild.channels.cache.filter(c => c.isTextBased?.() && !c.isThread?.());

  for (const [id, ch] of channels) {
    try {
      const ov = ch.permissionOverwrites.cache.get(guild.id);
      savedPerms[id] = {
        allowed: ov?.allow.has(PermissionFlagsBits.SendMessages) ?? null,
        denied: ov?.deny.has(PermissionFlagsBits.SendMessages) ?? false,
      };
      await ch.permissionOverwrites.edit(guild.id, { SendMessages: false }, { reason });
    } catch {}
  }

  updateGuild(guild.id, d => {
    d.lockdown.active = true;
    d.lockdown.savedPerms = savedPerms;
  });

  await logEvent(guild, 'modAction', buildModEmbed('lockdown', { id: 'server', tag: 'Server' }, mod, reason));
  return { locked: channels.size };
}

export async function liftLockdown(guild, mod, reason = 'Lockdown lifted') {
  const cfg = getGuild(guild.id);
  if (!cfg.lockdown.active) return { notActive: true };

  const savedPerms = cfg.lockdown.savedPerms || {};
  for (const [id, perms] of Object.entries(savedPerms)) {
    const ch = guild.channels.cache.get(id);
    if (!ch) continue;
    try {
      if (perms.denied) {
        await ch.permissionOverwrites.edit(guild.id, { SendMessages: false }, { reason });
      } else if (perms.allowed) {
        await ch.permissionOverwrites.edit(guild.id, { SendMessages: true }, { reason });
      } else {
        await ch.permissionOverwrites.edit(guild.id, { SendMessages: null }, { reason });
      }
    } catch {}
  }

  updateGuild(guild.id, d => {
    d.lockdown.active = false;
    d.lockdown.savedPerms = {};
  });

  await logEvent(guild, 'modAction', buildModEmbed('unlock', { id: 'server', tag: 'Server' }, mod, reason));
  return { unlocked: Object.keys(savedPerms).length };
}
