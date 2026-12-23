using YdsApp.Domain.Content;
using YdsApp.Domain.Progress;
using YdsApp.Domain.Users;
using YdsApp.Infrastructure.Grammar;
using YdsApp.Infrastructure.Progress;

namespace YdsApp.Api;

// The API's public shapes, kept apart from the database classes: a table can change
// without breaking app versions that are already on people's phones.

public sealed record RootResponse(
    string Key, string Form, string MeaningTr, string Origin,
    IEnumerable<LookalikeResponse> Lookalikes, IEnumerable<WordResponse> Words)
{
    public static RootResponse From(WordRoot r, AudioCatalog audio) => new(
        r.Key, r.Form, r.MeaningTr, r.Origin,
        r.Lookalikes.Select(l => new LookalikeResponse(l.Word, l.ReasonTr)), r.Words.Select(w => WordResponse.From(w, audio)));
}

public sealed record LookalikeResponse(string Word, string ReasonTr);

public sealed record WordResponse(
    string Key, string? ParentKey, string Lemma, PartOfSpeech PartOfSpeech, string Level, string Highlight,
    string? Audio, string FormationTr, string? LiteralTr, IEnumerable<string> MeaningsTr,
    IEnumerable<ExampleResponse> Examples, IEnumerable<QuestionResponse> Questions)
{
    public static WordResponse From(Word w, AudioCatalog audio) => new(
        w.Key, w.ParentKey, w.Lemma, w.PartOfSpeech, w.Level.ToString(), w.Highlight,
        audio.FindWord(w), w.FormationTr, w.LiteralTr, w.MeaningsTr,
        w.Examples.Select(x => new ExampleResponse(x.En, x.Tr, audio.FindSentence(x.En))),
        w.Questions.Select(q => new QuestionResponse(q.Key, q.Type, q.Prompt, q.Options, q.Answer, q.ExplanationTr)));
}

/// <param name="Audio">Path of the recording, or null if there is none yet.</param>
public sealed record ExampleResponse(string En, string Tr, string? Audio);

/// <summary>Includes the answer, because lessons must also work without a connection.</summary>
public sealed record QuestionResponse(
    string Key, QuestionType Type, string Prompt, IEnumerable<string> Options, string Answer, string ExplanationTr);

public sealed record GrammarCategoryResponse(string Key, string Title, string SummaryTr, IEnumerable<GrammarTopicResponse> Topics)
{
    public static GrammarCategoryResponse From(GrammarCategory c, AudioCatalog audio) => new(
        c.Key, c.Title, c.SummaryTr, c.Topics.Select(t => new GrammarTopicResponse(
            t.Key, t.Title, t.SummaryTr, t.Cards.Select(card => GrammarCardResponse.From(card, audio)), t.Questions)));
}

public sealed record GrammarTopicResponse(
    string Key, string Title, string SummaryTr, IEnumerable<GrammarCardResponse> Cards, IEnumerable<GrammarQuestion> Questions);

/// <param name="Examples">In the English text, *stars* mark the part the card is about.</param>
public sealed record GrammarCardResponse(
    string Key, string Title, string? Pattern, string? TextTr, IEnumerable<string> Points,
    IEnumerable<ExampleResponse> Examples, string? WarningTr)
{
    public static GrammarCardResponse From(GrammarCard c, AudioCatalog audio) => new(
        c.Key, c.Title, c.Pattern, c.TextTr, c.Points ?? [],
        (c.Examples ?? []).Select(x => new ExampleResponse(x.En, x.Tr, audio.FindSentence(GrammarCatalog.Plain(x.En)))), c.WarningTr);
}

/// <summary>Only what changed since the last time.</summary>
public sealed record SaveGrammarRequest(List<TopicMark> Topics, List<CardNote> Notes, List<GrammarAnswer> Answers);

public sealed record GoalContract(Exam Exam, DateOnly ExamDate);

public sealed record SubmitAnswersRequest(List<SubmittedAnswer> Answers);

public sealed record SubmitAnswersResponse(
    IEnumerable<Guid> Accepted, IEnumerable<Guid> Duplicates, IEnumerable<RejectedAnswer> Rejected,
    IEnumerable<WordProgressResponse> UpdatedWords);

public sealed record WordProgressResponse(
    string WordKey, LearningStage Stage, int CorrectCount, int WrongCount, DateTimeOffset LastAnsweredAt, DateTimeOffset DueAt)
{
    public static WordProgressResponse From(WordProgress p) =>
        new(p.WordKey, p.Stage, p.CorrectCount, p.WrongCount, p.LastAnsweredAt, p.DueAt);
}
