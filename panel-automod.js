import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
  ModalBuilder, TextInputBuilder, TextInputStyle,
  StringSelectMenuBuilder, StringSelectMenuOptionBuilder,
} from 'discord.js';
import { panel, tog, field } from './util-embed.js';
import { getGuild, updateGuild } from './storage.js';

export function automodEmbed(guild) {
  const c = getGuild(guild.id).autoMod;
  return panel('Auto-Mod Configuration')
    .addFields(
      field('Status', tog(c.enabled), false),
      field('Phishing Filter', tog(c.phishingFilter), true),
      field('Scam Detection', tog(c.scamFilter), true),
      field('Invite Filter', tog(c.inviteFilter), true),
      field('Link Filter', tog(c.linkFilter), true),
      field('Caps Filter', tog(c.capsFilter) + ` (${c.capsPercent}%)`, true),
      field('Mention Limit', String(c.mentionLimit), true),
      field('Zalgo Filter', tog(c.zalgoFilter), true),
      field('Emoji Spam', tog(c.emojiFilter) + ` (max ${c.maxEmoji})`, true),
      field('Dupe Msg Filter', tog(c.dupeMsgFilter), true),
      field('Attachment Filter', tog(c.attachmentFilter), true),
      field('Anti-Hoisting', tog(c.antiHoisting), true),
      field('Username Scanner', tog(c.usernameScanner), true),
      field('Impersonation Check', tog(c.impersonationCheck), true),
      field('Word Blacklist', c.wordBlacklist.length ? c.wordBlacklist.join(', ') : 'None', false),
      field('Domain Whitelist', c.domainWhitelist.length ? c.domainWhitelist.join(', ') : 'None', false),
    );
}

export function automodRow(guild) {
  const c = getGuild(guild.id).autoMod;
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('automod_toggle').setLabel(c.enabled ? 'Disable' : 'Enable').setStyle(c.enabled ? ButtonStyle.Danger : ButtonStyle.Success),
      new ButtonBuilder().setCustomId('automod_configure').setLabel('⚙️ Thresholds').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('automod_words').setLabel('📝 Word List').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('panel_back').setLabel('← Back').setStyle(ButtonStyle.Secondary),
    ),
    new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId('automod_toggles')
        .setPlaceholder('Toggle individual filters...')
        .setMinValues(1).setMaxValues(1)
        .addOptions(
          new StringSelectMenuOptionBuilder().setLabel(c.phishingFilter ? '🔴 Disable Phishing Filter' : '🟢 Enable Phishing Filter').setValue('phishingFilter'),
          new StringSelectMenuOptionBuilder().setLabel(c.scamFilter ? '🔴 Disable Scam Detection' : '🟢 Enable Scam Detection').setValue('scamFilter'),
          new StringSelectMenuOptionBuilder().setLabel(c.inviteFilter ? '🔴 Disable Invite Filter' : '🟢 Enable Invite Filter').setValue('inviteFilter'),
          new StringSelectMenuOptionBuilder().setLabel(c.linkFilter ? '🔴 Disable Link Filter' : '🟢 Enable Link Filter').setValue('linkFilter'),
          new StringSelectMenuOptionBuilder().setLabel(c.capsFilter ? '🔴 Disable Caps Filter' : '🟢 Enable Caps Filter').setValue('capsFilter'),
          new StringSelectMenuOptionBuilder().setLabel(c.zalgoFilter ? '🔴 Disable Zalgo Filter' : '🟢 Enable Zalgo Filter').setValue('zalgoFilter'),
          new StringSelectMenuOptionBuilder().setLabel(c.emojiFilter ? '🔴 Disable Emoji Filter' : '🟢 Enable Emoji Filter').setValue('emojiFilter'),
          new StringSelectMenuOptionBuilder().setLabel(c.dupeMsgFilter ? '🔴 Disable Dupe Filter' : '🟢 Enable Dupe Filter').setValue('dupeMsgFilter'),
          new StringSelectMenuOptionBuilder().setLabel(c.attachmentFilter ? '🔴 Disable Attachment Filter' : '🟢 Enable Attachment Filter').setValue('attachmentFilter'),
          new StringSelectMenuOptionBuilder().setLabel(c.antiHoisting ? '🔴 Disable Anti-Hoisting' : '🟢 Enable Anti-Hoisting').setValue('antiHoisting'),
          new StringSelectMenuOptionBuilder().setLabel(c.usernameScanner ? '🔴 Disable Username Scanner' : '🟢 Enable Username Scanner').setValue('usernameScanner'),
          new StringSelectMenuOptionBuilder().setLabel(c.impersonationCheck ? '🔴 Disable Impersonation Check' : '🟢 Enable Impersonation Check').setValue('impersonationCheck'),
        )
    ),
  ];
}

export function automodModal() {
  return new ModalBuilder()
    .setCustomId('automod_modal')
    .setTitle('Auto-Mod: Thresholds')
    .addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('capsPercent').setLabel('Caps % to trigger (e.g. 70)').setStyle(TextInputStyle.Short).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('capsMinLength').setLabel('Min message length for caps check (e.g. 8)').setStyle(TextInputStyle.Short).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('mentionLimit').setLabel('Max @mentions per message (e.g. 5)').setStyle(TextInputStyle.Short).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('maxEmoji').setLabel('Max emojis per message (e.g. 10)').setStyle(TextInputStyle.Short).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('domainWhitelist').setLabel('Whitelisted domains (comma separated)').setStyle(TextInputStyle.Short).setRequired(false)),
    );
}

export function automodWordsModal(guild) {
  const c = getGuild(guild.id).autoMod;
  return new ModalBuilder()
    .setCustomId('automod_words_modal')
    .setTitle('Auto-Mod: Word Blacklist')
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId('wordBlacklist')
          .setLabel('Blacklisted words (comma separated)')
          .setStyle(TextInputStyle.Paragraph)
          .setValue(c.wordBlacklist.join(', '))
          .setRequired(false)
      )
    );
}

export async function handleAutomodModal(interaction) {
  updateGuild(interaction.guild.id, d => {
    d.autoMod.capsPercent = parseInt(interaction.fields.getTextInputValue('capsPercent')) || 70;
    d.autoMod.capsMinLength = parseInt(interaction.fields.getTextInputValue('capsMinLength')) || 8;
    d.autoMod.mentionLimit = parseInt(interaction.fields.getTextInputValue('mentionLimit')) || 5;
    d.autoMod.maxEmoji = parseInt(interaction.fields.getTextInputValue('maxEmoji')) || 10;
    const wl = interaction.fields.getTextInputValue('domainWhitelist');
    d.autoMod.domainWhitelist = wl ? wl.split(',').map(s => s.trim()).filter(Boolean) : [];
  });
  await interaction.update({ embeds: [automodEmbed(interaction.guild)], components: automodRow(interaction.guild) });
}

export async function handleAutomodWordsModal(interaction) {
  const raw = interaction.fields.getTextInputValue('wordBlacklist');
  updateGuild(interaction.guild.id, d => {
    d.autoMod.wordBlacklist = raw ? raw.split(',').map(s => s.trim().toLowerCase()).filter(Boolean) : [];
  });
  await interaction.update({ embeds: [automodEmbed(interaction.guild)], components: automodRow(interaction.guild) });
}

export async function handleAutomodToggle(interaction) {
  const key = interaction.values[0];
  updateGuild(interaction.guild.id, d => { d.autoMod[key] = !d.autoMod[key]; });
  await interaction.update({ embeds: [automodEmbed(interaction.guild)], components: automodRow(interaction.guild) });
}
