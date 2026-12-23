using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using YdsApp.Domain.Content;

namespace YdsApp.Infrastructure.Content;

public sealed class ContentImportException(IReadOnlyList<string> errors)
    : Exception("Content was not imported:" + Environment.NewLine + string.Join(Environment.NewLine, errors))
{
    public IReadOnlyList<string> Errors { get; } = errors;
}

/// <param name="Kept">Words left alone because someone has worked on them in the panel.</param>
public sealed record ImportResult(int Roots, int Words, int Questions, int Kept);

/// <summary>
/// Copies content files into the database. Safe to run again: it updates rows and never deletes them.
/// Once a word has been touched in the review panel, the database has the newer text and files no longer change it.
/// </summary>
public sealed class ContentImporter(AppDbContext db)
{
    public async Task<ImportResult> ImportDirectoryAsync(string directory, CancellationToken ct = default)
    {
        var files = Directory.GetFiles(directory, "*.json").Order(StringComparer.Ordinal).ToList();
        if (files.Count == 0)
            throw new ContentImportException([$"No .json files in {directory}"]);

        var roots = new List<RootFile>();
        var errors = new List<string>();
        foreach (var file in files)
        {
            try
            {
                roots.Add(ContentJson.Parse(await File.ReadAllTextAsync(file, ct)));
            }
            catch (JsonException e)
            {
                errors.Add($"{Path.GetFileName(file)}: {e.Message}");
            }
        }
        if (errors.Count > 0)
            throw new ContentImportException(errors);
        return await ImportAsync(roots, ct);
    }

    public async Task<ImportResult> ImportAsync(IReadOnlyCollection<RootFile> files, CancellationToken ct = default)
    {
        var errors = ContentValidator.Validate(files);
        if (errors.Count > 0)
            throw new ContentImportException(errors);
        await EnsureKeysDidNotMoveAsync(files, ct);

        var rootKeys = files.Select(f => f.Key).ToList();
        var existing = await db.Roots.Where(r => rootKeys.Contains(r.Key))
            .Include(r => r.Words).ThenInclude(w => w.Questions)
            .AsSplitQuery().ToDictionaryAsync(r => r.Key, ct);

        var reviewed = (await db.Revisions.Where(r => r.WordKey != null && rootKeys.Contains(r.RootKey))
            .Select(r => r.WordKey!).Distinct().ToListAsync(ct)).ToHashSet();

        foreach (var file in files)
            Upsert(file, existing.GetValueOrDefault(file.Key), reviewed);

        // One SaveChanges is one transaction: either all files are applied or none.
        await db.SaveChangesAsync(ct);
        return new ImportResult(files.Count, files.Sum(f => f.Words.Count), files.Sum(f => f.Words.Sum(w => w.Questions.Count)), reviewed.Count);
    }

    private void Upsert(RootFile file, WordRoot? root, HashSet<string> reviewed)
    {
        if (root is null)
        {
            root = new WordRoot { Key = file.Key, Form = file.Form, MeaningTr = file.MeaningTr, Origin = file.Origin };
            db.Roots.Add(root);
        }
        root.Form = file.Form;
        root.MeaningTr = file.MeaningTr;
        root.Origin = file.Origin;
        // Publishing is decided in the panel; importing a draft file must not take a live root offline.
        if (root.Status != ContentStatus.Published)
            root.Status = file.Status;
        root.SortOrder = file.Order;
        root.Lookalikes = file.Lookalikes.Select(l => new Lookalike { Word = l.Word, ReasonTr = l.ReasonTr }).ToList();

        var words = root.Words.ToDictionary(w => w.Key);
        for (var i = 0; i < file.Words.Count; i++)
        {
            var entry = file.Words[i];
            if (!words.Remove(entry.Key, out var word))
            {
                word = new Word
                {
                    Key = entry.Key, RootKey = file.Key, Lemma = entry.Lemma,
                    Highlight = entry.Highlight, FormationTr = entry.FormationTr,
                };
                root.Words.Add(word);
            }
            word.SortOrder = i;
            if (reviewed.Contains(entry.Key))
                continue;
            word.Apply(entry);
            word.Version++;
        }

        // Words left over are no longer in the file. Users may have progress on them, so they are only hidden.
        foreach (var removed in words.Values.Where(w => !reviewed.Contains(w.Key)))
            removed.Status = ContentStatus.Retired;
    }

    /// <summary>A key is a permanent identity. Reusing it elsewhere would attach old progress to a different word.</summary>
    private async Task EnsureKeysDidNotMoveAsync(IReadOnlyCollection<RootFile> files, CancellationToken ct)
    {
        var rootOf = files.SelectMany(f => f.Words, (f, w) => (w.Key, Root: f.Key)).ToDictionary(x => x.Key, x => x.Root);
        var wordOf = files.SelectMany(f => f.Words).SelectMany(w => w.Questions, (w, q) => (q.Key, Word: w.Key)).ToDictionary(x => x.Key, x => x.Word);

        var storedWords = await db.Words.Where(w => rootOf.Keys.Contains(w.Key)).Select(w => new { w.Key, w.RootKey }).ToListAsync(ct);
        var storedQuestions = await db.Questions.Where(q => wordOf.Keys.Contains(q.Key)).Select(q => new { q.Key, q.WordKey }).ToListAsync(ct);

        var errors = storedWords.Where(w => rootOf[w.Key] != w.RootKey).Select(w => $"{w.Key}: already belongs to root '{w.RootKey}'")
            .Concat(storedQuestions.Where(q => wordOf[q.Key] != q.WordKey).Select(q => $"{q.Key}: already belongs to word '{q.WordKey}'"))
            .ToList();
        if (errors.Count > 0)
            throw new ContentImportException(errors);
    }
}
