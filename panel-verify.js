import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
  ModalBuilder, TextInputBuilder, TextInputStyle,
} from 'discord.js';
import { panel, tog, field } from './util-embed.js';
import { getGuild, updateGuild } from './storage.js';
import { sendVerificationPanel } from './security-verify.js';

export function verifyEmbed(guild) {
  const c = getGuild(guild.id).verification;
  return panel('Verification Gate Configuration')
    .setDescription('When enabled, new members must click a button to gain access. Pair this with Discord\'s permission system to restrict unverified users.')
    .addFields(
      field('Status', tog(c.enabled), false),
      field('Channel', c.channel ? `<#${c.channel}>` : '❌ Not set', true),
      field('Verified Role', c.role ? `<@&${c.role}>` : '❌ Not set', true),
      field('Type', c.type || 'button', true),
    );
}

export function verifyRow(guild) {
  const c = getGuild(guild.id).verification;
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('verify_toggle').setLabel(c.enabled ? 'Disable' : 'Enable').setStyle(c.enabled ? ButtonStyle.Danger : ButtonStyle.Success),
      new ButtonBuilder().setCustomId('verify_configure').setLabel('⚙️ Configure').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('verify_send').setLabel('📤 Send Panel').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('panel_back').setLabel('← Back').setStyle(ButtonStyle.Secondary),
    ),
  ];
}

export function verifyModal() {
  return new ModalBuilder()
    .setCustomId('verify_modal')
    .setTitle('Configure Verification Gate')
    .addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('channel').setLabel('Verification channel ID').setStyle(TextInputStyle.Short).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('role').setLabel('Verified role ID').setStyle(TextInputStyle.Short).setRequired(true)),
    );
}

export async function handleVerifyModal(interaction) {
  const channel = interaction.fields.getTextInputValue('channel').trim();
  const role = interaction.fields.getTextInputValue('role').trim();
  updateGuild(interaction.guild.id, d => {
    d.verification.channel = channel;
    d.verification.role = role;
  });
  await interaction.update({ embeds: [verifyEmbed(interaction.guild)], components: verifyRow(interaction.guild) });
}

export async function handleVerifySend(interaction) {
  const result = await sendVerificationPanel(interaction.guild);
  if (result.error) return interaction.reply({ content: `❌ ${result.error}`, ephemeral: true });
  await interaction.reply({ content: '✅ Verification panel sent!', ephemeral: true });
}
