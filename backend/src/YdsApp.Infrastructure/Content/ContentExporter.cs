using System.Text.Encodings.Web;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using YdsApp.Domain.Content;

namespace YdsApp.Infrastructure.Content;

/// <summary>Writes the database back to files, so work done in the panel also ends up in version control.</summary>
public sealed class ContentExporter(AppDbContext db)
{
    private static readonly JsonSerializerOptions Format = new(ContentJson.Options)
    {
        WriteIndented = true,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping, // Files, not HTML: keep Turkish letters readable.
    };

    public async Task<int> ExportAsync(string directory, CancellationToken ct = default)
    {
        Directory.CreateDirectory(directory);
        var roots = await db.Roots.AsNoTracking().Where(r => r.Status != ContentStatus.Retired)
            .Include(r => r.Words.Where(w => w.Status != ContentStatus.Retired).OrderBy(w => w.SortOrder)).ThenInclude(w => w.Questions)
            .AsSplitQuery().ToListAsync(ct);
        foreach (var root in roots)
        {
            var file = new RootFile(root.Key, root.Form, root.MeaningTr, root.Origin, root.SortOrder, root.Status,
                root.Lookalikes.Select(l => new LookalikeEntry(l.Word, l.ReasonTr)).ToList(), root.Words.Select(w => w.ToEntry()).ToList());
            await File.WriteAllTextAsync(Path.Combine(directory, $"{root.Key}.json"), JsonSerializer.Serialize(file, Format) + "\n", ct);
        }
        return roots.Count;
    }
}
