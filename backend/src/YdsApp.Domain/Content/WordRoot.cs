namespace YdsApp.Domain.Content;

/// <summary>A root such as "sist". Keys are stable text, so content files, server and phone share them.</summary>
public sealed class WordRoot
{
    public required string Key { get; init; }
    public required string Form { get; set; }
    public required string MeaningTr { get; set; }
    public required string Origin { get; set; }
    public ContentStatus Status { get; set; }

    /// <summary>Teaching order. Alphabetical order would push new roots in front of ones already planned.</summary>
    public int SortOrder { get; set; }
    public List<Lookalike> Lookalikes { get; set; } = [];
    public List<Word> Words { get; } = [];
}

/// <summary>A word that contains the root's letters but does not come from it (sister, narcissist).</summary>
public sealed class Lookalike
{
    public required string Word { get; init; }
    public required string ReasonTr { get; init; }
}
