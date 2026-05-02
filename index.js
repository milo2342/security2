import 'dotenv/config';
import {
  Client, GatewayIntentBits, Partials, Events,
  PermissionFlagsBits, EmbedBuilder, AuditLogEvent,
} from 'discord.js';

import { getGuild, updateGuild, getWarnings, clearWarnings } from './storage.js';

// Security modules
import { handleSpam, handleThreadCreate, handleReactionAdd } from './security-spam.js';
import { handleJoin, trackLeave } from './security-raid.js';
import { handleAutoMod, handleMemberUpdate, scanUsername } from './security-automod.js';
import { handleVerifyButton } from './security-verify.js';
import { warnUser, punish, restoreScheduledTempBans } from './security-punish.js';
import { triggerLockdown, liftLockdown } from './security-lockdown.js';
import {
  handleChannelDelete, handleChannelCreate,
  handleRoleDelete, handleRoleCreate,
  handleWebhookUpdate, handleBotAdd,
  handleRoleUpdate, handleGuildAuditLogEntry,
} from './security-audit.js';
import { calculateScore } from './security-score.js';

// Logging utilities
import {
  logEvent, alertEvent,
  buildDeleteEmbed, buildEditEmbed, buildJoinEmbed, buildLeaveEmbed, buildModEmbed,
} from './util-log.js';

// Panel main
import { mainPanelEmbed, mainPanelRow, MAIN_MENU_ID } from './panel-main.js';

// Panel submodules
import { spamEmbed, spamRow, spamModal, handleSpamModal, handleSpamToggle } from './panel-spam.js';
import { raidEmbed, raidRow, raidModal, handleRaidModal, handleRaidToggle } from './panel-raid.js';
import {
  automodEmbed, automodRow, automodModal, automodWordsModal,
  handleAutomodModal, handleAutomodWordsModal, handleAutomodToggle,
} from './panel-automod.js';
import { verifyEmbed, verifyRow, verifyModal, handleVerifyModal, handleVerifySend } from './panel-verify.js';
import { punishEmbed, punishRow, punishModal, punishClearModal, handlePunishModal, handlePunishClearModal } from './panel-punish.js';
import { logEmbed, logRow, logChannelModal, handleLogChannelModal, handleLogEventToggle } from './panel-log.js';
import { lockdownEmbed, lockdownRow, handleLockdownToggle } from './panel-lockdown.js';
import {
  auditEmbed, auditRow, auditChannelModal, auditConfigModal,
  handleAuditChannelModal, handleAuditConfigModal, handleAuditToggle,
} from './panel-audit.js';
import {
  protectEmbed, protectRow, roleProtectModal, chanProtectModal,
  handleRoleProtectModal, handleChanProtectModal, handleCreateManagedRoles,
} from './panel-protect.js';
import { showScore } from './panel-score.js';
import { statusEmbed, statusRow } from './panel-status.js';

// ─────────────────────────────────────────────────────────────────────────────
const token = process.env.DISCORD_TOKEN;
if (!token) { console.error('❌ Missing DISCORD_TOKEN'); process.exit(1); }

// NOTE: GuildMembers + MessageContent are Privileged Intents.
// Enable them in Discord Developer Portal → Your App → Bot → Privileged Gateway Intents
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildModeration,
  ],
  partials: [Partials.Message, Partials.Channel, Partials.GuildMember, Partials.Reaction, Partials.User],
});

// ─────────────────────────────────────────────────────────────────────────────
//  AUTO-CREATE MANAGED ROLES
// ─────────────────────────────────────────────────────────────────────────────
async function setupManagedRoles(guild) {
  const cfg = getGuild(guild.id);

  // Muted Member
  let mutedRole = cfg.managedRoles.mutedRoleId ? guild.roles.cache.get(cfg.managedRoles.mutedRoleId) : null;
  if (!mutedRole) mutedRole = guild.roles.cache.find(r => r.name === 'Muted Member');
  if (!mutedRole) {
    try {
      mutedRole = await guild.roles.create({
        name: 'Muted Member',
        color: 0x95a5a6,
        permissions: [],
        reason: 'Security bot: auto-created Muted Member role',
      });
      console.log(`[${guild.name}] Created "Muted Member" role`);
      // Apply SendMessages = false to all text channels
      for (const [, ch] of guild.channels.cache) {
        if (!ch.isTextBased?.() || ch.isThread?.()) continue;
        try {
          await ch.permissionOverwrites.edit(mutedRole.id, {
            SendMessages: false, AddReactions: false,
            CreatePublicThreads: false, CreatePrivateThreads: false,
          }, { reason: 'Security bot: mute role channel setup' });
        } catch {}
      }
    } catch (e) {
      console.warn(`[${guild.name}] Could not create Muted Member role:`, e.message);
    }
  }

  // un-verified Member
  let unverifiedRole = cfg.managedRoles.unverifiedRoleId ? guild.roles.cache.get(cfg.managedRoles.unverifiedRoleId) : null;
  if (!unverifiedRole) unverifiedRole = guild.roles.cache.find(r => r.name === 'un-verified Member');
  if (!unverifiedRole) {
    try {
      unverifiedRole = await guild.roles.create({
        name: 'un-verified Member',
        color: 0xe67e22,
        permissions: [],
        reason: 'Security bot: auto-created un-verified Member role',
      });
      console.log(`[${guild.name}] Created "un-verified Member" role`);
    } catch (e) {
      console.warn(`[${guild.name}] Could not create un-verified Member role:`, e.message);
    }
  }

  // Persist IDs
  if (mutedRole || unverifiedRole) {
    updateGuild(guild.id, d => {
      if (mutedRole) d.managedRoles.mutedRoleId = mutedRole.id;
      if (unverifiedRole) d.managedRoles.unverifiedRoleId = unverifiedRole.id;
    });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
//  READY
// ─────────────────────────────────────────────────────────────────────────────
client.once(Events.ClientReady, async c => {
  console.log(`✅ Logged in as ${c.user.tag}`);
  c.user.setActivity('🛡️ Securing the server');

  // Restore temp-ban schedulers
  await restoreScheduledTempBans(c);

  // Auto-create managed roles in all guilds
  for (const [, guild] of c.guilds.cache) {
    try {
      await guild.members.fetchMe(); // ensure bot member is cached
    } catch {}
    await setupManagedRoles(guild);
  }
});

// Also set up managed roles when joining a new guild
client.on(Events.GuildCreate, async guild => {
  await setupManagedRoles(guild);
});

// ─────────────────────────────────────────────────────────────────────────────
//  MESSAGE EVENTS
// ─────────────────────────────────────────────────────────────────────────────
client.on(Events.MessageCreate, async message => {
  if (!message.guild || message.author.bot) return;
  await handleSpam(message);
  await handleAutoMod(message);
});

client.on(Events.MessageDelete, async message => {
  if (!message.guild || message.author?.bot) return;
  await logEvent(message.guild, 'messageDelete', buildDeleteEmbed(message));
});

client.on(Events.MessageUpdate, async (oldMsg, newMsg) => {
  if (!newMsg.guild || newMsg.author?.bot) return;
  if (oldMsg.content === newMsg.content) return;
  await logEvent(newMsg.guild, 'messageEdit', buildEditEmbed(oldMsg, newMsg));
  await handleAutoMod(newMsg);
});

// ─────────────────────────────────────────────────────────────────────────────
//  MEMBER EVENTS
// ─────────────────────────────────────────────────────────────────────────────
client.on(Events.GuildMemberAdd, async member => {
  if (member.user.bot) {
    await handleBotAdd(member);
    return;
  }
  await handleJoin(member);
  await scanUsername(member);
  await logEvent(member.guild, 'memberJoin', buildJoinEmbed(member));
});

client.on(Events.GuildMemberRemove, async member => {
  if (!member.user.bot) {
    trackLeave(member);
    await logEvent(member.guild, 'memberLeave', buildLeaveEmbed(member));
  }
});

client.on(Events.GuildMemberUpdate, async (oldMember, newMember) => {
  await handleMemberUpdate(oldMember, newMember);
});

// ─────────────────────────────────────────────────────────────────────────────
//  REACTIONS
// ─────────────────────────────────────────────────────────────────────────────
client.on(Events.MessageReactionAdd, async (reaction, user) => {
  if (reaction.partial) { try { await reaction.fetch(); } catch { return; } }
  await handleReactionAdd(reaction, user);
});

// ─────────────────────────────────────────────────────────────────────────────
//  THREADS
// ─────────────────────────────────────────────────────────────────────────────
client.on(Events.ThreadCreate, async thread => {
  await handleThreadCreate(thread);
});

// ─────────────────────────────────────────────────────────────────────────────
//  AUDIT / GUILD EVENTS
// ─────────────────────────────────────────────────────────────────────────────
client.on(Events.ChannelCreate, async channel => {
  if (channel.guild) await handleChannelCreate(channel);
});

client.on(Events.ChannelDelete, async channel => {
  if (channel.guild) {
    await logEvent(channel.guild, 'channelChange', new EmbedBuilder()
      .setColor(0xed4245).setTitle('🗑️  Channel Deleted')
      .addFields({ name: 'Channel', value: `#${channel.name} (${channel.id})` })
      .setTimestamp());
    await handleChannelDelete(channel);
  }
});

client.on(Events.RoleCreate, async role => {
  await handleRoleCreate(role);
});

client.on(Events.RoleDelete, async role => {
  await logEvent(role.guild, 'roleChange', new EmbedBuilder()
    .setColor(0xed4245).setTitle('🗑️  Role Deleted')
    .addFields({ name: 'Role', value: `${role.name} (${role.id})` })
    .setTimestamp());
  await handleRoleDelete(role);
});

client.on(Events.RoleUpdate, async (oldRole, newRole) => {
  await handleRoleUpdate(oldRole, newRole);
});

client.on(Events.WebhooksUpdate, async channel => {
  if (channel.guild) await handleWebhookUpdate(channel);
});

client.on(Events.GuildAuditLogEntryCreate, async (entry, guild) => {
  await handleGuildAuditLogEntry(entry, guild);
});

// ─────────────────────────────────────────────────────────────────────────────
//  SLASH COMMANDS + ALL INTERACTIONS
// ─────────────────────────────────────────────────────────────────────────────
client.on(Events.InteractionCreate, async interaction => {
  try {

    // ── /panel ────────────────────────────────────────────────────────────────
    if (interaction.isChatInputCommand() && interaction.commandName === 'panel') {
      return interaction.reply({
        embeds: [mainPanelEmbed(interaction.guild)],
        components: [mainPanelRow()],
        ephemeral: true,
      });
    }

    // ── /warn ─────────────────────────────────────────────────────────────────
    if (interaction.isChatInputCommand() && interaction.commandName === 'warn') {
      const target = interaction.options.getUser('user', true);
      const reason = interaction.options.getString('reason') || 'No reason provided';
      await interaction.deferReply({ ephemeral: true });
      const { count, escalated } = await warnUser(interaction.guild, target, reason, interaction.user.id, client);
      return interaction.editReply({
        content: `⚠️ Warned **${target.tag}** — Warning #${count}${escalated ? ` → Auto-**${escalated}** triggered` : ''}`,
      });
    }

    // ── /warnings ─────────────────────────────────────────────────────────────
    if (interaction.isChatInputCommand() && interaction.commandName === 'warnings') {
      const target = interaction.options.getUser('user', true);
      const warns = getWarnings(interaction.guild.id, target.id);
      if (!warns.length) return interaction.reply({ content: `✅ **${target.tag}** has no warnings.`, ephemeral: true });
      const list = warns.map((w, i) => `**${i+1}.** ${w.reason} — <@${w.modId}> <t:${Math.floor(w.at/1000)}:R>`).join('\n');
      return interaction.reply({
        embeds: [new EmbedBuilder().setColor(0xfee75c).setTitle(`⚠️  Warnings — ${target.tag}`).setDescription(list.slice(0, 4000)).setFooter({ text: `${warns.length} total warning(s)` })],
        ephemeral: true,
      });
    }

    // ── /clearwarns ───────────────────────────────────────────────────────────
    if (interaction.isChatInputCommand() && interaction.commandName === 'clearwarns') {
      const target = interaction.options.getUser('user', true);
      clearWarnings(interaction.guild.id, target.id);
      return interaction.reply({ content: `✅ Cleared all warnings for **${target.tag}**.`, ephemeral: true });
    }

    // ── /lockdown ─────────────────────────────────────────────────────────────
    if (interaction.isChatInputCommand() && interaction.commandName === 'lockdown') {
      const action = interaction.options.getString('action', true);
      const reason = interaction.options.getString('reason') || (action === 'engage' ? 'Manual lockdown via command' : 'Lockdown lifted via command');
      await interaction.deferReply({ ephemeral: true });
      if (action === 'engage') {
        const res = await triggerLockdown(interaction.guild, interaction.user, reason);
        return interaction.editReply({ content: res.alreadyActive ? '❌ Already in lockdown.' : `🔒 Locked **${res.locked}** channels.` });
      } else {
        const res = await liftLockdown(interaction.guild, interaction.user, reason);
        return interaction.editReply({ content: res.notActive ? '❌ Not in lockdown.' : `✅ Unlocked **${res.unlocked}** channels.` });
      }
    }

    // ── /tempban ──────────────────────────────────────────────────────────────
    if (interaction.isChatInputCommand() && interaction.commandName === 'tempban') {
      const target = interaction.options.getUser('user', true);
      const minutes = interaction.options.getInteger('minutes', true);
      const reason = interaction.options.getString('reason') || 'No reason provided';
      await interaction.deferReply({ ephemeral: true });
      await punish(interaction.guild, target, 'tempban', reason, client, 60, minutes);
      await logEvent(interaction.guild, 'modAction', buildModEmbed('tempban', target, interaction.user, `[${minutes}min] ${reason}`));
      return interaction.editReply({ content: `⏱️ Temp-banned **${target.tag}** for **${minutes} minutes**. Reason: ${reason}` });
    }

    // ── /score ────────────────────────────────────────────────────────────────
    if (interaction.isChatInputCommand() && interaction.commandName === 'score') {
      const { embed } = calculateScore(interaction.guild);
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    // ── /purge ────────────────────────────────────────────────────────────────
    if (interaction.isChatInputCommand() && interaction.commandName === 'purge') {
      const amount = interaction.options.getInteger('amount', true);
      const filterUser = interaction.options.getUser('user');
      await interaction.deferReply({ ephemeral: true });
      let messages = await interaction.channel.messages.fetch({ limit: filterUser ? 100 : amount });
      if (filterUser) messages = messages.filter(m => m.author.id === filterUser.id).first(amount);
      const toDelete = messages instanceof Map ? [...messages.values()] : messages;
      const deleted = await interaction.channel.bulkDelete(toDelete.slice(0, 100), true).catch(() => null);
      await logEvent(interaction.guild, 'modAction', buildModEmbed('warn',
        { id: filterUser?.id || 'channel', tag: filterUser ? filterUser.tag : '#' + interaction.channel.name },
        interaction.user, `Purged ${deleted?.size ?? 0} messages`));
      return interaction.editReply({ content: `🗑️ Deleted **${deleted?.size ?? 0}** messages.` });
    }

    // ── /userinfo ─────────────────────────────────────────────────────────────
    if (interaction.isChatInputCommand() && interaction.commandName === 'userinfo') {
      const target = interaction.options.getUser('user', true);
      const member = await interaction.guild.members.fetch(target.id).catch(() => null);
      const warns = getWarnings(interaction.guild.id, target.id);
      const age = Math.floor((Date.now() - target.createdTimestamp) / 86400000);
      const embed = new EmbedBuilder()
        .setColor(0x5865f2).setTitle(`👤  ${target.tag}`)
        .setThumbnail(target.displayAvatarURL({ size: 256 }))
        .addFields(
          { name: 'ID', value: target.id, inline: true },
          { name: 'Account Age', value: `${age} days`, inline: true },
          { name: 'Bot', value: target.bot ? 'Yes' : 'No', inline: true },
          { name: 'Created', value: `<t:${Math.floor(target.createdTimestamp / 1000)}:F>`, inline: false },
          { name: 'Joined Server', value: member ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:F>` : 'Not in server', inline: false },
          { name: 'Roles', value: member ? member.roles.cache.filter(r => r.id !== interaction.guild.id).map(r => `<@&${r.id}>`).slice(0, 10).join(' ') || 'None' : 'N/A', inline: false },
          { name: 'Warnings', value: `${warns.length} warning(s)`, inline: true },
          { name: 'Timeout', value: member?.communicationDisabledUntil ? `<t:${Math.floor(member.communicationDisabledUntilTimestamp / 1000)}:R>` : 'None', inline: true },
        )
        .setFooter({ text: `Risk: ${age < 7 ? '⚠️ New account' : age < 30 ? '⚡ Young account' : '✅ Established'}` })
        .setTimestamp();
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    // ── /timeout ──────────────────────────────────────────────────────────────
    if (interaction.isChatInputCommand() && interaction.commandName === 'timeout') {
      const target = interaction.options.getUser('user', true);
      const minutes = interaction.options.getInteger('minutes', true);
      const reason = interaction.options.getString('reason') || 'No reason provided';
      await interaction.deferReply({ ephemeral: true });
      const member = await interaction.guild.members.fetch(target.id).catch(() => null);
      if (!member) return interaction.editReply({ content: '❌ Member not found.' });
      await member.timeout(minutes * 60 * 1000, reason);
      await logEvent(interaction.guild, 'modAction', buildModEmbed('mute', target, interaction.user, `[${minutes}min] ${reason}`));
      return interaction.editReply({ content: `🔇 Timed out **${target.tag}** for **${minutes} minutes**.` });
    }

    // ── /untimeout ────────────────────────────────────────────────────────────
    if (interaction.isChatInputCommand() && interaction.commandName === 'untimeout') {
      const target = interaction.options.getUser('user', true);
      await interaction.deferReply({ ephemeral: true });
      const member = await interaction.guild.members.fetch(target.id).catch(() => null);
      if (!member) return interaction.editReply({ content: '❌ Member not found.' });
      await member.timeout(null, 'Timeout removed via /untimeout');
      await logEvent(interaction.guild, 'modAction', buildModEmbed('unmute', target, interaction.user, 'Timeout removed'));
      return interaction.editReply({ content: `✅ Removed timeout from **${target.tag}**.` });
    }

    // ── /mute ─────────────────────────────────────────────────────────────────
    if (interaction.isChatInputCommand() && interaction.commandName === 'mute') {
      const target = interaction.options.getUser('user', true);
      const reason = interaction.options.getString('reason') || 'No reason provided';
      await interaction.deferReply({ ephemeral: true });
      const guild = interaction.guild;
      const member = await guild.members.fetch(target.id).catch(() => null);
      if (!member) return interaction.editReply({ content: '❌ Member not found.' });
      const cfg = getGuild(guild.id);
      const mutedRoleId = cfg.managedRoles.mutedRoleId;
      if (!mutedRoleId) return interaction.editReply({ content: '❌ Muted Member role not set up. Go to /panel → Role & Channel Protection → Create Managed Roles.' });
      await member.roles.add(mutedRoleId, reason);
      await logEvent(guild, 'modAction', buildModEmbed('mute', target, interaction.user, reason));
      return interaction.editReply({ content: `🔇 Muted **${target.tag}** with Muted Member role.` });
    }

    // ── /unmute ───────────────────────────────────────────────────────────────
    if (interaction.isChatInputCommand() && interaction.commandName === 'unmute') {
      const target = interaction.options.getUser('user', true);
      await interaction.deferReply({ ephemeral: true });
      const guild = interaction.guild;
      const member = await guild.members.fetch(target.id).catch(() => null);
      if (!member) return interaction.editReply({ content: '❌ Member not found.' });
      const cfg = getGuild(guild.id);
      const mutedRoleId = cfg.managedRoles.mutedRoleId;
      if (!mutedRoleId) return interaction.editReply({ content: '❌ Muted Member role not set up.' });
      await member.roles.remove(mutedRoleId, 'Unmuted via /unmute');
      await logEvent(guild, 'modAction', buildModEmbed('unmute', target, interaction.user, 'Unmuted'));
      return interaction.editReply({ content: `✅ Removed mute from **${target.tag}**.` });
    }

    // ─────────────────────────────────────────────────────────────────────────
    //  PANEL NAVIGATION — Select Menus
    // ─────────────────────────────────────────────────────────────────────────
    if (interaction.isStringSelectMenu() && interaction.customId === MAIN_MENU_ID) {
      const val = interaction.values[0];
      if (val === 'spam')     return interaction.update({ embeds: [spamEmbed(interaction.guild)], components: spamRow(interaction.guild) });
      if (val === 'raid')     return interaction.update({ embeds: [raidEmbed(interaction.guild)], components: raidRow(interaction.guild) });
      if (val === 'automod')  return interaction.update({ embeds: [automodEmbed(interaction.guild)], components: automodRow(interaction.guild) });
      if (val === 'audit')    return interaction.update({ embeds: [auditEmbed(interaction.guild)], components: auditRow(interaction.guild) });
      if (val === 'protect')  return interaction.update({ embeds: [protectEmbed(interaction.guild)], components: protectRow(interaction.guild) });
      if (val === 'verify')   return interaction.update({ embeds: [verifyEmbed(interaction.guild)], components: verifyRow(interaction.guild) });
      if (val === 'punish')   return interaction.update({ embeds: [punishEmbed(interaction.guild)], components: punishRow(interaction.guild) });
      if (val === 'logging')  return interaction.update({ embeds: [logEmbed(interaction.guild)], components: logRow(interaction.guild) });
      if (val === 'lockdown') return interaction.update({ embeds: [lockdownEmbed(interaction.guild)], components: lockdownRow(interaction.guild) });
      if (val === 'score')    return showScore(interaction);
      if (val === 'status')   return interaction.update({ embeds: [statusEmbed(interaction.guild)], components: statusRow() });
    }

    // Sub-menu toggles
    if (interaction.isStringSelectMenu() && interaction.customId === 'automod_toggles')  return handleAutomodToggle(interaction);
    if (interaction.isStringSelectMenu() && interaction.customId === 'spam_toggles')     return handleSpamToggle(interaction);
    if (interaction.isStringSelectMenu() && interaction.customId === 'raid_toggles')     return handleRaidToggle(interaction);
    if (interaction.isStringSelectMenu() && interaction.customId === 'audit_toggles')    return handleAuditToggle(interaction);
    if (interaction.isStringSelectMenu() && interaction.customId === 'log_event_toggle') return handleLogEventToggle(interaction);

    // ─────────────────────────────────────────────────────────────────────────
    //  BUTTONS
    // ─────────────────────────────────────────────────────────────────────────
    if (interaction.isButton()) {
      const id = interaction.customId;

      if (id === 'panel_back') return interaction.update({ embeds: [mainPanelEmbed(interaction.guild)], components: [mainPanelRow()] });

      // Spam
      if (id === 'spam_toggle') { updateGuild(interaction.guild.id, d => { d.antiSpam.enabled = !d.antiSpam.enabled; }); return interaction.update({ embeds: [spamEmbed(interaction.guild)], components: spamRow(interaction.guild) }); }
      if (id === 'spam_configure') return interaction.showModal(spamModal(interaction.guild));

      // Raid
      if (id === 'raid_toggle') { updateGuild(interaction.guild.id, d => { d.antiRaid.enabled = !d.antiRaid.enabled; }); return interaction.update({ embeds: [raidEmbed(interaction.guild)], components: raidRow(interaction.guild) }); }
      if (id === 'raid_configure') return interaction.showModal(raidModal(interaction.guild));

      // AutoMod
      if (id === 'automod_toggle') { updateGuild(interaction.guild.id, d => { d.autoMod.enabled = !d.autoMod.enabled; }); return interaction.update({ embeds: [automodEmbed(interaction.guild)], components: automodRow(interaction.guild) }); }
      if (id === 'automod_configure') return interaction.showModal(automodModal());
      if (id === 'automod_words')     return interaction.showModal(automodWordsModal(interaction.guild));

      // Audit
      if (id === 'audit_toggle') { updateGuild(interaction.guild.id, d => { d.audit.enabled = !d.audit.enabled; }); return interaction.update({ embeds: [auditEmbed(interaction.guild)], components: auditRow(interaction.guild) }); }
      if (id === 'audit_channel')   return interaction.showModal(auditChannelModal());
      if (id === 'audit_configure') return interaction.showModal(auditConfigModal(interaction.guild));

      // Protection
      if (id === 'protect_role_toggle') { updateGuild(interaction.guild.id, d => { d.roleProtection.enabled = !d.roleProtection.enabled; }); return interaction.update({ embeds: [protectEmbed(interaction.guild)], components: protectRow(interaction.guild) }); }
      if (id === 'protect_chan_toggle') { updateGuild(interaction.guild.id, d => { d.channelProtection.enabled = !d.channelProtection.enabled; }); return interaction.update({ embeds: [protectEmbed(interaction.guild)], components: protectRow(interaction.guild) }); }
      if (id === 'protect_role_configure') return interaction.showModal(roleProtectModal(interaction.guild));
      if (id === 'protect_chan_configure') return interaction.showModal(chanProtectModal(interaction.guild));
      if (id === 'protect_create_roles')   return handleCreateManagedRoles(interaction);

      // Verify
      if (id === 'verify_toggle') { updateGuild(interaction.guild.id, d => { d.verification.enabled = !d.verification.enabled; }); return interaction.update({ embeds: [verifyEmbed(interaction.guild)], components: verifyRow(interaction.guild) }); }
      if (id === 'verify_configure') return interaction.showModal(verifyModal());
      if (id === 'verify_send')      return handleVerifySend(interaction);
      if (id === 'verify_button')    return handleVerifyButton(interaction);

      // Punishments
      if (id === 'punish_toggle') { updateGuild(interaction.guild.id, d => { d.punishments.enabled = !d.punishments.enabled; }); return interaction.update({ embeds: [punishEmbed(interaction.guild)], components: punishRow(interaction.guild) }); }
      if (id === 'punish_configure') return interaction.showModal(punishModal(interaction.guild));
      if (id === 'punish_clear')     return interaction.showModal(punishClearModal());

      // Logging
      if (id === 'log_toggle') { updateGuild(interaction.guild.id, d => { d.logging.enabled = !d.logging.enabled; }); return interaction.update({ embeds: [logEmbed(interaction.guild)], components: logRow(interaction.guild) }); }
      if (id === 'log_channel') return interaction.showModal(logChannelModal());

      // Lockdown
      if (id === 'lockdown_trigger') return handleLockdownToggle(interaction);
    }

    // ─────────────────────────────────────────────────────────────────────────
    //  MODALS
    // ─────────────────────────────────────────────────────────────────────────
    if (interaction.isModalSubmit()) {
      const id = interaction.customId;
      if (id === 'spam_modal')            return handleSpamModal(interaction);
      if (id === 'raid_modal')            return handleRaidModal(interaction);
      if (id === 'automod_modal')         return handleAutomodModal(interaction);
      if (id === 'automod_words_modal')   return handleAutomodWordsModal(interaction);
      if (id === 'audit_channel_modal')   return handleAuditChannelModal(interaction);
      if (id === 'audit_config_modal')    return handleAuditConfigModal(interaction);
      if (id === 'protect_role_modal')    return handleRoleProtectModal(interaction);
      if (id === 'protect_chan_modal')    return handleChanProtectModal(interaction);
      if (id === 'verify_modal')          return handleVerifyModal(interaction);
      if (id === 'punish_modal')          return handlePunishModal(interaction);
      if (id === 'punish_clear_modal')    return handlePunishClearModal(interaction);
      if (id === 'log_channel_modal')     return handleLogChannelModal(interaction);
    }

  } catch (err) {
    console.error('Interaction error:', err);
    const msg = { content: `❌ An error occurred: ${err.message}`, ephemeral: true };
    try {
      if (interaction.replied || interaction.deferred) await interaction.followUp(msg);
      else await interaction.reply(msg);
    } catch {}
  }
});

client.on(Events.Error, err => console.error('Discord client error:', err));
process.on('unhandledRejection', err => console.error('Unhandled rejection:', err));
process.on('uncaughtException', err => console.error('Uncaught exception:', err));

client.login(token);
