import { getGuild } from './storage.js';
import { buildScoreEmbed } from './util-log.js';

export function calculateScore(guild) {
  const cfg = getGuild(guild.id);
  const items = [];
  let score = 0;

  function check(label, value, pts, desc) {
    const icon = value ? '✅' : '❌';
    items.push(`${icon} **${label}** — ${desc}`);
    if (value) score += pts;
  }

  // Anti-spam (10pts)
  check('Anti-Spam', cfg.antiSpam.enabled, 8, `${cfg.antiSpam.enabled ? `${cfg.antiSpam.maxMessages}msg/${cfg.antiSpam.intervalMs/1000}s → ${cfg.antiSpam.punishment}` : 'Not enabled'}`);
  check('Slowmode Enforcer', cfg.antiSpam.slowmodeEnforcer, 2, 'Auto-applies slowmode on high traffic');

  // Anti-raid (15pts)
  check('Anti-Raid', cfg.antiRaid.enabled, 8, `${cfg.antiRaid.enabled ? `${cfg.antiRaid.joinThreshold} joins/${cfg.antiRaid.joinIntervalMs/1000}s` : 'Not enabled'}`);
  check('Alt Account Gate', cfg.antiRaid.altCheck, 5, `Min ${cfg.antiRaid.minAccountAgeDays} day account age`);
  check('Join-Leave Cycling', cfg.antiRaid.joinLeaveCycleDetect, 2, 'Detects ban evasion via rejoin cycling');

  // Auto-mod (20pts)
  check('Auto-Mod', cfg.autoMod.enabled, 3, 'Master switch');
  check('Phishing Filter', cfg.autoMod.phishingFilter, 5, 'Blocks known phishing domains');
  check('Scam Detection', cfg.autoMod.scamFilter, 4, 'Blocks free nitro scams & social engineering');
  check('Invite Filter', cfg.autoMod.inviteFilter, 2, 'Blocks unauthorized Discord invites');
  check('Link Filter', cfg.autoMod.linkFilter, 2, 'Blocks external links');
  check('Word Blacklist', cfg.autoMod.wordBlacklist?.length > 0, 2, `${cfg.autoMod.wordBlacklist?.length || 0} words blocked`);
  check('Anti-Hoisting', cfg.autoMod.antiHoisting, 1, 'Prevents @everyone list manipulation');
  check('Impersonation Check', cfg.autoMod.impersonationCheck, 1, 'Detects nickname impersonation of staff');

  // Audit & Nuke Protection (20pts)
  check('Audit/Alert System', cfg.audit.enabled, 5, 'Security alerts for dangerous actions');
  check('Nuke Protection', cfg.audit.nukeProtection, 8, `Bans on ≥${cfg.audit.nukeThreshold} rapid deletes`);
  check('Webhook Monitoring', cfg.audit.webhookAlert, 3, 'Alerts on webhook creation');
  check('Dangerous Permission Alerts', cfg.audit.dangerousPermAlert, 2, 'Alerts when roles get dangerous perms');
  check('Bot Authorization', cfg.audit.botAuthRequired, 2, 'Requires approval for new bots');

  // Verification (10pts)
  check('Verification Gate', cfg.verification.enabled, 5, cfg.verification.channel ? `Channel: <#${cfg.verification.channel}>` : 'Not configured');
  check('Verification Role', cfg.verification.enabled && !!cfg.verification.role, 5, cfg.verification.role ? `Role: <@&${cfg.verification.role}>` : 'Role not set');

  // Logging (10pts)
  check('Event Logging', cfg.logging.enabled, 5, cfg.logging.channel ? `Channel: <#${cfg.logging.channel}>` : 'No channel set');
  check('Mod Action Logging', cfg.logging.enabled && cfg.logging.events?.modAction !== false, 3, 'Logs all moderation actions');
  check('Join/Leave Logging', cfg.logging.enabled && (cfg.logging.events?.memberJoin !== false), 2, 'Logs member join/leave events');

  // Punishments (10pts)
  check('Warning System', cfg.punishments.enabled, 5, `Escalation: ${Object.entries(cfg.punishments.thresholds || {}).map(([k,v])=>`${k}w→${v}`).join(', ') || 'not configured'}`);
  check('Auto-Escalation', cfg.punishments.enabled && Object.keys(cfg.punishments.thresholds || {}).length >= 3, 5, '3+ escalation levels');

  // Thread & Reaction spam (5pts)
  check('Thread Spam Protection', cfg.antiSpam.threadSpam, 2, 'Limits rapid thread creation');
  check('Reaction Spam Protection', cfg.antiSpam.reactionSpam, 3, 'Limits reaction spam');

  const capped = Math.min(100, score);
  return { score: capped, items, embed: buildScoreEmbed(guild, capped, items) };
}
