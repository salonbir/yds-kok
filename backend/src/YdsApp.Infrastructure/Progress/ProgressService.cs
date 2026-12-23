using Microsoft.EntityFrameworkCore;
using YdsApp.Domain.Progress;

namespace YdsApp.Infrastructure.Progress;

public sealed record SubmittedAnswer(Guid Id, string QuestionKey, string? Selected, int DurationMs, DateTimeOffset AnsweredAt);

public sealed record RejectedAnswer(Guid Id, string Reason);

/// <summary>The phone may drop an answer from its queue once its id is in any of the three lists.</summary>
public sealed record SubmitResult(
    IReadOnlyList<Guid> Accepted, IReadOnlyList<Guid> Duplicates, IReadOnlyList<RejectedAnswer> Rejected,
    IReadOnlyList<WordProgress> UpdatedWords);

public sealed class ProgressService(AppDbContext db, TimeProvider clock)
{
    public const int MaxBatchSize = 200;
    private const int MaxDurationMs = 60 * 60 * 1000;

    /// <summary>Saves a batch of answers. Returns null if the user no longer exists.</summary>
    public async Task<SubmitResult?> SubmitAsync(Guid userId, IReadOnlyList<SubmittedAnswer> answers, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(ct);

        // Locking the user row makes one user's batches run one after another. Without it, two batches
        // sent together could each miss the other's answers and save a wrong word state.
        var user = await db.Users.FromSql($"""SELECT * FROM users WHERE "Id" = {userId} FOR UPDATE""")
            .AsNoTracking().ToListAsync(ct);
        if (user.Count == 0)
            return null;

        var ids = answers.Select(a => a.Id).ToList();
        var known = await db.Attempts.Where(a => a.UserId == userId && ids.Contains(a.Id)).Select(a => a.Id).ToHashSetAsync(ct);
        // PostgreSQL refuses text with a zero character, and one such key would fail the whole batch.
        var questionKeys = answers.Select(a => a.QuestionKey).Where(k => !k.Contains('\0')).Distinct().ToList();
        var questions = await db.Questions.AsNoTracking().Where(q => questionKeys.Contains(q.Key)).ToDictionaryAsync(q => q.Key, ct);

        var now = clock.GetUtcNow();
        var accepted = new List<AnswerAttempt>();
        var duplicates = new List<Guid>();
        var rejected = new List<RejectedAnswer>();
        foreach (var answer in answers)
        {
            if (known.Contains(answer.Id))
            {
                duplicates.Add(answer.Id);
                continue;
            }

            // One bad answer must not block the rest, or an offline queue could never empty.
            var reason = answer.Id == Guid.Empty ? "invalid_id"
                : !questions.TryGetValue(answer.QuestionKey, out var question) ? "unknown_question"
                : answer.Selected is not null && !question.Options.Contains(answer.Selected) ? "unknown_option"
                : null;
            if (reason is not null)
            {
                rejected.Add(new RejectedAnswer(answer.Id, reason));
                continue;
            }

            question = questions[answer.QuestionKey];
            known.Add(answer.Id);
            accepted.Add(new AnswerAttempt
            {
                Id = answer.Id,
                UserId = userId,
                QuestionKey = question.Key,
                WordKey = question.WordKey,
                Selected = answer.Selected,
                // Decided here, not by the phone, so a modified app cannot send false results.
                IsCorrect = answer.Selected == question.Answer,
                DurationMs = Math.Clamp(answer.DurationMs, 0, MaxDurationMs),
                // A phone clock set ahead would otherwise push the word's next review far into the future.
                AnsweredAt = answer.AnsweredAt > now ? now : answer.AnsweredAt.ToUniversalTime(),
                ReceivedAt = now,
            });
        }

        db.Attempts.AddRange(accepted);
        await db.SaveChangesAsync(ct);
        var updated = await RebuildWordsAsync(userId, accepted.Select(a => a.WordKey).Distinct().ToList(), ct);
        await transaction.CommitAsync(ct);

        return new SubmitResult(accepted.Select(a => a.Id).ToList(), duplicates, rejected, updated);
    }

    public async Task<IReadOnlyList<WordProgress>> GetAsync(Guid userId, CancellationToken ct) =>
        await db.WordProgress.AsNoTracking().Where(p => p.UserId == userId).OrderBy(p => p.DueAt).ToListAsync(ct);

    private async Task<IReadOnlyList<WordProgress>> RebuildWordsAsync(Guid userId, List<string> wordKeys, CancellationToken ct)
    {
        if (wordKeys.Count == 0)
            return [];

        var history = (await db.Attempts.AsNoTracking()
            .Where(a => a.UserId == userId && wordKeys.Contains(a.WordKey)).ToListAsync(ct)).ToLookup(a => a.WordKey);
        var progress = await db.WordProgress
            .Where(p => p.UserId == userId && wordKeys.Contains(p.WordKey)).ToDictionaryAsync(p => p.WordKey, ct);

        foreach (var key in wordKeys)
        {
            if (!progress.TryGetValue(key, out var word))
            {
                word = new WordProgress { UserId = userId, WordKey = key };
                progress.Add(key, word);
                db.WordProgress.Add(word);
            }
            word.Rebuild(history[key]);
        }
        await db.SaveChangesAsync(ct);
        return progress.Values.ToList();
    }
}
