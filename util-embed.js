import { EmbedBuilder } from 'discord.js';

export const COLORS = {
  main: 0x2b2d31, success: 0x57f287, danger: 0xed4245,
  warn: 0xfee75c, info: 0x5865f2, muted: 0x4f545c, orange: 0xe67e22, purple: 0x9b59b6,
};

export const panel = (title, desc = '') =>
  new EmbedBuilder().setColor(COLORS.main).setTitle(`🛡️  ${title}`).setDescription(desc || null).setTimestamp();

export const success = (title, desc = '') =>
  new EmbedBuilder().setColor(COLORS.success).setTitle(`✅  ${title}`).setDescription(desc || null);

export const danger = (title, desc = '') =>
  new EmbedBuilder().setColor(COLORS.danger).setTitle(`🚨  ${title}`).setDescription(desc || null);

export const warnEmbed = (title, desc = '') =>
  new EmbedBuilder().setColor(COLORS.warn).setTitle(`⚠️  ${title}`).setDescription(desc || null);

export const info = (desc, title = '') =>
  new EmbedBuilder().setColor(COLORS.info).setTitle(title || null).setDescription(desc);

export const tog = (bool) => bool ? '🟢 **Enabled**' : '🔴 **Disabled**';
export const field = (name, value, inline = true) => ({ name, value: String(value) || '\u200b', inline });
