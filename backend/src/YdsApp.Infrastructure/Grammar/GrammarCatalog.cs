using System.Text.Json;
using YdsApp.Infrastructure.Content;

namespace YdsApp.Infrastructure.Grammar;

public sealed record GrammarCategory(string Key, int Order, string Title, string SummaryTr, List<GrammarTopic> Topics);

public sealed record GrammarTopic(string Key, string Title, string SummaryTr, List<GrammarCard> Cards, List<GrammarQuestion> Questions);

/// <param name="Pattern">The structure as a formula, e.g. "have / has + V3".</param>
/// <param name="Examples">In the English text, *stars* mark the part the card is about.</param>
public sealed record GrammarCard(
    string Key, string Title, string? Pattern = null, string? TextTr = null, List<string>? Points = null,
    List<ExampleEntry>? Examples = null, string? WarningTr = null);

public sealed record GrammarQuestion(string Key, string Prompt, List<string> Options, string Answer, string ExplanationTr);

/// <summary>
/// The grammar cards, read once from content/grammar when the server starts. They are not in the database:
/// nobody edits them in the panel, so the files that are versioned with the code are the only copy.
/// </summary>
public sealed class GrammarCatalog
{
    public static string DefaultDirectory => Path.Combine(AppContext.BaseDirectory, "content", "grammar");

    public IReadOnlyList<GrammarCategory> Categories { get; }
    public IReadOnlySet<string> TopicKeys { get; }
    public IReadOnlySet<string> CardKeys { get; }
    public IReadOnlyDictionary<string, GrammarQuestion> Questions { get; }

    public GrammarCatalog(IEnumerable<GrammarCategory> categories)
    {
        Categories = categories.OrderBy(c => c.Order).ToList();
        var errors = Validate(Categories);
        if (errors.Count > 0)
            throw new ContentImportException(errors);
        TopicKeys = Categories.SelectMany(c => c.Topics).Select(t => t.Key).ToHashSet();
        CardKeys = Categories.SelectMany(c => c.Topics).SelectMany(t => t.Cards).Select(c => c.Key).ToHashSet();
        Questions = Categories.SelectMany(c => c.Topics).SelectMany(t => t.Questions).ToDictionary(q => q.Key);
    }

    public static GrammarCatalog Load(string directory)
    {
        var files = Directory.GetFiles(directory, "*.json");
        if (files.Length == 0)
            throw new ContentImportException([$"No .json files in {directory}"]);
        return new GrammarCatalog(files.Select(file =>
        {
            try
            {
                return JsonSerializer.Deserialize<GrammarCategory>(File.ReadAllText(file), ContentJson.Options)!;
            }
            catch (JsonException e)
            {
                throw new ContentImportException([$"{Path.GetFileName(file)}: {e.Message}"]);
            }
        }));
    }

    /// <summary>The English text without the stars: what is read aloud.</summary>
    public static string Plain(string text) => text.Replace("*", "");

    private static List<string> Validate(IReadOnlyList<GrammarCategory> categories)
    {
        var errors = new List<string>();
        var topics = categories.SelectMany(c => c.Topics).ToList();
        AddDuplicates("category", categories.Select(c => c.Key));
        AddDuplicates("order", categories.Select(c => c.Order.ToString()));
        AddDuplicates("topic", topics.Select(t => t.Key));
        AddDuplicates("card", topics.SelectMany(t => t.Cards).Select(c => c.Key));
        AddDuplicates("question", topics.SelectMany(t => t.Questions).Select(q => q.Key));

        errors.AddRange(categories.Where(c => c.Topics.Count == 0).Select(c => $"{c.Key}: no topics"));
        foreach (var topic in topics)
        {
            ContentValidator.CheckKey(topic.Key, errors);
            if (topic.Cards.Count == 0 || topic.Questions.Count == 0)
                errors.Add($"{topic.Key}: needs cards and questions");
            foreach (var card in topic.Cards)
            {
                ContentValidator.CheckKey(card.Key, errors);
                if (string.IsNullOrWhiteSpace(card.TextTr) && card.Points is not { Count: > 0 })
                    errors.Add($"{card.Key}: needs a text or points");
                if (card.Examples is not { Count: > 0 })
                    errors.Add($"{card.Key}: needs an example");
                foreach (var example in card.Examples ?? [])
                    if (string.IsNullOrWhiteSpace(example.Tr) || example.En.Count(c => c == '*') is var stars && (stars == 0 || stars % 2 != 0))
                        errors.Add($"{card.Key}: every example needs a translation and a *marked* part");
            }
            foreach (var q in topic.Questions)
                ContentValidator.ValidateQuestion(new QuestionEntry(q.Key, default, q.Prompt, q.Options, q.Answer, q.ExplanationTr), errors);
        }
        return errors;

        void AddDuplicates(string kind, IEnumerable<string> keys) =>
            errors.AddRange(keys.GroupBy(k => k).Where(g => g.Count() > 1).Select(g => $"{g.Key}: duplicate {kind}"));
    }
}
