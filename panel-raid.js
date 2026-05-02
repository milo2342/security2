import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
  ModalBuilder, TextInputBuilder, TextInputStyle,
  StringSelectMenuBuilder, StringSelectMenuOptionBuilder,
} from 'discord.js';
import { panel, tog, field } from './util-embed.js';
import { getGuild, updateGuild } from './storage.js';

export function raidEmbed(guild) {
  const c = getGuild(guild.id).antiRaid;
  return panel('Anti-Raid Configuration')
    .setDescription('Protects against coordinated join attacks, alt accounts, and ban-evaders who repeatedly join and leave.')
    .addFields(
      field('Status', tog(c.enabled), false),
      field('Join Threshold', String(c.joinThreshold), true),
      field('Join Interval', c.joinIntervalMs / 1000 + 's', true),
      field('Raid Action', c.action, true),
      field('Alt Detection', tog(c.altCheck), true),
      field('Min Account Age', c.minAccountAgeDays + ' days', true),
      field('Alt Action', c.altAction, true),
      field('Join-Leave Cycling', tog(c.joinLeaveCycleDetect), true),
      field('Cycle Threshold', `${c.joinLeaveCycleThreshold} rejoins`, true),
      field('Cycle Window', c.joinLeaveCycleWindowMs / 60000 + ' min', true),
    );
}

export function raidRow(guild) {
  const c = getGuild(guild.id).antiRaid;
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('raid_toggle').setLabel(c.enabled ? 'Disable' : 'Enable').setStyle(c.enabled ? ButtonStyle.Danger : ButtonStyle.Success),
      new ButtonBuilder().setCustomId('raid_configure').setLabel('⚙️ Configure').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('panel_back').setLabel('← Back').setStyle(ButtonStyle.Secondary),
    ),
    new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId('raid_toggles')
        .setPlaceholder('Toggle individual raid features...')
        .setMinValues(1).setMaxValues(1)
        .addOptions(
          new StringSelectMenuOptionBuilder().setLabel(c.altCheck ? '🔴 Disable Alt Detection' : '🟢 Enable Alt Detection').setValue('altCheck'),
          new StringSelectMenuOptionBuilder().setLabel(c.joinLeaveCycleDetect ? '🔴 Disable Cycle Detection' : '🟢 Enable Cycle Detection').setValue('joinLeaveCycleDetect'),
        )
    ),
  ];
}

export function raidModal(guild) {
  const c = getGuild(guild.id).antiRaid;
  return new ModalBuilder()
    .setCustomId('raid_modal')
    .setTitle('Configure Anti-Raid')
    .addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('joinThreshold').setLabel('Join threshold (e.g. 10)').setStyle(TextInputStyle.Short).setValue(String(c.joinThreshold)).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('joinIntervalMs').setLabel('Interval in seconds (e.g. 10)').setStyle(TextInputStyle.Short).setValue(String(c.joinIntervalMs/1000)).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('action').setLabel('Raid action: lockdown / kick / ban').setStyle(TextInputStyle.Short).setValue(c.action).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('minAccountAgeDays').setLabel('Min account age in days (e.g. 7)').setStyle(TextInputStyle.Short).setValue(String(c.minAccountAgeDays)).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('altAction').setLabel('Alt action: kick / ban').setStyle(TextInputStyle.Short).setValue(c.altAction).setRequired(true)),
    );
}

export async function handleRaidModal(interaction) {
  updateGuild(interaction.guild.id, d => {
    d.antiRaid.joinThreshold = parseInt(interaction.fields.getTextInputValue('joinThreshold')) || 10;
    d.antiRaid.joinIntervalMs = (parseFloat(interaction.fields.getTextInputValue('joinIntervalMs')) || 10) * 1000;
    const action = interaction.fields.getTextInputValue('action').toLowerCase();
    d.antiRaid.action = ['lockdown','kick','ban'].includes(action) ? action : 'lockdown';
    d.antiRaid.minAccountAgeDays = parseInt(interaction.fields.getTextInputValue('minAccountAgeDays')) || 7;
    const altA = interaction.fields.getTextInputValue('altAction').toLowerCase();
    d.antiRaid.altAction = ['kick','ban'].includes(altA) ? altA : 'kick';
  });
  await interaction.update({ embeds: [raidEmbed(interaction.guild)], components: raidRow(interaction.guild) });
}

export async function handleRaidToggle(interaction) {
  const key = interaction.values[0];
  updateGuild(interaction.guild.id, d => { d.antiRaid[key] = !d.antiRaid[key]; });
  await interaction.update({ embeds: [raidEmbed(interaction.guild)], components: raidRow(interaction.guild) });
}
