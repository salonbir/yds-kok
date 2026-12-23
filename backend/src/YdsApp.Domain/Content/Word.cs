namespace YdsApp.Domain.Content;

public sealed class Word
{
    public required string Key { get; init; }
    public required string RootKey { get; init; }

    /// <summary>The word this one derives from: assistance → assist. Null for the first level of the family.</summary>
    public string? ParentKey { get; set; }

    public required string Lemma { get; set; }
    public PartOfSpeech PartOfSpeech { get; set; }
    public CefrLevel Level { get; set; }
    public LevelSource LevelSource { get; set; }
    public ContentStatus Status { get; set; }

    /// <summary>The part of the lemma to colour as the root. Not always the root's form: "exist" lost its s.</summary>
    public required string Highlight { get; set; }
    public required string FormationTr { get; set; }
    public string? LiteralTr { get; set; }
    public List<string> MeaningsTr { get; set; } = [];
    public List<Example> Examples { get; set; } = [];
    public int SortOrder { get; set; }

    /// <summary>Goes up with every change, so a reviewer cannot save over a change they have not seen.</summary>
    public int Version { get; set; }
    public List<Question> Questions { get; } = [];
}

public sealed class Example
{
    public required string En { get; init; }
    public required string Tr { get; init; }
}

public sealed class Question
{
    public required string Key { get; init; }
    public required string WordKey { get; init; }
    public QuestionType Type { get; set; }
    public required string Prompt { get; set; }
    public List<string> Options { get; set; } = [];

    /// <summary>Kept as text, not as an index, so reordering the options cannot change the right answer.</summary>
    public required string Answer { get; set; }
    public required string ExplanationTr { get; set; }

    /// <summary>Questions are never deleted, because past answers point to them.</summary>
    public bool IsRetired { get; set; }
}
