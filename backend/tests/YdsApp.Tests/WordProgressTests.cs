using System.Text.Json;
using YdsApp.Domain.Progress;

namespace YdsApp.Tests;

public class WordProgressTests
{
    private static readonly Guid User = Guid.NewGuid();
    private static readonly DateTimeOffset Start = new(2027, 1, 10, 18, 0, 0, TimeSpan.Zero);

    private static AnswerAttempt Answer(double days, bool correct) => new()
    {
        Id = Guid.NewGuid(), UserId = User, WordKey = "assist-verb", QuestionKey = "assist-verb-q1",
        IsCorrect = correct, DurationMs = 1000, AnsweredAt = Start.AddDays(days), ReceivedAt = Start.AddDays(days),
    };

    private static WordProgress Build(params AnswerAttempt[] attempts)
    {
        var progress = new WordProgress { UserId = User, WordKey = "assist-verb" };
        progress.Rebuild(attempts);
        return progress;
    }

    /// <summary>The phone runs the same rule offline and is tested with this same file.</summary>
    [Fact]
    public void Matches_the_cases_shared_with_the_phone()
    {
        var json = File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "shared", "progress-cases.json"));
        foreach (var c in JsonDocument.Parse(json).RootElement.EnumerateArray())
        {
            var name = c.GetProperty("name").GetString();
            var p = Build(c.GetProperty("answers").EnumerateArray().Select(a => Answer(a[0].GetDouble() / 24, a[1].GetBoolean())).ToArray());
            Assert.Equal(
                (name, c.GetProperty("stage").GetString(), c.GetProperty("correct").GetInt32(), c.GetProperty("wrong").GetInt32(), c.GetProperty("dueHours").GetDouble()),
                (name, p.Stage.ToString().ToLowerInvariant(), p.CorrectCount, p.WrongCount, Math.Round((p.DueAt - Start).TotalHours, 3)));
        }
    }

    [Fact]
    public void Correct_answers_on_due_days_lead_to_learned()
    {
        var progress = Build(Answer(0, true), Answer(1, true), Answer(4, true));

        Assert.Equal(LearningStage.Learned, progress.Stage);
        Assert.Equal(Start.AddDays(4) + ReviewSchedule.AfterCorrect(LearningStage.Learned), progress.DueAt);
    }

    [Fact]
    public void Repeating_in_one_sitting_counts_but_does_not_advance()
    {
        var progress = Build(Answer(0, true), Answer(0.01, true), Answer(0.02, true));

        Assert.Equal(LearningStage.Learning, progress.Stage);
        Assert.Equal(3, progress.CorrectCount);
        Assert.Equal(Start + ReviewSchedule.AfterCorrect(LearningStage.Learning), progress.DueAt);
    }

    [Fact]
    public void A_wrong_answer_drops_one_stage_and_returns_soon()
    {
        var progress = Build(Answer(0, true), Answer(1, true), Answer(4, true), Answer(5, false));

        Assert.Equal(LearningStage.Reinforcing, progress.Stage);
        Assert.Equal(Start.AddDays(5) + ReviewSchedule.AfterWrong, progress.DueAt);
    }

    [Fact]
    public void A_wrong_first_answer_stays_at_the_lowest_stage() =>
        Assert.Equal(LearningStage.Learning, Build(Answer(0, false), Answer(1, false)).Stage);

    [Fact]
    public void Arrival_order_does_not_change_the_result()
    {
        AnswerAttempt[] a = [Answer(0, true), Answer(1, false), Answer(2, true), Answer(5, true)];
        var inOrder = Build(a);
        var shuffled = Build(a[3], a[1], a[0], a[2]);

        Assert.Equal((inOrder.Stage, inOrder.DueAt, inOrder.CorrectCount), (shuffled.Stage, shuffled.DueAt, shuffled.CorrectCount));
    }
}
