import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
  ModalBuilder, TextInputBuilder, TextInputStyle,
  StringSelectMenuBuilder, StringSelectMenuOptionBuilder,
} from 'discord.js';
import { panel, tog, field } from './util-embed.js';
import { getGuild, updateGuild } from './storage.js';

export function auditEmbed(guild) {
  const c = getGuild(guild.id).audit;
  return panel('Audit & Nuke Protection')
    .setDescription('Monitors dangerous server actions in real time. Nuke protection detects and responds to mass channel/role deletions instantly.')
    .addFields(
      field('Status', tog(c.enabled), false),
      field('Alert Channel', c.alertChannel ? `<#${c.alertChannel}>` : '❌ Not set', true),
      field('Nuke Protection', tog(c.nukeProtection), true),
      field('Nuke Threshold', `${c.nukeThreshold} deletes / ${c.nukeWindowMs/1000}s`, true),
      field('Webhook Alerts', tog(c.webhookAlert), true),
      field('Dangerous Perm Alerts', tog(c.dangerousPermAlert), true),
      field('Bot Auth Required', tog(c.botAuthRequired), true),
      field('Bot Auth Channel', c.botAuthChannel ? `<#${c.botAuthChannel}>` : 'Not set', true),
    );
}

export function auditRow(guild) {
  const c = getGuild(guild.id).audit;
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('audit_toggle').setLabel(c.enabled ? 'Disable' : 'Enable').setStyle(c.enabled ? ButtonStyle.Danger : ButtonStyle.Success),
      new ButtonBuilder().setCustomId('audit_channel').setLabel('📌 Alert Channel').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('audit_configure').setLabel('⚙️ Configure').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('panel_back').setLabel('← Back').setStyle(ButtonStyle.Secondary),
    ),
    new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId('audit_toggles')
        .setPlaceholder('Toggle individual audit features...')
        .setMinValues(1).setMaxValues(1)
        .addOptions(
          new StringSelectMenuOptionBuilder().setLabel(c.nukeProtection ? '🔴 Disable Nuke Protection' : '🟢 Enable Nuke Protection').setValue('nukeProtection'),
          new StringSelectMenuOptionBuilder().setLabel(c.webhookAlert ? '🔴 Disable Webhook Alerts' : '🟢 Enable Webhook Alerts').setValue('webhookAlert'),
          new StringSelectMenuOptionBuilder().setLabel(c.dangerousPermAlert ? '🔴 Disable Perm Alerts' : '🟢 Enable Perm Alerts').setValue('dangerousPermAlert'),
          new StringSelectMenuOptionBuilder().setLabel(c.botAuthRequired ? '🔴 Disable Bot Auth' : '🟢 Enable Bot Auth').setValue('botAuthRequired'),
        )
    ),
  ];
}

export function auditChannelModal() {
  return new ModalBuilder()
    .setCustomId('audit_channel_modal')
    .setTitle('Set Audit Alert Channel')
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('channel').setLabel('Alert channel ID').setStyle(TextInputStyle.Short).setRequired(true)
      )
    );
}

export function auditConfigModal(guild) {
  const c = getGuild(guild.id).audit;
  return new ModalBuilder()
    .setCustomId('audit_config_modal')
    .setTitle('Configure Audit Protection')
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('nukeThreshold').setLabel('Nuke threshold (deletes, e.g. 3)').setStyle(TextInputStyle.Short).setValue(String(c.nukeThreshold)).setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('nukeWindowMs').setLabel('Nuke window in seconds (e.g. 10)').setStyle(TextInputStyle.Short).setValue(String(c.nukeWindowMs/1000)).setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('botAuthChannel').setLabel('Bot auth alert channel ID (optional)').setStyle(TextInputStyle.Short).setValue(c.botAuthChannel || '').setRequired(false)
      ),
    );
}

export async function handleAuditChannelModal(interaction) {
  const channel = interaction.fields.getTextInputValue('channel').trim();
  updateGuild(interaction.guild.id, d => { d.audit.alertChannel = channel; });
  await interaction.update({ embeds: [auditEmbed(interaction.guild)], components: auditRow(interaction.guild) });
}

export async function handleAuditConfigModal(interaction) {
  const nukeThreshold = parseInt(interaction.fields.getTextInputValue('nukeThreshold')) || 3;
  const nukeWindowMs = (parseFloat(interaction.fields.getTextInputValue('nukeWindowMs')) || 10) * 1000;
  const botAuthChannel = interaction.fields.getTextInputValue('botAuthChannel').trim() || null;
  updateGuild(interaction.guild.id, d => {
    d.audit.nukeThreshold = nukeThreshold;
    d.audit.nukeWindowMs = nukeWindowMs;
    d.audit.botAuthChannel = botAuthChannel;
  });
  await interaction.update({ embeds: [auditEmbed(interaction.guild)], components: auditRow(interaction.guild) });
}

export async function handleAuditToggle(interaction) {
  const key = interaction.values[0];
  updateGuild(interaction.guild.id, d => { d.audit[key] = !d.audit[key]; });
  await interaction.update({ embeds: [auditEmbed(interaction.guild)], components: auditRow(interaction.guild) });
}
