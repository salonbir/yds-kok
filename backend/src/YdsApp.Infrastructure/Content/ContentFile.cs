using System.Text.Json;
using System.Text.Json.Serialization;
using YdsApp.Domain.Content;

namespace YdsApp.Infrastructure.Content;

public sealed record RootFile(
    string Key, string Form, string MeaningTr, string Origin, int Order, ContentStatus Status,
    List<LookalikeEntry> Lookalikes, List<WordEntry> Words);

public sealed record LookalikeEntry(string Word, string ReasonTr);

public sealed record WordEntry(
    string Key, string Lemma, PartOfSpeech Pos, CefrLevel Level, LevelSource LevelSource, ContentStatus Status,
    string Highlight, string FormationTr, string? LiteralTr, List<string> MeaningsTr,
    List<ExampleEntry> Examples, List<QuestionEntry> Questions, string? ParentKey = null);

public sealed record ExampleEntry(string En, string Tr);

public sealed record QuestionEntry(
    string Key, QuestionType Type, string Prompt, List<string> Options, string Answer, string ExplanationTr);

public static class ContentJson
{
    /// <summary>Strict on purpose: a misspelled or missing field stops the import instead of losing content.</summary>
    public static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web)
    {
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow,
        RespectNullableAnnotations = true,
        RespectRequiredConstructorParameters = true,
        Converters = { new JsonStringEnumConverter(JsonNamingPolicy.CamelCase, allowIntegerValues: false) },
    };

    public static RootFile Parse(string json) =>
        JsonSerializer.Deserialize<RootFile>(json, Options) ?? throw new JsonException("The file is empty.");
}
