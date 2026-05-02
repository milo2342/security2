import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
  ModalBuilder, TextInputBuilder, TextInputStyle,
  StringSelectMenuBuilder, StringSelectMenuOptionBuilder,
} from 'discord.js';
import { panel, tog, field } from './util-embed.js';
import { getGuild, updateGuild } from './storage.js';

export function logEmbed(guild) {
  const c = getGuild(guild.id).logging;
  const ev = c.events || {};
  return panel('Event Logging Configuration')
    .addFields(
      field('Status', tog(c.enabled), false),
      field('Log Channel', c.channel ? `<#${c.channel}>` : '❌ Not set', false),
      field('Message Deletes', tog(ev.messageDelete !== false), true),
      field('Message Edits', tog(ev.messageEdit !== false), true),
      field('Member Joins', tog(ev.memberJoin !== false), true),
      field('Member Leaves', tog(ev.memberLeave !== false), true),
      field('Mod Actions', tog(ev.modAction !== false), true),
      field('Role Changes', tog(ev.roleChange !== false), true),
      field('Channel Changes', tog(ev.channelChange !== false), true),
      field('Webhook Creates', tog(ev.webhookCreate !== false), true),
      field('Bot Adds', tog(ev.botAdd !== false), true),
      field('Nuke Attempts', tog(ev.nukeAttempt !== false), true),
    );
}

export function logRow(guild) {
  const c = getGuild(guild.id).logging;
  const ev = c.events || {};
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('log_toggle').setLabel(c.enabled ? 'Disable' : 'Enable').setStyle(c.enabled ? ButtonStyle.Danger : ButtonStyle.Success),
      new ButtonBuilder().setCustomId('log_channel').setLabel('📌 Set Channel').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('panel_back').setLabel('← Back').setStyle(ButtonStyle.Secondary),
    ),
    new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId('log_event_toggle')
        .setPlaceholder('Toggle individual log events...')
        .setMinValues(1).setMaxValues(1)
        .addOptions(
          new StringSelectMenuOptionBuilder().setLabel('Message Deletes').setValue('messageDelete'),
          new StringSelectMenuOptionBuilder().setLabel('Message Edits').setValue('messageEdit'),
          new StringSelectMenuOptionBuilder().setLabel('Member Joins').setValue('memberJoin'),
          new StringSelectMenuOptionBuilder().setLabel('Member Leaves').setValue('memberLeave'),
          new StringSelectMenuOptionBuilder().setLabel('Mod Actions').setValue('modAction'),
          new StringSelectMenuOptionBuilder().setLabel('Role Changes').setValue('roleChange'),
          new StringSelectMenuOptionBuilder().setLabel('Channel Changes').setValue('channelChange'),
          new StringSelectMenuOptionBuilder().setLabel('Webhook Creates').setValue('webhookCreate'),
          new StringSelectMenuOptionBuilder().setLabel('Bot Adds').setValue('botAdd'),
          new StringSelectMenuOptionBuilder().setLabel('Nuke Attempts').setValue('nukeAttempt'),
        )
    ),
  ];
}

export function logChannelModal() {
  return new ModalBuilder()
    .setCustomId('log_channel_modal')
    .setTitle('Set Log Channel')
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('channel').setLabel('Log channel ID').setStyle(TextInputStyle.Short).setRequired(true)
      )
    );
}

export async function handleLogChannelModal(interaction) {
  const channel = interaction.fields.getTextInputValue('channel').trim();
  updateGuild(interaction.guild.id, d => { d.logging.channel = channel; });
  await interaction.update({ embeds: [logEmbed(interaction.guild)], components: logRow(interaction.guild) });
}

export async function handleLogEventToggle(interaction) {
  const key = interaction.values[0];
  updateGuild(interaction.guild.id, d => {
    if (!d.logging.events) d.logging.events = {};
    d.logging.events[key] = d.logging.events[key] === false ? true : false;
  });
  await interaction.update({ embeds: [logEmbed(interaction.guild)], components: logRow(interaction.guild) });
}
