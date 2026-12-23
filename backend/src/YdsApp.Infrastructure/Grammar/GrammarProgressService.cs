using Microsoft.EntityFrameworkCore;
using YdsApp.Domain.Progress;

namespace YdsApp.Infrastructure.Grammar;

public sealed record TopicMark(string TopicKey, bool Learned, DateTimeOffset UpdatedAt);

public sealed record CardNote(string CardKey, string Text, DateTimeOffset UpdatedAt);

public sealed record GrammarAnswer(Guid Id, string QuestionKey, string Selected, DateTimeOffset AnsweredAt);

public sealed record GrammarProgress(IReadOnlyList<TopicMark> Topics, IReadOnlyList<CardNote> Notes, IReadOnlyList<GrammarResult> Results);

/// <summary>
/// Learned topics, notes and answers. The phone sends what changed. For ticks and notes the latest
/// change wins; answers are only ever added.
/// </summary>
public sealed class GrammarProgressService(AppDbContext db, GrammarCatalog catalog, TimeProvider clock)
{
    public const int MaxBatchSize = 100;

    /// <summary>Returns false if the user no longer exists.</summary>
    public async Task<bool> SaveAsync(Guid userId, IReadOnlyList<TopicMark> topics, IReadOnlyList<CardNote> notes, IReadOnlyList<GrammarAnswer> answers, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        // The same lock as for answers: two requests of one user must not both compare with the same old row.
        if ((await db.Users.FromSql($"""SELECT * FROM users WHERE "Id" = {userId} FOR UPDATE""").AsNoTracking().ToListAsync(ct)).Count == 0)
            return false;

        // A clock set ahead would otherwise make one change win over every later one.
        var now = clock.GetUtcNow();
        DateTimeOffset At(DateTimeOffset sent) => sent > now ? now : sent.ToUniversalTime();

        var marks = await db.GrammarTopicMarks.Where(m => m.UserId == userId).ToDictionaryAsync(m => m.TopicKey, ct);
        foreach (var sent in topics.Where(t => catalog.TopicKeys.Contains(t.TopicKey)))
        {
            if (!marks.TryGetValue(sent.TopicKey, out var mark))
            {
                marks[sent.TopicKey] = mark = new GrammarTopicMark { UserId = userId, TopicKey = sent.TopicKey };
                db.GrammarTopicMarks.Add(mark);
            }
            if (At(sent.UpdatedAt) < mark.UpdatedAt)
                continue;
            mark.Learned = sent.Learned;
            mark.UpdatedAt = At(sent.UpdatedAt);
        }

        // Keys that are not in the catalog are skipped, so nobody can fill the table with made-up ones.
        var stored = await db.GrammarNotes.Where(n => n.UserId == userId).ToDictionaryAsync(n => n.CardKey, ct);
        foreach (var sent in notes.Where(n => catalog.CardKeys.Contains(n.CardKey)))
        {
            if (!stored.TryGetValue(sent.CardKey, out var note))
            {
                stored[sent.CardKey] = note = new GrammarNote { UserId = userId, CardKey = sent.CardKey };
                db.GrammarNotes.Add(note);
            }
            if (At(sent.UpdatedAt) < note.UpdatedAt)
                continue;
            // PostgreSQL cannot store a zero character.
            note.Text = sent.Text.Replace("\0", "");
            note.UpdatedAt = At(sent.UpdatedAt);
        }

        var ids = answers.Select(a => a.Id).ToList();
        var known = await db.GrammarAttempts.Where(a => a.UserId == userId && ids.Contains(a.Id)).Select(a => a.Id).ToHashSetAsync(ct);
        foreach (var sent in answers)
        {
            // An answer to a question or option that no longer exists is dropped; it must not hold up the rest.
            if (sent.Id == Guid.Empty || !catalog.Questions.TryGetValue(sent.QuestionKey, out var question)
                || !question.Options.Contains(sent.Selected) || !known.Add(sent.Id))
                continue;
            db.GrammarAttempts.Add(new GrammarAttempt
            {
                Id = sent.Id,
                UserId = userId,
                QuestionKey = question.Key,
                Selected = sent.Selected,
                // Decided here, not by the phone, so a modified app cannot send false results.
                IsCorrect = sent.Selected == question.Answer,
                AnsweredAt = At(sent.AnsweredAt),
                ReceivedAt = now,
            });
        }

        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return true;
    }

    public async Task<GrammarProgress> GetAsync(Guid userId, CancellationToken ct) => new(
        await db.GrammarTopicMarks.Where(m => m.UserId == userId).OrderBy(m => m.TopicKey)
            .Select(m => new TopicMark(m.TopicKey, m.Learned, m.UpdatedAt)).ToListAsync(ct),
        await db.GrammarNotes.Where(n => n.UserId == userId).OrderBy(n => n.CardKey)
            .Select(n => new CardNote(n.CardKey, n.Text, n.UpdatedAt)).ToListAsync(ct),
        (await db.GrammarAttempts.AsNoTracking().Where(a => a.UserId == userId).ToListAsync(ct))
            .GroupBy(a => a.QuestionKey).OrderBy(g => g.Key).Select(GrammarResult.From).ToList());
}
