import { EmbedBuilder } from 'discord.js';
import { getGuild } from './storage.js';

const C = { del: 0xed4245, edit: 0xfee75c, join: 0x57f287, leave: 0x4f545c, mod: 0x5865f2, alert: 0xe67e22, nuke: 0xff0000 };

export async function logEvent(guild, type, embed) {
  const cfg = getGuild(guild.id).logging;
  if (!cfg.enabled || !cfg.channel) return;
  if (cfg.events && cfg.events[type] === false) return;
  const ch = guild.channels.cache.get(cfg.channel);
  if (!ch?.isTextBased()) return;
  try { await ch.send({ embeds: [embed] }); } catch {}
}

export async function alertEvent(guild, embed) {
  const cfg = getGuild(guild.id).audit;
  if (!cfg.enabled || !cfg.alertChannel) return;
  const ch = guild.channels.cache.get(cfg.alertChannel);
  if (!ch?.isTextBased()) return;
  try { await ch.send({ content: '🚨 **SECURITY ALERT**', embeds: [embed] }); } catch {}
}

export function buildDeleteEmbed(message) {
  return new EmbedBuilder().setColor(C.del).setTitle('🗑️  Message Deleted')
    .addFields(
      { name: 'Author', value: `<@${message.author?.id ?? '?'}> (${message.author?.tag ?? '?'})`, inline: true },
      { name: 'Channel', value: `<#${message.channelId}>`, inline: true },
      { name: 'Content', value: message.content?.slice(0, 1000) || '*empty / attachment*' },
    ).setTimestamp();
}

export function buildEditEmbed(oldMsg, newMsg) {
  return new EmbedBuilder().setColor(C.edit).setTitle('✏️  Message Edited')
    .addFields(
      { name: 'Author', value: `<@${oldMsg.author?.id}>`, inline: true },
      { name: 'Channel', value: `<#${oldMsg.channelId}>`, inline: true },
      { name: 'Before', value: oldMsg.content?.slice(0, 500) || '*empty*' },
      { name: 'After', value: newMsg.content?.slice(0, 500) || '*empty*' },
    ).setFooter({ text: `Jump → ${newMsg.url}` }).setTimestamp();
}

export function buildJoinEmbed(member) {
  const age = Math.floor((Date.now() - member.user.createdTimestamp) / 86400000);
  return new EmbedBuilder()
    .setColor(age < 7 ? 0xfee75c : C.join)
    .setTitle(`📥  Member Joined${age < 7 ? '  ⚠️ New Account' : ''}`)
    .setThumbnail(member.user.displayAvatarURL())
    .addFields(
      { name: 'User', value: `<@${member.id}> (${member.user.tag})`, inline: true },
      { name: 'Account Age', value: `${age} day${age !== 1 ? 's' : ''}`, inline: true },
      { name: 'ID', value: member.id, inline: true },
      { name: 'Created', value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:F>`, inline: false },
    ).setTimestamp();
}

export function buildLeaveEmbed(member) {
  return new EmbedBuilder().setColor(C.leave).setTitle('📤  Member Left')
    .setThumbnail(member.user.displayAvatarURL())
    .addFields(
      { name: 'User', value: `${member.user.tag}`, inline: true },
      { name: 'ID', value: member.id, inline: true },
      { name: 'Joined', value: member.joinedAt ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : 'Unknown', inline: true },
      { name: 'Roles', value: member.roles.cache.filter(r => r.id !== member.guild.id).map(r => r.name).slice(0, 20).join(', ') || 'None' },
    ).setTimestamp();
}

export function buildModEmbed(action, target, mod, reason, extra = '') {
  const icons = { warn: '⚠️', mute: '🔇', kick: '👢', ban: '🔨', tempban: '⏱️', unmute: '🔊', unban: '✅', lockdown: '🔒', unlock: '🔓', nukeblock: '🛡️' };
  return new EmbedBuilder().setColor(C.mod)
    .setTitle(`${icons[action] || '🛡️'}  ${action.charAt(0).toUpperCase() + action.slice(1)}`)
    .addFields(
      { name: 'Target', value: `<@${target.id ?? target}> (${target.tag ?? target.user?.tag ?? target.username ?? '?'})`, inline: true },
      { name: 'Moderator', value: `<@${mod.id}>`, inline: true },
      { name: 'Reason', value: reason || 'No reason provided', inline: false },
    ).setDescription(extra || null).setTimestamp();
}

export function buildNukeEmbed(type, count, mod) {
  return new EmbedBuilder().setColor(C.nuke)
    .setTitle('🔴  NUKE ATTEMPT DETECTED')
    .setDescription(`**${count}** ${type} deleted in rapid succession. Auto-lockdown triggered.`)
    .addFields({ name: 'Responsible', value: mod ? `<@${mod}>` : 'Unknown' })
    .setTimestamp();
}

export function buildWebhookEmbed(channel, executor) {
  return new EmbedBuilder().setColor(C.alert).setTitle('🕸️  Webhook Created / Modified')
    .addFields(
      { name: 'Channel', value: `<#${channel.id}>`, inline: true },
      { name: 'By', value: executor ? `<@${executor.id}>` : 'Unknown', inline: true },
    ).setTimestamp();
}

export function buildBotAddEmbed(bot) {
  return new EmbedBuilder().setColor(C.alert).setTitle('🤖  New Bot Added to Server')
    .setThumbnail(bot.user.displayAvatarURL())
    .addFields(
      { name: 'Bot', value: `${bot.user.tag}`, inline: true },
      { name: 'ID', value: bot.id, inline: true },
    ).setTimestamp();
}

export function buildDangerPermEmbed(role, perms, executor) {
  return new EmbedBuilder().setColor(C.alert).setTitle('⚡  Dangerous Permissions Granted')
    .addFields(
      { name: 'Role', value: `<@&${role.id}> (${role.name})`, inline: true },
      { name: 'By', value: executor ? `<@${executor.id}>` : 'Unknown', inline: true },
      { name: 'Permissions', value: perms.join(', '), inline: false },
    ).setTimestamp();
}

export function buildScoreEmbed(guild, score, breakdown) {
  const bar = '█'.repeat(Math.round(score / 10)) + '░'.repeat(10 - Math.round(score / 10));
  const grade = score >= 90 ? 'S' : score >= 75 ? 'A' : score >= 60 ? 'B' : score >= 45 ? 'C' : score >= 30 ? 'D' : 'F';
  const color = score >= 75 ? 0x57f287 : score >= 50 ? 0xfee75c : 0xed4245;
  return new EmbedBuilder().setColor(color)
    .setTitle(`🔐  Security Score: ${score}/100  [${grade}]`)
    .setDescription(`\`[${bar}]\`\n\n${breakdown.join('\n')}`)
    .setFooter({ text: guild.name }).setTimestamp();
}
