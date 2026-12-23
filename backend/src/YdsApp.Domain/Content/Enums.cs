using System.Text.Json.Serialization;

namespace YdsApp.Domain.Content;

public enum ContentStatus { Draft, InReview, Published, Retired }

/// <summary>Named explicitly: the JSON settings write enums in camelCase, which would turn "B1" into "b1".</summary>
public enum CefrLevel
{
    [JsonStringEnumMemberName("A1")] A1,
    [JsonStringEnumMemberName("A2")] A2,
    [JsonStringEnumMemberName("B1")] B1,
    [JsonStringEnumMemberName("B2")] B2,
    [JsonStringEnumMemberName("C1")] C1,
    [JsonStringEnumMemberName("C2")] C2,
}

public enum PartOfSpeech { Noun, Verb, Adjective, Adverb }

public enum QuestionType { Vocabulary, Preposition }

/// <summary>Where a word's level came from. Estimates need extra attention in review.</summary>
public enum LevelSource
{
    [JsonStringEnumMemberName("cefr-j")] CefrJ,
    [JsonStringEnumMemberName("octanove")] Octanove,
    [JsonStringEnumMemberName("estimate")] Estimate,
    [JsonStringEnumMemberName("reviewed")] Reviewed,
}
