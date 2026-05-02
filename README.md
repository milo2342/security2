# 🛡️ Security Bot v2

A comprehensive Discord security bot with anti-spam, anti-raid, auto-mod, nuke protection, role/channel protection, verification, warning system, and more — all configurable via a `/panel` command.

---

## Features

- **Anti-Spam** — rate limiting, duplicate detection, thread/reaction spam, auto slowmode
- **Anti-Raid** — join flood detection with auto-lockdown, alt account age gate, join-leave cycling detection
- **Auto-Mod** — phishing/scam URL detection, invite filter, link filter, caps/zalgo/emoji filters, word blacklist, anti-hoisting, impersonation detection
- **Audit & Nuke Protection** — detects mass deletions, auto-bans executor + locks server, webhook/bot alerts, dangerous perm grants
- **Role & Channel Protection** — limit creations per time window, allowlist of trusted roles, auto-ban violators
- **Verification Gate** — button-click verification with configurable role assignment
- **Warning System** — multi-threshold escalation (warn → mute → kick → tempban → ban), temp bans with auto-unban
- **Event Logging** — 10+ event types logged to a channel
- **Server Lockdown** — instantly lock/unlock all channels
- **Security Score** — 0–100 score rating your server across 25 security criteria
- **Managed Roles** — auto-creates `Muted Member` and `un-verified Member` roles on startup

---

## Setup

### 1. Prerequisites

- [Node.js](https://nodejs.org/) v18 or higher
- A [Discord Application & Bot](https://discord.com/developers/applications)

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

Open `.env` and set:

| Variable | Description |
|---|---|
| `DISCORD_TOKEN` | Your bot's token (Bot tab in Dev Portal) |
| `DISCORD_CLIENT_ID` | Your application's Client ID |
| `DISCORD_GUILD_ID` | *(Optional)* A single guild ID for instant command registration during development |

### 4. Enable Privileged Gateway Intents

In the [Discord Developer Portal](https://discord.com/developers/applications):

1. Select your application → **Bot**
2. Under **Privileged Gateway Intents**, enable:
   - ✅ **Server Members Intent**
   - ✅ **Message Content Intent**
3. Click **Save Changes**

### 5. Invite the bot to your server

Generate an invite URL in the Developer Portal → **OAuth2 → URL Generator**:

- **Scopes:** `bot`, `applications.commands`
- **Bot Permissions:** `Administrator` *(recommended for full functionality)*

### 6. Register slash commands

```bash
npm run deploy
```

> If `DISCORD_GUILD_ID` is set, commands register instantly to that guild. Without it, global commands take up to 1 hour to propagate.

### 7. Start the bot

```bash
npm start
```

---

## Commands

| Command | Description | Permission |
|---|---|---|
| `/panel` | Open the security control panel | Manage Server |
| `/warn @user [reason]` | Warn a member | Moderate Members |
| `/warnings @user` | View a member's warnings | Moderate Members |
| `/clearwarns @user` | Clear all warnings | Moderate Members |
| `/mute @user [reason]` | Apply Muted Member role | Moderate Members |
| `/unmute @user` | Remove Muted Member role | Moderate Members |
| `/timeout @user <minutes> [reason]` | Discord timeout | Moderate Members |
| `/untimeout @user` | Remove timeout | Moderate Members |
| `/tempban @user <minutes> [reason]` | Temporarily ban | Ban Members |
| `/lockdown engage/lift [reason]` | Lock/unlock all channels | Manage Server |
| `/purge <amount> [@user]` | Bulk delete messages | Manage Messages |
| `/userinfo @user` | View user details & risk level | Moderate Members |
| `/score` | View server security score | Manage Server |

---

## Panel Modules

Open `/panel` in Discord to access these modules:

- 🚫 **Anti-Spam** — rate limits, dupe detection, thread/reaction spam, slowmode enforcer
- 🚨 **Anti-Raid** — join flood, alt gate, join-leave cycling
- 🤖 **Auto-Mod** — phishing, scam, links, caps, words, hoisting & more (12 toggles)
- 🔍 **Audit & Nuke Protection** — nuke detect, webhooks, bot auth, dangerous perms
- 🛡️ **Role & Channel Protection** — creation limits, allowed roles, auto-ban
- ✅ **Verification Gate** — button verification for new members
- ⚖️ **Warning System** — warn thresholds, temp bans
- 📋 **Event Logging** — 10 event types
- 🔒 **Server Lockdown** — instant lock/unlock
- 🔐 **Security Score** — server security rating
- 📊 **Status Overview** — all settings at a glance

---

## Project Structure

```
security-bot/
├── src/
│   ├── index.js          # Main bot entry point
│   ├── deploy.js         # Slash command registration
│   ├── storage.js        # Guild config persistence
│   ├── security/         # Security enforcement modules
│   │   ├── audit.js      # Nuke protection, role/channel guards, webhook monitor
│   │   ├── automod.js    # Message content filtering
│   │   ├── lockdown.js   # Channel lockdown/restore
│   │   ├── punish.js     # Warning escalation & temp bans
│   │   ├── raid.js       # Join rate & alt detection
│   │   ├── score.js      # Security score calculator
│   │   ├── spam.js       # Spam rate limiting
│   │   └── verify.js     # Button verification handler
│   ├── panel/            # Discord panel UI (embeds, modals, rows)
│   └── util/             # Shared utilities (embeds, logging, phishing DB)
├── data/                 # Guild configs (auto-created, gitignored)
├── .env                  # Your secrets (gitignored)
├── .env.example          # Template
└── package.json
```

---

## Data Storage

Guild configurations are stored as JSON files in the `data/` directory. Each guild gets its own file: `data/<guildId>.json`. This directory is gitignored and created automatically on startup.

---

## License

MIT
