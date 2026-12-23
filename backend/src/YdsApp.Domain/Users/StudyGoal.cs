namespace YdsApp.Domain.Users;

public enum Exam { Yds, Yokdil }

/// <summary>What the user is studying for. One row per user, replaced when they change it.</summary>
public sealed class StudyGoal
{
    public required Guid UserId { get; init; }
    public Exam Exam { get; set; }
    public DateOnly ExamDate { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
}
