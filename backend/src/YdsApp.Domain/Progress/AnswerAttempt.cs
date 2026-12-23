namespace YdsApp.Domain.Progress;

/// <summary>One answer, never changed after it is saved. All other progress is computed from these rows.</summary>
public sealed class AnswerAttempt
{
    /// <summary>Created on the phone, so sending the same answer twice is recognised.</summary>
    public required Guid Id { get; init; }
    public required Guid UserId { get; init; }
    public required string QuestionKey { get; init; }
    public required string WordKey { get; init; }

    /// <summary>Null when the user skipped the question.</summary>
    public string? Selected { get; init; }
    public required bool IsCorrect { get; init; }
    public required int DurationMs { get; init; }
    public required DateTimeOffset AnsweredAt { get; init; }
    public required DateTimeOffset ReceivedAt { get; init; }
}
