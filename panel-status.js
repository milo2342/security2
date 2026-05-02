import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { panel, field } from './util-embed.js';
import { getGuild } from './storage.js';

export function statusEmbed(guild) {
  const d = getGuild(guild.id);
  const { antiSpam: as, antiRaid: ar, autoMod: am, verification: v, punishments: p, logging: l, lockdown: ld, audit: au } = d;
  const on = b => b ? '🟢' : '🔴';

  return panel('Security Status Overview')
    .addFields(
      field('Anti-Spam', `${on(as.enabled)} ${as.enabled
        ? `${as.maxMessages}msg/${as.intervalMs/1000}s → **${as.punishment}**${as.slowmodeEnforcer ? ' | Slowmode' : ''}${as.threadSpam ? ' | Threads' : ''}${as.reactionSpam ? ' | Reactions' : ''}`
        : 'Off'}`, false),
      field('Anti-Raid', `${on(ar.enabled)} ${ar.enabled
        ? `${ar.joinThreshold} joins/${ar.joinIntervalMs/1000}s → **${ar.action}** | Alt gate: ${ar.altCheck ? ar.minAccountAgeDays + 'd' : 'off'} | Cycling: ${ar.joinLeaveCycleDetect ? on(true) : on(false)}`
        : 'Off'}`, false),
      field('Auto-Mod', `${on(am.enabled)} ${am.enabled
        ? [
            am.phishingFilter ? '🎣Phishing' : '', am.scamFilter ? '💸Scam' : '',
            am.inviteFilter ? '📨Invites' : '', am.linkFilter ? '🔗Links' : '',
            am.capsFilter ? '🔠Caps' : '', am.zalgoFilter ? '🌀Zalgo' : '',
            am.emojiFilter ? '😀Emoji' : '', am.dupeMsgFilter ? '🔁Dupes' : '',
            am.antiHoisting ? '↑Hoist' : '', am.impersonationCheck ? '🎭Impersonation' : '',
            am.wordBlacklist.length ? `📝${am.wordBlacklist.length}w` : '',
          ].filter(Boolean).join(' | ') || 'No filters on'
        : 'Off'}`, false),
      field('Audit & Nuke', `${on(au.enabled)} ${au.enabled
        ? `Alert: ${au.alertChannel ? `<#${au.alertChannel}>` : '❌ not set'} | Nuke: ${au.nukeProtection ? `≥${au.nukeThreshold} deletes` : 'off'} | Webhooks: ${on(au.webhookAlert)} | BotAuth: ${on(au.botAuthRequired)}`
        : 'Off'}`, false),
      field('Verification', `${on(v.enabled)} ${v.enabled
        ? `Ch: ${v.channel ? `<#${v.channel}>` : '❌'} | Role: ${v.role ? `<@&${v.role}>` : '❌'}`
        : 'Off'}`, false),
      field('Punishments', `${on(p.enabled)} ${p.enabled
        ? Object.entries(p.thresholds).sort((a,b)=>a[0]-b[0]).map(([k,v])=>`${k}w→**${v}**`).join(' | ') || 'No thresholds'
        : 'Off'}`, false),
      field('Logging', `${on(l.enabled)} ${l.enabled ? (l.channel ? `<#${l.channel}>` : '❌ no channel') : 'Off'}`, false),
      field('Lockdown', ld.active ? '🔒 **ACTIVE**' : '🔓 Off', false),
    );
}

export function statusRow() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('panel_back').setLabel('← Back to Panel').setStyle(ButtonStyle.Secondary),
    ),
  ];
}
