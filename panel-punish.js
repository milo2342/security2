import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
  ModalBuilder, TextInputBuilder, TextInputStyle,
} from 'discord.js';
import { panel, tog, field } from './util-embed.js';
import { getGuild, updateGuild, getWarnings, clearWarnings, getTempBans } from './storage.js';

export function punishEmbed(guild) {
  const c = getGuild(guild.id).punishments;
  const threshStr = Object.entries(c.thresholds || {}).sort((a,b) => a[0]-b[0])
    .map(([k,v]) => `**${k}** warns → ${v}`).join('\n') || 'None configured';
  const bans = getTempBans(guild.id);
  const activeBans = Object.entries(bans);
  return panel('Warning & Punishment System')
    .setDescription('Users accumulate warnings. At each threshold, they receive an automatic punishment. Temp bans auto-expire and are removed automatically.')
    .addFields(
      field('Status', tog(c.enabled), false),
      field('Mute Duration', c.muteDuration + ' minutes', true),
      field('Temp Ban Duration', (c.tempBanDuration || 1440) + ' minutes', true),
      field('Escalation Thresholds', threshStr, false),
      field('Active Temp Bans', activeBans.length ? activeBans.map(([id, d]) => `<@${id}> — expires <t:${Math.floor(d.expiresAt/1000)}:R>`).join('\n') : 'None', false),
    );
}

export function punishRow(guild) {
  const c = getGuild(guild.id).punishments;
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('punish_toggle').setLabel(c.enabled ? 'Disable System' : 'Enable System').setStyle(c.enabled ? ButtonStyle.Danger : ButtonStyle.Success),
      new ButtonBuilder().setCustomId('punish_configure').setLabel('⚙️ Thresholds').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('punish_clear').setLabel('🗑️ Clear Warnings').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId('panel_back').setLabel('← Back').setStyle(ButtonStyle.Secondary),
    ),
  ];
}

export function punishModal(guild) {
  const c = getGuild(guild.id).punishments;
  const threshStr = Object.entries(c.thresholds || {}).sort((a,b) => a[0]-b[0])
    .map(([k,v]) => `${k}:${v}`).join(', ');
  return new ModalBuilder()
    .setCustomId('punish_modal')
    .setTitle('Configure Warning Thresholds')
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('thresholds')
          .setLabel('Thresholds: "warns:action" (e.g. 3:mute,5:kick,7:ban)')
          .setStyle(TextInputStyle.Short)
          .setValue(threshStr)
          .setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('muteDuration')
          .setLabel('Mute duration in minutes (e.g. 60)')
          .setStyle(TextInputStyle.Short)
          .setValue(String(c.muteDuration))
          .setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('tempBanDuration')
          .setLabel('Temp ban duration in minutes (e.g. 1440)')
          .setStyle(TextInputStyle.Short)
          .setValue(String(c.tempBanDuration || 1440))
          .setRequired(false)
      ),
    );
}

export function punishClearModal() {
  return new ModalBuilder()
    .setCustomId('punish_clear_modal')
    .setTitle('Clear Warnings')
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('userId')
          .setLabel('User ID to clear warnings for')
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      )
    );
}

export async function handlePunishModal(interaction) {
  const raw = interaction.fields.getTextInputValue('thresholds');
  const muteDuration = parseInt(interaction.fields.getTextInputValue('muteDuration')) || 60;
  const tempBanDuration = parseInt(interaction.fields.getTextInputValue('tempBanDuration')) || 1440;
  const thresholds = {};
  raw.split(',').forEach(part => {
    const [k, v] = part.trim().split(':');
    const n = parseInt(k);
    const action = (v || '').trim().toLowerCase();
    if (n && ['mute','kick','ban','tempban'].includes(action)) thresholds[n] = action;
  });
  updateGuild(interaction.guild.id, d => {
    d.punishments.thresholds = thresholds;
    d.punishments.muteDuration = muteDuration;
    d.punishments.tempBanDuration = tempBanDuration;
  });
  await interaction.update({ embeds: [punishEmbed(interaction.guild)], components: punishRow(interaction.guild) });
}

export async function handlePunishClearModal(interaction) {
  const userId = interaction.fields.getTextInputValue('userId').trim();
  clearWarnings(interaction.guild.id, userId);
  await interaction.reply({ content: `✅ Cleared all warnings for <@${userId}>`, ephemeral: true });
}
