import {
  ActionRowBuilder, StringSelectMenuBuilder, StringSelectMenuOptionBuilder,
} from 'discord.js';
import { panel } from './util-embed.js';
import { getGuild } from './storage.js';

export const MAIN_MENU_ID = 'panel_main_select';

export function mainPanelEmbed(guild) {
  const cfg = getGuild(guild.id);
  const s = (label, bool) => `${bool ? '🟢' : '🔴'} ${label}`;
  const mr = cfg.managedRoles;
  return panel('Security Control Panel',
    [
      s('Anti-Spam', cfg.antiSpam.enabled),
      s('Anti-Raid', cfg.antiRaid.enabled),
      s('Auto-Mod', cfg.autoMod.enabled),
      s('Audit & Nuke Protection', cfg.audit.enabled),
      s('Role Protection', cfg.roleProtection.enabled),
      s('Channel Protection', cfg.channelProtection.enabled),
      s('Verification Gate', cfg.verification.enabled),
      s('Warning System', cfg.punishments.enabled),
      s('Event Logging', cfg.logging.enabled),
      `${cfg.lockdown.active ? '🔒' : '🔓'} Lockdown: **${cfg.lockdown.active ? 'ACTIVE' : 'Off'}**`,
      `🎭 Muted Member: ${mr.mutedRoleId ? `<@&${mr.mutedRoleId}>` : '❌ not created'}  |  un-verified: ${mr.unverifiedRoleId ? `<@&${mr.unverifiedRoleId}>` : '❌ not created'}`,
    ].join('\n')
  ).setFooter({ text: 'Use the menu below to configure each module.' });
}

export function mainPanelRow() {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(MAIN_MENU_ID)
      .setPlaceholder('📋  Choose a security module...')
      .addOptions(
        new StringSelectMenuOptionBuilder().setLabel('🚫  Anti-Spam').setValue('spam').setDescription('Rate-limit, dupe detect, thread/reaction spam, slowmode'),
        new StringSelectMenuOptionBuilder().setLabel('🚨  Anti-Raid').setValue('raid').setDescription('Join-rate, alt gate, join-leave cycling detection'),
        new StringSelectMenuOptionBuilder().setLabel('🤖  Auto-Mod').setValue('automod').setDescription('Phishing, scam, links, caps, words, hoisting & more'),
        new StringSelectMenuOptionBuilder().setLabel('🔍  Audit & Nuke Protection').setValue('audit').setDescription('Nuke detect, webhooks, bot auth, dangerous perms'),
        new StringSelectMenuOptionBuilder().setLabel('🛡️  Role & Channel Protection').setValue('protect').setDescription('Limit role/channel creation, set who can create, auto-ban violators'),
        new StringSelectMenuOptionBuilder().setLabel('✅  Verification Gate').setValue('verify').setDescription('Button verification for new members'),
        new StringSelectMenuOptionBuilder().setLabel('⚖️  Warning System').setValue('punish').setDescription('Warn → mute/kick/ban escalation + temp bans'),
        new StringSelectMenuOptionBuilder().setLabel('📋  Event Logging').setValue('logging').setDescription('Log mod actions, joins, deletes, edits, and more'),
        new StringSelectMenuOptionBuilder().setLabel('🔒  Server Lockdown').setValue('lockdown').setDescription('Instantly lock/unlock all channels'),
        new StringSelectMenuOptionBuilder().setLabel('🔐  Security Score').setValue('score').setDescription('Rate your server security 0–100'),
        new StringSelectMenuOptionBuilder().setLabel('📊  Status Overview').setValue('status').setDescription('View all current settings at a glance'),
      )
  );
}
