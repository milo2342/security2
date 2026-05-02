import { AuditLogEvent, PermissionFlagsBits, EmbedBuilder } from 'discord.js';
import { getGuild, updateGuild } from './storage.js';
import { alertEvent, logEvent, buildNukeEmbed, buildWebhookEmbed, buildBotAddEmbed, buildDangerPermEmbed, buildModEmbed } from './util-log.js';
import { triggerLockdown } from './security-lockdown.js';

// Trackers for rapid deletions
const channelDelTracker = new Map();
const roleDelTracker = new Map();

// Trackers for rapid CREATIONS (protection)
const roleCreateTracker = new Map(); // Map<guildId, Map<userId, number[]>>
const channelCreateTracker = new Map();

const DANGEROUS_PERMS = [
  { flag: PermissionFlagsBits.Administrator, name: 'Administrator' },
  { flag: PermissionFlagsBits.ManageGuild, name: 'Manage Server' },
  { flag: PermissionFlagsBits.ManageRoles, name: 'Manage Roles' },
  { flag: PermissionFlagsBits.BanMembers, name: 'Ban Members' },
  { flag: PermissionFlagsBits.KickMembers, name: 'Kick Members' },
  { flag: PermissionFlagsBits.ManageWebhooks, name: 'Manage Webhooks' },
  { flag: PermissionFlagsBits.ManageChannels, name: 'Manage Channels' },
  { flag: PermissionFlagsBits.MentionEveryone, name: 'Mention Everyone' },
  { flag: PermissionFlagsBits.ManageMessages, name: 'Manage Messages' },
];

function getTracker(map, guildId) {
  if (!map.has(guildId)) map.set(guildId, { times: [], executors: new Map() });
  return map.get(guildId);
}

function getUserTracker(map, guildId, userId) {
  if (!map.has(guildId)) map.set(guildId, new Map());
  const gMap = map.get(guildId);
  if (!gMap.has(userId)) gMap.set(userId, []);
  return gMap.get(userId);
}

// ── Role Creation Protection ──────────────────────────────────────────────────
export async function handleRoleCreate(role) {
  const cfg = getGuild(role.guild.id).roleProtection;
  if (!cfg.enabled) return;

  const now = Date.now();
  let executor = null;
  try {
    const logs = await role.guild.fetchAuditLogs({ type: AuditLogEvent.RoleCreate, limit: 1 });
    const entry = logs.entries.first();
    if (entry && now - entry.createdTimestamp < 5000) executor = entry.executor;
  } catch {}

  if (!executor || executor.id === role.client.user.id) return;

  // Check if executor has an allowed role
  const member = await role.guild.members.fetch(executor.id).catch(() => null);
  if (!member) return;

  // Admins are always exempt
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return;

  // Check allowed roles
  const isAllowed = cfg.allowedRoleIds.length > 0 && member.roles.cache.some(r => cfg.allowedRoleIds.includes(r.id));
  if (isAllowed) return;

  // Track creation rate
  const times = getUserTracker(roleCreateTracker, role.guild.id, executor.id);
  const recent = times.filter(t => now - t < cfg.windowMs);
  recent.push(now);
  roleCreateTracker.get(role.guild.id).set(executor.id, recent);

  if (recent.length > cfg.maxCreations) {
    roleCreateTracker.get(role.guild.id).set(executor.id, []);

    // Delete the role that was just created
    if (cfg.deleteOnViolation) {
      await role.delete('Role protection: unauthorized mass role creation').catch(() => {});
    }

    const reason = `Role Protection: Created ${recent.length} roles in ${cfg.windowMs / 1000}s (limit: ${cfg.maxCreations}). Unauthorized.`;
    const embed = new EmbedBuilder().setColor(0xed4245).setTitle('🛡️  Role Creation Blocked')
      .addFields(
        { name: 'Executor', value: `<@${executor.id}> (${executor.tag})`, inline: true },
        { name: 'Role Created', value: role.name, inline: true },
        { name: 'Count', value: `${recent.length} roles in ${cfg.windowMs / 1000}s`, inline: true },
        { name: 'Action', value: cfg.action.toUpperCase(), inline: true },
      ).setTimestamp();

    await alertEvent(role.guild, embed);

    if (cfg.action === 'ban') {
      try { await role.guild.bans.create(executor.id, { reason, deleteMessageSeconds: 0 }); } catch {}
    } else if (cfg.action === 'kick') {
      try { await member.kick(reason); } catch {}
    }
    // 'alert' just sends the alert embed, no punishment
  } else if (recent.length > 1) {
    // Warn on 2nd+ creation but below limit
    const embed = new EmbedBuilder().setColor(0xfee75c).setTitle('⚠️  Role Creation Warning')
      .addFields(
        { name: 'Executor', value: `<@${executor.id}> (${executor.tag})`, inline: true },
        { name: 'Count', value: `${recent.length}/${cfg.maxCreations} roles in ${cfg.windowMs / 1000}s`, inline: true },
      ).setTimestamp();
    await alertEvent(role.guild, embed);
  }
}

// ── Channel Creation Protection ───────────────────────────────────────────────
export async function handleChannelCreate(channel) {
  if (!channel.guild) return;
  const cfg = getGuild(channel.guild.id).channelProtection;
  if (!cfg.enabled) return;

  const now = Date.now();
  let executor = null;
  try {
    const logs = await channel.guild.fetchAuditLogs({ type: AuditLogEvent.ChannelCreate, limit: 1 });
    const entry = logs.entries.first();
    if (entry && now - entry.createdTimestamp < 5000) executor = entry.executor;
  } catch {}

  if (!executor || executor.id === channel.client.user.id) return;

  const member = await channel.guild.members.fetch(executor.id).catch(() => null);
  if (!member) return;

  if (member.permissions.has(PermissionFlagsBits.Administrator)) return;

  const isAllowed = cfg.allowedRoleIds.length > 0 && member.roles.cache.some(r => cfg.allowedRoleIds.includes(r.id));
  if (isAllowed) return;

  const times = getUserTracker(channelCreateTracker, channel.guild.id, executor.id);
  const recent = times.filter(t => now - t < cfg.windowMs);
  recent.push(now);
  channelCreateTracker.get(channel.guild.id).set(executor.id, recent);

  if (recent.length > cfg.maxCreations) {
    channelCreateTracker.get(channel.guild.id).set(executor.id, []);

    if (cfg.deleteOnViolation) {
      await channel.delete('Channel protection: unauthorized mass channel creation').catch(() => {});
    }

    const reason = `Channel Protection: Created ${recent.length} channels in ${cfg.windowMs / 1000}s (limit: ${cfg.maxCreations}). Unauthorized.`;
    const embed = new EmbedBuilder().setColor(0xed4245).setTitle('🛡️  Channel Creation Blocked')
      .addFields(
        { name: 'Executor', value: `<@${executor.id}> (${executor.tag})`, inline: true },
        { name: 'Channel Created', value: `#${channel.name}`, inline: true },
        { name: 'Count', value: `${recent.length} channels in ${cfg.windowMs / 1000}s`, inline: true },
        { name: 'Action', value: cfg.action.toUpperCase(), inline: true },
      ).setTimestamp();

    await alertEvent(channel.guild, embed);

    if (cfg.action === 'ban') {
      try { await channel.guild.bans.create(executor.id, { reason, deleteMessageSeconds: 0 }); } catch {}
    } else if (cfg.action === 'kick') {
      try { await member.kick(reason); } catch {}
    }
  } else if (recent.length > 1) {
    const embed = new EmbedBuilder().setColor(0xfee75c).setTitle('⚠️  Channel Creation Warning')
      .addFields(
        { name: 'Executor', value: `<@${executor.id}> (${executor.tag})`, inline: true },
        { name: 'Count', value: `${recent.length}/${cfg.maxCreations} channels in ${cfg.windowMs / 1000}s`, inline: true },
      ).setTimestamp();
    await alertEvent(channel.guild, embed);
  }
}

// ── Nuke Protection: Channel Delete ──────────────────────────────────────────
export async function handleChannelDelete(channel) {
  if (!channel.guild) return;
  const cfg = getGuild(channel.guild.id).audit;
  if (!cfg.enabled || !cfg.nukeProtection) return;

  const now = Date.now();
  const tr = getTracker(channelDelTracker, channel.guild.id);
  tr.times = tr.times.filter(t => now - t < cfg.nukeWindowMs);
  tr.times.push(now);

  let executor = null;
  try {
    const logs = await channel.guild.fetchAuditLogs({ type: AuditLogEvent.ChannelDelete, limit: 1 });
    const entry = logs.entries.first();
    if (entry && Date.now() - entry.createdTimestamp < 5000) {
      executor = entry.executor?.id;
      tr.executors.set(executor, (tr.executors.get(executor) || 0) + 1);
    }
  } catch {}

  if (tr.times.length >= cfg.nukeThreshold) {
    tr.times = [];
    tr.executors.clear();
    const embed = buildNukeEmbed('channels', cfg.nukeThreshold, executor);
    await alertEvent(channel.guild, embed);
    await logEvent(channel.guild, 'nukeAttempt', embed);
    await triggerLockdown(channel.guild, channel.client.user, 'Nuke protection: mass channel deletion detected');
    if (executor && executor !== channel.client.user.id) {
      try {
        await channel.guild.bans.create(executor, { reason: 'Nuke protection: mass channel deletion', deleteMessageSeconds: 0 });
        await alertEvent(channel.guild, buildModEmbed('ban', { id: executor, tag: `<@${executor}>` }, channel.client.user, 'Auto-banned: Nuke attempt (mass channel deletion)'));
      } catch {}
    }
  }
}

// ── Nuke Protection: Role Delete ─────────────────────────────────────────────
export async function handleRoleDelete(role) {
  const cfg = getGuild(role.guild.id).audit;
  if (!cfg.enabled || !cfg.nukeProtection) return;

  const now = Date.now();
  const tr = getTracker(roleDelTracker, role.guild.id);
  tr.times = tr.times.filter(t => now - t < cfg.nukeWindowMs);
  tr.times.push(now);

  let executor = null;
  try {
    const logs = await role.guild.fetchAuditLogs({ type: AuditLogEvent.RoleDelete, limit: 1 });
    const entry = logs.entries.first();
    if (entry && Date.now() - entry.createdTimestamp < 5000) executor = entry.executor?.id;
  } catch {}

  if (tr.times.length >= cfg.nukeThreshold) {
    tr.times = [];
    const embed = buildNukeEmbed('roles', cfg.nukeThreshold, executor);
    await alertEvent(role.guild, embed);
    await logEvent(role.guild, 'nukeAttempt', embed);
    if (executor && executor !== role.client.user.id) {
      try { await role.guild.bans.create(executor, { reason: 'Nuke protection: mass role deletion' }); } catch {}
    }
  }
}

// ── Webhook Monitor ───────────────────────────────────────────────────────────
export async function handleWebhookUpdate(channel) {
  const cfg = getGuild(channel.guild.id).audit;
  if (!cfg.enabled || !cfg.webhookAlert) return;
  let executor = null;
  try {
    const logs = await channel.guild.fetchAuditLogs({ type: AuditLogEvent.WebhookCreate, limit: 1 });
    const entry = logs.entries.first();
    if (entry && Date.now() - entry.createdTimestamp < 5000) executor = entry.executor;
  } catch {}
  await alertEvent(channel.guild, buildWebhookEmbed(channel, executor));
  await logEvent(channel.guild, 'webhookCreate', buildWebhookEmbed(channel, executor));
}

// ── Bot Authorization ─────────────────────────────────────────────────────────
export async function handleBotAdd(member) {
  if (!member.user.bot) return;
  const cfg = getGuild(member.guild.id).audit;
  if (!cfg.enabled) return;
  await logEvent(member.guild, 'botAdd', buildBotAddEmbed(member));
  await alertEvent(member.guild, buildBotAddEmbed(member));
  if (cfg.botAuthRequired) {
    const authCh = cfg.botAuthChannel ? member.guild.channels.cache.get(cfg.botAuthChannel) : null;
    if (authCh?.isTextBased()) {
      try { await authCh.send({ content: `⚠️ Unauthorized bot **${member.user.tag}** (\`${member.id}\`) was added and removed. Re-add it with proper authorization.` }); } catch {}
    }
    await member.kick('Bot authorization required — not pre-approved').catch(() => {});
  }
}

// ── Dangerous Permission Grants ───────────────────────────────────────────────
export async function handleRoleUpdate(oldRole, newRole) {
  const cfg = getGuild(newRole.guild.id).audit;
  if (!cfg.enabled || !cfg.dangerousPermAlert) return;
  const dangerous = DANGEROUS_PERMS.filter(p => !oldRole.permissions.has(p.flag) && newRole.permissions.has(p.flag));
  if (!dangerous.length) return;
  let executor = null;
  try {
    const logs = await newRole.guild.fetchAuditLogs({ type: AuditLogEvent.RoleUpdate, limit: 1 });
    const entry = logs.entries.first();
    if (entry && Date.now() - entry.createdTimestamp < 5000) executor = entry.executor;
  } catch {}
  const permNames = dangerous.map(p => p.name);
  await alertEvent(newRole.guild, buildDangerPermEmbed(newRole, permNames, executor));
  await logEvent(newRole.guild, 'roleChange', buildDangerPermEmbed(newRole, permNames, executor));
}

// ── Mass Ban/Kick Detection ───────────────────────────────────────────────────
const massActionTracker = new Map();

export async function handleGuildAuditLogEntry(entry, guild) {
  const cfg = getGuild(guild.id).audit;
  if (!cfg.enabled) return;
  const massBanTypes = [AuditLogEvent.MemberBanAdd, AuditLogEvent.MemberKick];
  if (!massBanTypes.includes(entry.action)) return;
  const now = Date.now();
  const key = `${guild.id}:${entry.executorId}`;
  if (!massActionTracker.has(key)) massActionTracker.set(key, []);
  const times = massActionTracker.get(key).filter(t => now - t < 30000);
  times.push(now);
  massActionTracker.set(key, times);
  if (times.length >= 5) {
    massActionTracker.set(key, []);
    const actionName = entry.action === AuditLogEvent.MemberBanAdd ? 'ban' : 'kick';
    await alertEvent(guild, buildModEmbed('nukeblock', { id: entry.targetId, tag: String(entry.targetId) }, guild.client.user,
      `Mass ${actionName} detected — ${times.length} ${actionName}s in 30s by <@${entry.executorId}>`));
  }
}
