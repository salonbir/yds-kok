namespace YdsApp.Domain.Progress;

public enum LearningStage { Learning = 1, Reinforcing = 2, Learned = 3 }

/// <summary>Current state of one word for one user. A word with no row is new.</summary>
public sealed class WordProgress
{
    public required Guid UserId { get; init; }
    public required string WordKey { get; init; }
    public LearningStage Stage { get; private set; }
    public int CorrectCount { get; private set; }
    public int WrongCount { get; private set; }
    public DateTimeOffset LastAnsweredAt { get; private set; }
    public DateTimeOffset DueAt { get; private set; }

    /// <summary>
    /// Recomputes the state from the full history. Phones can deliver offline answers late and out of
    /// order; replaying by answer time gives the same result whatever order they arrive in.
    /// </summary>
    public void Rebuild(IEnumerable<AnswerAttempt> attempts)
    {
        var ordered = attempts.OrderBy(a => a.AnsweredAt).ThenBy(a => a.Id).ToList();
        if (ordered.Count == 0)
            throw new ArgumentException("At least one attempt is required.", nameof(attempts));
        if (ordered.Any(a => a.UserId != UserId || a.WordKey != WordKey))
            throw new ArgumentException("Attempts must belong to this user and word.", nameof(attempts));

        Stage = default;
        CorrectCount = WrongCount = 0;
        foreach (var attempt in ordered)
            Apply(attempt);
    }

    private void Apply(AnswerAttempt attempt)
    {
        var isFirst = Stage == default;
        var isDue = isFirst || attempt.AnsweredAt >= DueAt;
        LastAnsweredAt = attempt.AnsweredAt;

        if (!attempt.IsCorrect)
        {
            WrongCount++;
            Stage = Stage > LearningStage.Learning ? Stage - 1 : LearningStage.Learning;
            DueAt = attempt.AnsweredAt + ReviewSchedule.AfterWrong;
            return;
        }

        CorrectCount++;

        // Repeating a word several times in one sitting is not proof of learning.
        if (!isDue)
            return;

        if (Stage < LearningStage.Learned)
            Stage++;
        DueAt = attempt.AnsweredAt + ReviewSchedule.AfterCorrect(Stage);
    }
}

/// <summary>Starting intervals. The full answer history is kept, so FSRS can replace this without data loss.</summary>
public static class ReviewSchedule
{
    // A few hours short of whole days, so someone who studies a bit earlier the next day still gets the word.
    public static readonly TimeSpan AfterWrong = TimeSpan.FromHours(20);

    public static TimeSpan AfterCorrect(LearningStage stage) => stage switch
    {
        LearningStage.Learning => TimeSpan.FromHours(20),
        LearningStage.Reinforcing => TimeSpan.FromHours(3 * 24 - 4),
        LearningStage.Learned => TimeSpan.FromHours(14 * 24 - 4),
        _ => throw new ArgumentOutOfRangeException(nameof(stage)),
    };
}
