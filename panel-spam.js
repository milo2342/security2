import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
  ModalBuilder, TextInputBuilder, TextInputStyle,
  StringSelectMenuBuilder, StringSelectMenuOptionBuilder,
} from 'discord.js';
import { panel, tog, field } from './util-embed.js';
import { getGuild, updateGuild } from './storage.js';

export function spamEmbed(guild) {
  const c = getGuild(guild.id).antiSpam;
  return panel('Anti-Spam Configuration')
    .setDescription('Prevents message spam, duplicate messages, thread spam, reaction spam, and auto-applies slowmode when channels get flooded.')
    .addFields(
      field('Status', tog(c.enabled), false),
      field('Max Messages', String(c.maxMessages), true),
      field('Interval', c.intervalMs / 1000 + 's', true),
      field('Punishment', c.punishment, true),
      field('Mute Duration', c.muteDuration + 'min', true),
      field('Warn Before Punish', c.warnBeforePunish ? 'Yes' : 'No', true),
      field('Thread Spam', tog(c.threadSpam) + ` (max ${c.maxThreads}/${c.threadIntervalMs/1000}s)`, true),
      field('Reaction Spam', tog(c.reactionSpam) + ` (max ${c.maxReactions}/${c.reactionIntervalMs/1000}s)`, true),
      field('Slowmode Enforcer', tog(c.slowmodeEnforcer) + ` (${c.slowmodeThreshold}msg/5s → ${c.slowmodeSeconds}s)`, true),
      field('Exempt Channels', c.exemptChannels.length ? c.exemptChannels.map(id => `<#${id}>`).join(' ') : 'None', false),
      field('Exempt Roles', c.exemptRoles.length ? c.exemptRoles.map(id => `<@&${id}>`).join(' ') : 'None', false),
    );
}

export function spamRow(guild) {
  const c = getGuild(guild.id).antiSpam;
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('spam_toggle').setLabel(c.enabled ? 'Disable' : 'Enable').setStyle(c.enabled ? ButtonStyle.Danger : ButtonStyle.Success),
      new ButtonBuilder().setCustomId('spam_configure').setLabel('⚙️ Configure').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('panel_back').setLabel('← Back').setStyle(ButtonStyle.Secondary),
    ),
    new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId('spam_toggles')
        .setPlaceholder('Toggle individual spam features...')
        .setMinValues(1).setMaxValues(1)
        .addOptions(
          new StringSelectMenuOptionBuilder().setLabel(c.threadSpam ? '🔴 Disable Thread Spam' : '🟢 Enable Thread Spam').setValue('threadSpam'),
          new StringSelectMenuOptionBuilder().setLabel(c.reactionSpam ? '🔴 Disable Reaction Spam' : '🟢 Enable Reaction Spam').setValue('reactionSpam'),
          new StringSelectMenuOptionBuilder().setLabel(c.slowmodeEnforcer ? '🔴 Disable Slowmode Enforcer' : '🟢 Enable Slowmode Enforcer').setValue('slowmodeEnforcer'),
          new StringSelectMenuOptionBuilder().setLabel(c.warnBeforePunish ? '🔴 Disable Warn Before Punish' : '🟢 Enable Warn Before Punish').setValue('warnBeforePunish'),
        )
    ),
  ];
}

export function spamModal(guild) {
  const c = getGuild(guild.id).antiSpam;
  return new ModalBuilder()
    .setCustomId('spam_modal')
    .setTitle('Configure Anti-Spam')
    .addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('maxMessages').setLabel('Max messages per interval (e.g. 5)').setStyle(TextInputStyle.Short).setValue(String(c.maxMessages)).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('intervalMs').setLabel('Interval in seconds (e.g. 5)').setStyle(TextInputStyle.Short).setValue(String(c.intervalMs/1000)).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('punishment').setLabel('Punishment: warn / mute / kick / ban / tempban').setStyle(TextInputStyle.Short).setValue(c.punishment).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('muteDuration').setLabel('Mute duration in minutes (e.g. 10)').setStyle(TextInputStyle.Short).setValue(String(c.muteDuration)).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('slowmodeThreshold').setLabel('Slowmode trigger: msgs/5s (e.g. 10)').setStyle(TextInputStyle.Short).setValue(String(c.slowmodeThreshold)).setRequired(false)),
    );
}

export async function handleSpamModal(interaction) {
  const maxMessages = parseInt(interaction.fields.getTextInputValue('maxMessages')) || 5;
  const intervalMs = (parseFloat(interaction.fields.getTextInputValue('intervalMs')) || 5) * 1000;
  const punishment = interaction.fields.getTextInputValue('punishment').toLowerCase();
  const validPunishments = ['warn', 'mute', 'kick', 'ban', 'tempban'];
  const muteDuration = parseInt(interaction.fields.getTextInputValue('muteDuration')) || 10;
  const slowmodeThreshold = parseInt(interaction.fields.getTextInputValue('slowmodeThreshold')) || 10;

  updateGuild(interaction.guild.id, d => {
    d.antiSpam.maxMessages = maxMessages;
    d.antiSpam.intervalMs = intervalMs;
    d.antiSpam.punishment = validPunishments.includes(punishment) ? punishment : 'mute';
    d.antiSpam.muteDuration = muteDuration;
    d.antiSpam.slowmodeThreshold = slowmodeThreshold;
  });

  await interaction.update({ embeds: [spamEmbed(interaction.guild)], components: spamRow(interaction.guild) });
}

export async function handleSpamToggle(interaction) {
  const key = interaction.values[0];
  updateGuild(interaction.guild.id, d => { d.antiSpam[key] = !d.antiSpam[key]; });
  await interaction.update({ embeds: [spamEmbed(interaction.guild)], components: spamRow(interaction.guild) });
}
