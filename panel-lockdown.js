import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { panel, field } from './util-embed.js';
import { getGuild } from './storage.js';
import { triggerLockdown, liftLockdown } from './security-lockdown.js';

export function lockdownEmbed(guild) {
  const c = getGuild(guild.id).lockdown;
  return panel('Server Lockdown')
    .setDescription(c.active
      ? '🔒 **The server is currently in LOCKDOWN.** All text channels are locked for @everyone. Click **Lift Lockdown** to restore normal access.'
      : 'When engaged, lockdown denies @everyone the ability to send messages in **all** text channels simultaneously. Use in emergencies: raids, nuke attempts, or coordinated attacks.\n\nThe original per-channel permissions are saved and restored when you lift lockdown.')
    .addFields(
      field('Status', c.active ? '🔒 **LOCKED DOWN**' : '🔓 Normal operation', false),
      field('Channels Locked', c.active ? String(Object.keys(c.savedPerms || {}).length) : 'N/A', true),
    );
}

export function lockdownRow(guild) {
  const c = getGuild(guild.id).lockdown;
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('lockdown_trigger')
        .setLabel(c.active ? '🔓 Lift Lockdown' : '🔒 Engage Lockdown')
        .setStyle(c.active ? ButtonStyle.Success : ButtonStyle.Danger),
      new ButtonBuilder().setCustomId('panel_back').setLabel('← Back').setStyle(ButtonStyle.Secondary),
    ),
  ];
}

export async function handleLockdownToggle(interaction) {
  const cfg = getGuild(interaction.guild.id);
  let msg;
  if (cfg.lockdown.active) {
    const res = await liftLockdown(interaction.guild, interaction.user, 'Manual: lifted via panel');
    msg = res.notActive ? '❌ Lockdown was not active.' : `✅ Lockdown lifted — restored ${res.unlocked} channels.`;
  } else {
    const res = await triggerLockdown(interaction.guild, interaction.user, 'Manual: engaged via panel');
    msg = res.alreadyActive ? '❌ Already in lockdown.' : `🔒 Locked ${res.locked} channels.`;
  }
  await interaction.update({ embeds: [lockdownEmbed(interaction.guild)], components: lockdownRow(interaction.guild) });
  await interaction.followUp({ content: msg, ephemeral: true });
}
