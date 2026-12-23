namespace YdsApp.Domain.Progress;

/// <summary>Whether a user has ticked a grammar topic as learned.</summary>
public sealed class GrammarTopicMark
{
    public required Guid UserId { get; init; }
    public required string TopicKey { get; init; }
    public bool Learned { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
}

/// <summary>
/// A user's own note on a grammar card. A deleted note stays as an empty text: without that trace,
/// an older copy still waiting on a phone would bring it back.
/// </summary>
public sealed class GrammarNote
{
    public const int MaxLength = 2000;

    public required Guid UserId { get; init; }
    public required string CardKey { get; init; }
    public string Text { get; set; } = "";
    public DateTimeOffset UpdatedAt { get; set; }
}

/// <summary>One answer to a grammar question, never changed after it is saved.</summary>
public sealed class GrammarAttempt
{
    /// <summary>Created on the phone, so sending the same answer twice is recognised.</summary>
    public required Guid Id { get; init; }
    public required Guid UserId { get; init; }
    public required string QuestionKey { get; init; }
    public required string Selected { get; init; }
    public required bool IsCorrect { get; init; }
    public required DateTimeOffset AnsweredAt { get; init; }
    public required DateTimeOffset ReceivedAt { get; init; }
}

/// <summary>Where a user stands on one grammar question. Computed from the answers, not stored.</summary>
/// <param name="IsCorrect">The latest answer.</param>
/// <param name="MistakeAt">The wrong answer that is still open, or null.</param>
public sealed record GrammarResult(string QuestionKey, bool IsCorrect, DateTimeOffset AnsweredAt, DateTimeOffset? MistakeAt)
{
    /// <summary>
    /// A mistake is closed by knowing the answer on a later day, as with words: right after reading
    /// the explanation, a correct answer proves nothing. The phone runs the same rule offline.
    /// </summary>
    public static GrammarResult From(IEnumerable<GrammarAttempt> attempts)
    {
        GrammarResult? result = null;
        foreach (var a in attempts.OrderBy(a => a.AnsweredAt).ThenBy(a => a.Id))
        {
            var stillOpen = result?.MistakeAt is { } at && a.AnsweredAt < at + ReviewSchedule.AfterWrong ? result.MistakeAt : null;
            result = new GrammarResult(a.QuestionKey, a.IsCorrect, a.AnsweredAt, a.IsCorrect ? stillOpen : a.AnsweredAt);
        }
        return result ?? throw new ArgumentException("At least one attempt is required.", nameof(attempts));
    }
}
