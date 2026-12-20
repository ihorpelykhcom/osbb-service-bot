import type { Bot, Context } from 'grammy';
import { isAdmin } from '../../config/env.ts';
import type { AppConfig } from '../../config/env.ts';
import type { CommunityRepo } from './repository.ts';
import type { ResidentsRepo } from '../residents/repository.ts';
import type { PollRow } from '../../shared/types.ts';
import { escapeHtml, safeAnswerCallback, truncateTelegramHtml } from '../../shared/utils.ts';
import { parsePollInput, renderProgressBar } from '../../shared/validation.ts';
import { pollResultsKeyboard, pollVoteKeyboard } from '../keyboards.ts';

function parseOptions(optionsJson: string): string[] {
  try {
    const parsed = JSON.parse(optionsJson) as unknown;
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

async function formatPollResultsText(communityRepo: CommunityRepo, poll: PollRow): Promise<string> {
  const options = parseOptions(poll.options_json);
  const counts = await communityRepo.getPollCounts(poll.id);
  const countMap = new Map<number, number>();
  let total = 0;
  for (const row of counts) {
    countMap.set(row.option_index, row.votes);
    total += row.votes;
  }

  const lines = options.map((option, index) => {
    const votes = countMap.get(index) ?? 0;
    const { bar, percent } = renderProgressBar(votes, total, 10);
    return `${escapeHtml(option)}\n<code>${bar}</code> ${percent}% (${votes})`;
  });

  const statusTag = poll.is_active ? '🟢 Активне' : '🔒 Закрите';
  return truncateTelegramHtml(
    [`🗳 <b>${escapeHtml(poll.question)}</b>`, statusTag, '', ...lines, '', `Всього голосів: <b>${total}</b>`].join(
      '\n',
    ),
  );
}

export async function showPolls(
  ctx: Context,
  deps: { communityRepo: CommunityRepo; config: AppConfig },
): Promise<void> {
  const userId = ctx.from?.id;
  if (!userId) return;
  const admin = isAdmin(deps.config, userId);
  const polls = await deps.communityRepo.listActivePolls(5);

  if (polls.length === 0) {
    await ctx.reply(
      admin
        ? '🗳 Активних голосувань немає. Створіть нове командою /new_poll.'
        : '🗳 Наразі активних голосувань немає.',
    );
    return;
  }

  for (const poll of polls) {
    const options = parseOptions(poll.options_json);
    const existingVote = await deps.communityRepo.getUserVote(poll.id, userId);
    if (existingVote !== null) {
      const resultsText = await formatPollResultsText(deps.communityRepo, poll);
      await ctx.reply(`${resultsText}\n\n✅ Ви вже проголосували.`, {
        parse_mode: 'HTML',
        reply_markup: pollResultsKeyboard(poll.id, poll.is_active === 1, admin),
      });
    } else {
      await ctx.reply(
        `🗳 <b>${escapeHtml(poll.question)}</b>\n\nОберіть один варіант відповіді:`,
        {
          parse_mode: 'HTML',
          reply_markup: pollVoteKeyboard(poll.id, options, admin),
        },
      );
    }
  }
}

export async function handleAdminPollSessionText(
  ctx: Context,
  deps: { residentsRepo: ResidentsRepo; communityRepo: CommunityRepo },
  step: string,
  text: string,
): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId || step !== 'payload') return false;
  const parsed = parsePollInput(text);
  if (!parsed) {
    await ctx.reply(
      'Некоректний формат. Надішліть 2 рядки:\n1-й рядок — питання\n2-й рядок — варіанти через кому (від 2 до 8).',
    );
    return true;
  }
  const poll = await deps.communityRepo.createPoll(parsed.question, parsed.options, userId);
  await deps.residentsRepo.clearSession(userId);
  await ctx.reply(
    `✅ Голосування #${poll.id} створено:\n<b>${escapeHtml(poll.question)}</b>\nВаріантів: ${parsed.options.length}`,
    { parse_mode: 'HTML' },
  );
  return true;
}

export function registerPollHandlers(
  bot: Bot,
  deps: { residentsRepo: ResidentsRepo; communityRepo: CommunityRepo; config: AppConfig },
): void {
  bot.command('new_poll', async (ctx) => {
    if (!isAdmin(deps.config, ctx.from?.id)) {
      await ctx.reply('Команда доступна лише адміністраторам ОСББ.');
      return;
    }
    await deps.residentsRepo.setSession(ctx.from!.id, 'admin_poll', 'payload', {});
    await ctx.reply(
      '🗳 Надішліть нове голосування у форматі:\n\n<code>Питання голосування?\nВаріант 1, Варіант 2, Варіант 3</code>\n\nДля скасування: /cancel',
      { parse_mode: 'HTML' },
    );
  });

  bot.callbackQuery(/^poll:vote:(\d+):(\d+)$/, async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId) return;
    const pollId = Number(ctx.match[1]);
    const optionIndex = Number(ctx.match[2]);
    const poll = await deps.communityRepo.getPoll(pollId);
    if (!poll || !poll.is_active) {
      await safeAnswerCallback(ctx, { text: 'Голосування вже закрито.', show_alert: true });
      return;
    }
    const options = parseOptions(poll.options_json);
    if (optionIndex < 0 || optionIndex >= options.length) {
      await safeAnswerCallback(ctx, { text: 'Некоректний варіант.' });
      return;
    }
    const voted = await deps.communityRepo.tryVote(pollId, userId, optionIndex);
    await safeAnswerCallback(ctx, {
      text: voted ? 'Ваш голос зараховано!' : 'Ви вже голосували у цьому опитуванні.',
      show_alert: !voted,
    });
    const text = await formatPollResultsText(deps.communityRepo, poll);
    await ctx
      .editMessageText(text, {
        parse_mode: 'HTML',
        reply_markup: pollResultsKeyboard(poll.id, poll.is_active === 1, isAdmin(deps.config, userId)),
      })
      .catch(() => {});
  });

  bot.callbackQuery(/^poll:results:(\d+)$/, async (ctx) => {
    await safeAnswerCallback(ctx);
    const poll = await deps.communityRepo.getPoll(Number(ctx.match[1]));
    if (!poll) return;
    const text = await formatPollResultsText(deps.communityRepo, poll);
    await ctx
      .editMessageText(text, {
        parse_mode: 'HTML',
        reply_markup: pollResultsKeyboard(poll.id, poll.is_active === 1, isAdmin(deps.config, ctx.from?.id)),
      })
      .catch(() => {});
  });

  bot.callbackQuery(/^poll:close:(\d+)$/, async (ctx) => {
    if (!isAdmin(deps.config, ctx.from?.id)) {
      await safeAnswerCallback(ctx, { text: 'Доступно лише адміністраторам ОСББ.', show_alert: true });
      return;
    }
    const pollId = Number(ctx.match[1]);
    const closed = await deps.communityRepo.closePoll(pollId);
    await safeAnswerCallback(ctx, { text: closed ? 'Голосування закрито.' : 'Вже закрито.' });
    const poll = await deps.communityRepo.getPoll(pollId);
    if (!poll) return;
    const text = await formatPollResultsText(deps.communityRepo, poll);
    await ctx
      .editMessageText(text, {
        parse_mode: 'HTML',
        reply_markup: pollResultsKeyboard(poll.id, false, true),
      })
      .catch(() => {});
  });
}
