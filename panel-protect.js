import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
  ModalBuilder, TextInputBuilder, TextInputStyle,
  StringSelectMenuBuilder, StringSelectMenuOptionBuilder,
  EmbedBuilder,
} from 'discord.js';
import { panel, tog, field } from './util-embed.js';
import { getGuild, updateGuild } from './storage.js';

export function protectEmbed(guild) {
  const d = getGuild(guild.id);
  const rp = d.roleProtection;
  const cp = d.channelProtection;
  const mr = d.managedRoles;

  return panel('Role & Channel Protection')
    .setDescription(
      'Controls who is allowed to create roles and channels, and enforces a creation rate limit. ' +
      'Anyone who exceeds the limit without an allowed role is automatically punished.\n\n' +
      '**Managed Roles** are created automatically on bot startup and used throughout the security system.'
    )
    .addFields(
      // Role Protection
      field('── Role Protection ──', '\u200b', false),
      field('Status', tog(rp.enabled), true),
      field('Max Creations', `${rp.maxCreations} per ${rp.windowMs / 1000}s`, true),
      field('Action', rp.action.toUpperCase(), true),
      field('Delete on Violation', rp.deleteOnViolation ? 'Yes' : 'No', true),
      field('Allowed Roles', rp.allowedRoleIds.length ? rp.allowedRoleIds.map(id => `<@&${id}>`).join(' ') : 'None (admins only exempt)', false),
      // Channel Protection
      field('── Channel Protection ──', '\u200b', false),
      field('Status', tog(cp.enabled), true),
      field('Max Creations', `${cp.maxCreations} per ${cp.windowMs / 1000}s`, true),
      field('Action', cp.action.toUpperCase(), true),
      field('Delete on Violation', cp.deleteOnViolation ? 'Yes' : 'No', true),
      field('Allowed Roles', cp.allowedRoleIds.length ? cp.allowedRoleIds.map(id => `<@&${id}>`).join(' ') : 'None (admins only exempt)', false),
      // Managed roles
      field('── Managed Roles ──', '\u200b', false),
      field('Muted Member', mr.mutedRoleId ? `<@&${mr.mutedRoleId}>` : '❌ Not created yet', true),
      field('un-verified Member', mr.unverifiedRoleId ? `<@&${mr.unverifiedRoleId}>` : '❌ Not created yet', true),
    );
}

export function protectRow(guild) {
  const d = getGuild(guild.id);
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('protect_role_toggle').setLabel(d.roleProtection.enabled ? 'Disable Role Protection' : 'Enable Role Protection').setStyle(d.roleProtection.enabled ? ButtonStyle.Danger : ButtonStyle.Success),
      new ButtonBuilder().setCustomId('protect_chan_toggle').setLabel(d.channelProtection.enabled ? 'Disable Channel Protection' : 'Enable Channel Protection').setStyle(d.channelProtection.enabled ? ButtonStyle.Danger : ButtonStyle.Success),
      new ButtonBuilder().setCustomId('panel_back').setLabel('← Back').setStyle(ButtonStyle.Secondary),
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('protect_role_configure').setLabel('⚙️ Configure Role Limits').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('protect_chan_configure').setLabel('⚙️ Configure Channel Limits').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('protect_create_roles').setLabel('🎭 Create Managed Roles').setStyle(ButtonStyle.Secondary),
    ),
  ];
}

export function roleProtectModal(guild) {
  const c = getGuild(guild.id).roleProtection;
  return new ModalBuilder()
    .setCustomId('protect_role_modal')
    .setTitle('Configure Role Protection')
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('maxCreations').setLabel('Max role creations allowed (e.g. 3)').setStyle(TextInputStyle.Short).setValue(String(c.maxCreations)).setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('windowMs').setLabel('Time window in seconds (e.g. 60)').setStyle(TextInputStyle.Short).setValue(String(c.windowMs / 1000)).setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('allowedRoleIds').setLabel('Allowed role IDs (comma-separated, may be blank)').setStyle(TextInputStyle.Short).setValue(c.allowedRoleIds.join(', ')).setRequired(false)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('action').setLabel('Action: ban / kick / alert').setStyle(TextInputStyle.Short).setValue(c.action).setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('deleteOnViolation').setLabel('Delete role on violation? yes / no').setStyle(TextInputStyle.Short).setValue(c.deleteOnViolation ? 'yes' : 'no').setRequired(true)
      ),
    );
}

export function chanProtectModal(guild) {
  const c = getGuild(guild.id).channelProtection;
  return new ModalBuilder()
    .setCustomId('protect_chan_modal')
    .setTitle('Configure Channel Protection')
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('maxCreations').setLabel('Max channel creations allowed (e.g. 3)').setStyle(TextInputStyle.Short).setValue(String(c.maxCreations)).setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('windowMs').setLabel('Time window in seconds (e.g. 60)').setStyle(TextInputStyle.Short).setValue(String(c.windowMs / 1000)).setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('allowedRoleIds').setLabel('Allowed role IDs (comma-separated, may be blank)').setStyle(TextInputStyle.Short).setValue(c.allowedRoleIds.join(', ')).setRequired(false)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('action').setLabel('Action: ban / kick / alert').setStyle(TextInputStyle.Short).setValue(c.action).setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('deleteOnViolation').setLabel('Delete channel on violation? yes / no').setStyle(TextInputStyle.Short).setValue(c.deleteOnViolation ? 'yes' : 'no').setRequired(true)
      ),
    );
}

export async function handleRoleProtectModal(interaction) {
  const maxCreations = parseInt(interaction.fields.getTextInputValue('maxCreations')) || 3;
  const windowMs = (parseFloat(interaction.fields.getTextInputValue('windowMs')) || 60) * 1000;
  const raw = interaction.fields.getTextInputValue('allowedRoleIds');
  const allowedRoleIds = raw ? raw.split(',').map(s => s.trim()).filter(Boolean) : [];
  const action = interaction.fields.getTextInputValue('action').toLowerCase();
  const del = interaction.fields.getTextInputValue('deleteOnViolation').toLowerCase();
  updateGuild(interaction.guild.id, d => {
    d.roleProtection.maxCreations = maxCreations;
    d.roleProtection.windowMs = windowMs;
    d.roleProtection.allowedRoleIds = allowedRoleIds;
    d.roleProtection.action = ['ban', 'kick', 'alert'].includes(action) ? action : 'ban';
    d.roleProtection.deleteOnViolation = del === 'yes';
  });
  await interaction.update({ embeds: [protectEmbed(interaction.guild)], components: protectRow(interaction.guild) });
}

export async function handleChanProtectModal(interaction) {
  const maxCreations = parseInt(interaction.fields.getTextInputValue('maxCreations')) || 3;
  const windowMs = (parseFloat(interaction.fields.getTextInputValue('windowMs')) || 60) * 1000;
  const raw = interaction.fields.getTextInputValue('allowedRoleIds');
  const allowedRoleIds = raw ? raw.split(',').map(s => s.trim()).filter(Boolean) : [];
  const action = interaction.fields.getTextInputValue('action').toLowerCase();
  const del = interaction.fields.getTextInputValue('deleteOnViolation').toLowerCase();
  updateGuild(interaction.guild.id, d => {
    d.channelProtection.maxCreations = maxCreations;
    d.channelProtection.windowMs = windowMs;
    d.channelProtection.allowedRoleIds = allowedRoleIds;
    d.channelProtection.action = ['ban', 'kick', 'alert'].includes(action) ? action : 'ban';
    d.channelProtection.deleteOnViolation = del === 'yes';
  });
  await interaction.update({ embeds: [protectEmbed(interaction.guild)], components: protectRow(interaction.guild) });
}

export async function handleCreateManagedRoles(interaction) {
  await interaction.deferReply({ ephemeral: true });
  const guild = interaction.guild;
  const cfg = getGuild(guild.id);
  const results = [];

  // Muted Member role
  let mutedRole = cfg.managedRoles.mutedRoleId ? guild.roles.cache.get(cfg.managedRoles.mutedRoleId) : null;
  if (!mutedRole) mutedRole = guild.roles.cache.find(r => r.name === 'Muted Member');
  if (!mutedRole) {
    try {
      mutedRole = await guild.roles.create({
        name: 'Muted Member',
        color: 0x95a5a6,
        permissions: [],
        reason: 'Security bot: auto-created Muted Member role',
        position: 1,
      });
      results.push(`✅ Created **Muted Member** — ${mutedRole}`);
    } catch (e) {
      results.push(`❌ Failed to create Muted Member: ${e.message}`);
    }
  } else {
    results.push(`ℹ️ **Muted Member** already exists — ${mutedRole}`);
  }

  // un-verified Member role
  let unverifiedRole = cfg.managedRoles.unverifiedRoleId ? guild.roles.cache.get(cfg.managedRoles.unverifiedRoleId) : null;
  if (!unverifiedRole) unverifiedRole = guild.roles.cache.find(r => r.name === 'un-verified Member');
  if (!unverifiedRole) {
    try {
      unverifiedRole = await guild.roles.create({
        name: 'un-verified Member',
        color: 0xe67e22,
        permissions: [],
        reason: 'Security bot: auto-created un-verified Member role',
        position: 1,
      });
      results.push(`✅ Created **un-verified Member** — ${unverifiedRole}`);
    } catch (e) {
      results.push(`❌ Failed to create un-verified Member: ${e.message}`);
    }
  } else {
    results.push(`ℹ️ **un-verified Member** already exists — ${unverifiedRole}`);
  }

  // Save IDs
  updateGuild(guild.id, d => {
    if (mutedRole) d.managedRoles.mutedRoleId = mutedRole.id;
    if (unverifiedRole) d.managedRoles.unverifiedRoleId = unverifiedRole.id;
  });

  const updated = getGuild(guild.id);

  // Apply Muted Member perms to all text channels (deny SendMessages)
  let mutedPermsApplied = 0;
  if (mutedRole) {
    for (const [, ch] of guild.channels.cache) {
      if (!ch.isTextBased?.() || ch.isThread?.()) continue;
      try {
        await ch.permissionOverwrites.edit(mutedRole.id, { SendMessages: false, AddReactions: false, CreatePublicThreads: false, CreatePrivateThreads: false }, { reason: 'Security bot: mute role setup' });
        mutedPermsApplied++;
      } catch {}
    }
    if (mutedPermsApplied > 0) results.push(`🔇 Applied mute overwrites to **${mutedPermsApplied}** channels`);
  }

  await interaction.editReply({
    content: results.join('\n') + `\n\n**Tip:** Assign **Muted Member** to silence a user. Assign **un-verified Member** to restrict unverified users (set channel perms for that role manually as needed).`,
  });
  // Refresh the panel embed
  try {
    await interaction.message.edit({ embeds: [protectEmbed(guild)], components: protectRow(guild) });
  } catch {}
}
