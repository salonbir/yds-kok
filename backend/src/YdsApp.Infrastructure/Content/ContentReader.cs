using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using YdsApp.Domain.Content;

namespace YdsApp.Infrastructure.Content;

public sealed class ContentOptions
{
    /// <summary>Shows drafts too. For development only; the API refuses to start with it in production.</summary>
    public bool IncludeUnreviewed { get; init; }
}

public sealed record RootSummary(string Key, string Form, string MeaningTr, int WordCount);

/// <summary>The only way the API reads content, so the "only reviewed content" rule lives in one place.</summary>
public sealed class ContentReader(AppDbContext db, ContentOptions options)
{
    private Expression<Func<WordRoot, bool>> VisibleRoot => options.IncludeUnreviewed
        ? r => r.Status != ContentStatus.Retired
        : r => r.Status == ContentStatus.Published;

    private Expression<Func<Word, bool>> VisibleWord => options.IncludeUnreviewed
        ? w => w.Status != ContentStatus.Retired
        : w => w.Status == ContentStatus.Published;

    public async Task<IReadOnlyList<RootSummary>> ListRootsAsync(CancellationToken ct) =>
        await db.Roots.AsNoTracking().Where(VisibleRoot).OrderBy(r => r.SortOrder).ThenBy(r => r.Key)
            .Select(r => new RootSummary(r.Key, r.Form, r.MeaningTr, r.Words.AsQueryable().Count(VisibleWord)))
            .ToListAsync(ct);

    public async Task<WordRoot?> FindRootAsync(string key, CancellationToken ct)
    {
        var root = await db.Roots.AsNoTracking().Where(VisibleRoot).SingleOrDefaultAsync(r => r.Key == key, ct);
        if (root is null)
            return null;
        root.Words.AddRange(await db.Words.AsNoTracking()
            .Where(w => w.RootKey == key).Where(VisibleWord)
            .Include(w => w.Questions.Where(q => !q.IsRetired).OrderBy(q => q.Key))
            .OrderBy(w => w.SortOrder).ToListAsync(ct));
        return root;
    }
}
