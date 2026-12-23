using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.Extensions.Options;
using YdsApp.Infrastructure;
using YdsApp.Infrastructure.Content;
using YdsApp.Infrastructure.Grammar;

namespace YdsApp.Api;

/// <summary>
/// Writes the lessons and recordings into the mobile project, so the app works from its first start without a
/// server. It uses the API's own response classes: what is inside the app and what is downloaded have one shape.
/// </summary>
public sealed class AppBundle(
    AppDbContext db, GrammarCatalog grammar, AudioCatalog audio, IWebHostEnvironment environment, IOptions<JsonOptions> json)
{
    public async Task<string> WriteAsync(string mobileDirectory, CancellationToken ct = default)
    {
        if (!File.Exists(Path.Combine(mobileDirectory, "app.json")))
            throw new ArgumentException($"{mobileDirectory} is not the mobile project.", nameof(mobileDirectory));

        // Never with drafts, whatever the settings of this computer say: these files end up in the store.
        var reader = new ContentReader(db, new ContentOptions());
        var roots = new List<RootResponse>();
        foreach (var root in await reader.ListRootsAsync(ct))
            roots.Add(RootResponse.From((await reader.FindRootAsync(root.Key, ct))!, audio));
        if (roots.Count == 0)
            throw new InvalidOperationException("There is no published content. Run import first.");
        var categories = grammar.Categories.Select(c => GrammarCategoryResponse.From(c, audio)).ToList();

        var recordings = roots.SelectMany(r => r.Words).SelectMany(w => w.Examples.Select(e => e.Audio).Append(w.Audio))
            .Concat(categories.SelectMany(c => c.Topics).SelectMany(t => t.Cards).SelectMany(c => c.Examples).Select(e => e.Audio))
            .OfType<string>().Distinct().Order(StringComparer.Ordinal).ToList();

        var content = Directory.CreateDirectory(Path.Combine(mobileDirectory, "src", "content")).FullName;
        await File.WriteAllTextAsync(Path.Combine(content, "roots.json"), JsonSerializer.Serialize(roots, json.Value.SerializerOptions), ct);
        await File.WriteAllTextAsync(Path.Combine(content, "grammar.json"), JsonSerializer.Serialize(categories, json.Value.SerializerOptions), ct);

        var target = Directory.CreateDirectory(Path.Combine(mobileDirectory, "assets", "audio")).FullName;
        var names = recordings.Select(path => Path.GetFileName(path)).ToHashSet();
        foreach (var old in Directory.EnumerateFiles(target, "*.mp3").Where(f => !names.Contains(Path.GetFileName(f))).ToList())
            File.Delete(old);
        // The bundler only includes files that are named in the code, one by one.
        var index = new StringBuilder("// Written by the export-app command of the backend. Do not edit.\nexport const RECORDINGS: Record<string, number> = {\n");
        foreach (var path in recordings)
        {
            var name = Path.GetFileName(path);
            File.Copy(Path.Combine(environment.WebRootPath, "audio", name), Path.Combine(target, name), overwrite: true);
            index.Append($"  '{path}': require('../../assets/audio/{name}'),\n");
        }
        await File.WriteAllTextAsync(Path.Combine(content, "recordings.ts"), index.Append("};\n").ToString(), ct);
        return $"{roots.Count} roots, {roots.Sum(r => r.Words.Count())} words, {categories.Sum(c => c.Topics.Count())} grammar topics, {recordings.Count} recordings.";
    }
}
