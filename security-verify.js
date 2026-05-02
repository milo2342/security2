import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } from 'discord.js';
import { getGuild } from './storage.js';

export async function sendVerificationPanel(guild) {
  const cfg = getGuild(guild.id).verification;
  if (!cfg.enabled || !cfg.channel) return { error: 'Verification not configured. Enable it and set a channel first.' };
  const ch = guild.channels.cache.get(cfg.channel);
  if (!ch?.isTextBased()) return { error: 'Channel not found or not a text channel.' };

  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('🔐  Server Verification')
    .setDescription('Welcome! Click the button below to verify yourself and gain access to the server.')
    .addFields({ name: 'Why verify?', value: 'Verification helps protect our community against bots and raiders.' })
    .setFooter({ text: guild.name })
    .setTimestamp();

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('verify_button').setLabel('✅  Verify Me').setStyle(ButtonStyle.Success)
  );

  await ch.send({ embeds: [embed], components: [row] });
  return { ok: true };
}

export async function handleVerifyButton(interaction) {
  const cfg = getGuild(interaction.guild.id).verification;
  if (!cfg.enabled || !cfg.role) {
    return interaction.reply({ content: '❌ Verification is not configured properly.', ephemeral: true });
  }
  const member = interaction.member;
  if (member.roles.cache.has(cfg.role)) {
    return interaction.reply({ content: '✅ You are already verified!', ephemeral: true });
  }
  try {
    await member.roles.add(cfg.role, 'Passed verification gate');
    await interaction.reply({ content: '✅ You have been verified! Welcome to the server.', ephemeral: true });
  } catch (e) {
    await interaction.reply({ content: `❌ Failed to assign role: ${e.message}`, ephemeral: true });
  }
}
