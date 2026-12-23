using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using YdsApp.Domain.Content;
using YdsApp.Domain.Review;
using YdsApp.Infrastructure.Content;

namespace YdsApp.Infrastructure.Review;

public sealed record ReviewRootSummary(
    string Key, string Form, string MeaningTr, ContentStatus Status, int Total, int Approved, int Flagged);

public sealed record QuestionEdit(string Key, string Prompt, List<string> Options, string Answer, string ExplanationTr);

/// <summary>What a reviewer may change. The word itself is not here: its key is tied to users' progress.</summary>
public sealed record WordEdit(
    int Version, CefrLevel Level, string FormationTr, string? LiteralTr, List<string> MeaningsTr,
    List<ExampleEntry> Examples, List<QuestionEdit> Questions);

public sealed record RevisionSummary(string Reviewer, RevisionAction Action, string? Note, DateTimeOffset At);

public enum ReviewError { NotFound, ChangedByOther, NotAllowed }

/// <summary>Either a value or the reason it was refused. Refusals are normal here, so they are not exceptions.</summary>
public sealed record ReviewResult(ReviewError? Error, IReadOnlyList<string> Messages, Word? Word)
{
    public static ReviewResult Ok(Word? word = null) => new(null, [], word);
    public static ReviewResult Refused(ReviewError error, params IReadOnlyList<string> messages) => new(error, messages, null);
}

public sealed class ReviewService(AppDbContext db, TimeProvider clock)
{
    public async Task<IReadOnlyList<ReviewRootSummary>> ListRootsAsync(CancellationToken ct) =>
        await db.Roots.AsNoTracking().Where(r => r.Status != ContentStatus.Retired).OrderBy(r => r.SortOrder).ThenBy(r => r.Key)
            .Select(r => new ReviewRootSummary(
                r.Key, r.Form, r.MeaningTr, r.Status,
                r.Words.Count(w => w.Status != ContentStatus.Retired),
                r.Words.Count(w => w.Status == ContentStatus.Published),
                r.Words.Count(w => w.Status == ContentStatus.InReview)))
            .ToListAsync(ct);

    public async Task<IReadOnlyList<Word>> ListWordsAsync(string rootKey, CancellationToken ct) =>
        await db.Words.AsNoTracking().Where(w => w.RootKey == rootKey && w.Status != ContentStatus.Retired)
            .Include(w => w.Questions.Where(q => !q.IsRetired).OrderBy(q => q.Key))
            .OrderBy(w => w.SortOrder).ToListAsync(ct);

    public async Task<IReadOnlyList<RevisionSummary>> HistoryAsync(string wordKey, CancellationToken ct) =>
        await db.Revisions.AsNoTracking().Where(r => r.WordKey == wordKey).OrderByDescending(r => r.Id)
            .Join(db.Reviewers, r => r.ReviewerId, p => p.Id, (r, p) => new RevisionSummary(p.Name, r.Action, r.Note, r.At))
            .Take(50).ToListAsync(ct);

    public Task<ReviewResult> EditAsync(string wordKey, WordEdit edit, Guid reviewerId, CancellationToken ct) =>
        ChangeWordAsync(wordKey, edit.Version, word =>
        {
            var before = word.ToEntry();
            if (!before.Questions.Select(q => q.Key).Order().SequenceEqual(edit.Questions.Select(q => q.Key).Order()))
                return Task.FromResult(ReviewResult.Refused(ReviewError.NotAllowed, "Soru listesi sunucudakiyle aynı değil. Sayfayı yenileyin."));

            var edits = edit.Questions.ToDictionary(q => q.Key);
            var after = before with
            {
                Level = edit.Level,
                LevelSource = edit.Level == before.Level ? before.LevelSource : LevelSource.Reviewed,
                FormationTr = edit.FormationTr.Trim(),
                LiteralTr = string.IsNullOrWhiteSpace(edit.LiteralTr) ? null : edit.LiteralTr.Trim(),
                MeaningsTr = edit.MeaningsTr.Select(m => m.Trim()).ToList(),
                Examples = edit.Examples.Select(x => new ExampleEntry(x.En.Trim(), x.Tr.Trim())).ToList(),
                Questions = before.Questions.Select(q => edits[q.Key] is var e ? q with
                {
                    Prompt = e.Prompt.Trim(), Options = e.Options.Select(o => o.Trim()).ToList(),
                    Answer = e.Answer.Trim(), ExplanationTr = e.ExplanationTr.Trim(),
                } : q).ToList(),
            };
            // The same rules as for files, so the panel cannot save something an import would reject.
            var errors = ContentValidator.ValidateText(after);
            if (errors.Count > 0)
                return Task.FromResult(ReviewResult.Refused(ReviewError.NotAllowed, errors));

            word.Apply(after);
            Record(word.RootKey, word.Key, reviewerId, RevisionAction.Edited, before: JsonSerializer.Serialize(before, ContentJson.Options));
            return Task.FromResult(ReviewResult.Ok(word));
        }, ct);

    public Task<ReviewResult> SetStatusAsync(
        string wordKey, int version, ContentStatus status, string? note, Guid reviewerId, CancellationToken ct) =>
        ChangeWordAsync(wordKey, version, async word =>
        {
            // The phone teaches a word only after the word it comes from, so a family may not have a hidden parent.
            if (status == ContentStatus.Published)
            {
                if (word.ParentKey is { } parentKey && await db.Words.Where(w => w.Key == parentKey).SingleAsync(ct) is { Status: not ContentStatus.Published } parent)
                    return ReviewResult.Refused(ReviewError.NotAllowed, $"Önce '{parent.Lemma}' onaylanmalı. Bu kelime ondan türüyor.");
                // Approving a word also accepts its level.
                if (word.LevelSource == LevelSource.Estimate)
                    word.LevelSource = LevelSource.Reviewed;
            }
            else if (await db.Words.Where(w => w.ParentKey == wordKey && w.Status == ContentStatus.Published).Select(w => w.Lemma).ToListAsync(ct) is { Count: > 0 } children)
            {
                return ReviewResult.Refused(ReviewError.NotAllowed, $"Önce bundan türeyen onaylı kelimelerin onayını kaldırın: {string.Join(", ", children)}.");
            }

            word.Status = status;
            Record(word.RootKey, word.Key, reviewerId, status switch
            {
                ContentStatus.Published => RevisionAction.Approved,
                ContentStatus.InReview => RevisionAction.Flagged,
                _ => RevisionAction.Reopened,
            }, note);
            return ReviewResult.Ok(word);
        }, ct);

    public async Task<ReviewResult> SetRootPublishedAsync(string rootKey, bool published, Guid reviewerId, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        await LockRootAsync(rootKey, ct);
        var root = await db.Roots.SingleOrDefaultAsync(r => r.Key == rootKey && r.Status != ContentStatus.Retired, ct);
        if (root is null)
            return ReviewResult.Refused(ReviewError.NotFound);
        if (published)
        {
            var waiting = await db.Words.CountAsync(w => w.RootKey == rootKey && (w.Status == ContentStatus.Draft || w.Status == ContentStatus.InReview), ct);
            if (waiting > 0)
                return ReviewResult.Refused(ReviewError.NotAllowed, $"Yayınlamak için {waiting} kelime daha onaylanmalı.");
        }
        root.Status = published ? ContentStatus.Published : ContentStatus.Draft;
        Record(rootKey, null, reviewerId, published ? RevisionAction.RootPublished : RevisionAction.RootUnpublished);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return ReviewResult.Ok();
    }

    private async Task<ReviewResult> ChangeWordAsync(string key, int version, Func<Word, Task<ReviewResult>> change, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var rootKey = await db.Words.Where(w => w.Key == key && w.Status != ContentStatus.Retired).Select(w => w.RootKey).SingleOrDefaultAsync(ct);
        if (rootKey is null)
            return ReviewResult.Refused(ReviewError.NotFound);
        await LockRootAsync(rootKey, ct);

        var word = await db.Words.Include(w => w.Questions.Where(q => !q.IsRetired)).SingleAsync(w => w.Key == key, ct);
        if (word.Version != version)
            return ReviewResult.Refused(ReviewError.ChangedByOther, "Bu kelimeyi siz bakarken başka biri değiştirdi.");

        var result = await change(word);
        if (result.Error is not null)
            return result;
        word.Version++;
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return result;
    }

    // Approving a child and reopening its parent at the same moment would each look fine alone.
    // Changes inside one family therefore wait for each other.
    private Task LockRootAsync(string rootKey, CancellationToken ct) =>
        db.Database.ExecuteSqlAsync($"""SELECT 1 FROM roots WHERE "Key" = {rootKey} FOR UPDATE""", ct);

    private void Record(string rootKey, string? wordKey, Guid reviewerId, RevisionAction action, string? note = null, string? before = null) =>
        db.Revisions.Add(new ContentRevision
        {
            RootKey = rootKey, WordKey = wordKey, ReviewerId = reviewerId, Action = action,
            Note = string.IsNullOrWhiteSpace(note) ? null : note.Trim(), Before = before, At = clock.GetUtcNow(),
        });
}
