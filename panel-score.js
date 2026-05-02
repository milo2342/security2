import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { calculateScore } from './security-score.js';

export async function handleScoreCommand(interaction) {
  const { embed } = calculateScore(interaction.guild);
  await interaction.reply({ embeds: [embed], ephemeral: true });
}

export function scoreRow() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('panel_back').setLabel('← Back').setStyle(ButtonStyle.Secondary),
    ),
  ];
}

export async function showScore(interaction) {
  const { embed } = calculateScore(interaction.guild);
  await interaction.update({ embeds: [embed], components: scoreRow() });
}
