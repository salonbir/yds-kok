using YdsApp.Domain.Content;

namespace YdsApp.Infrastructure.Content;

/// <summary>Between a word in a file and the same word in the database. Import, export and the panel share it.</summary>
public static class ContentMapping
{
    public static WordEntry ToEntry(this Word word) => new(
        word.Key, word.Lemma, word.PartOfSpeech, word.Level, word.LevelSource, word.Status,
        word.Highlight, word.FormationTr, word.LiteralTr, [.. word.MeaningsTr],
        word.Examples.Select(x => new ExampleEntry(x.En, x.Tr)).ToList(),
        word.Questions.Where(q => !q.IsRetired).OrderBy(q => q.Key, StringComparer.Ordinal)
            .Select(q => new QuestionEntry(q.Key, q.Type, q.Prompt, [.. q.Options], q.Answer, q.ExplanationTr)).ToList(),
        word.ParentKey);

    public static void Apply(this Word word, WordEntry entry)
    {
        word.ParentKey = entry.ParentKey;
        word.Lemma = entry.Lemma;
        word.PartOfSpeech = entry.Pos;
        word.Level = entry.Level;
        word.LevelSource = entry.LevelSource;
        word.Status = entry.Status;
        word.Highlight = entry.Highlight;
        word.FormationTr = entry.FormationTr;
        word.LiteralTr = entry.LiteralTr;
        word.MeaningsTr = entry.MeaningsTr;
        word.Examples = entry.Examples.Select(x => new Example { En = x.En, Tr = x.Tr }).ToList();

        var questions = word.Questions.ToDictionary(q => q.Key);
        foreach (var source in entry.Questions)
        {
            if (!questions.Remove(source.Key, out var question))
            {
                question = new Question
                {
                    Key = source.Key, WordKey = entry.Key, Prompt = source.Prompt,
                    Answer = source.Answer, ExplanationTr = source.ExplanationTr,
                };
                word.Questions.Add(question);
            }
            question.Type = source.Type;
            question.Prompt = source.Prompt;
            question.Options = source.Options;
            question.Answer = source.Answer;
            question.ExplanationTr = source.ExplanationTr;
            question.IsRetired = false;
        }
        foreach (var removed in questions.Values)
            removed.IsRetired = true;
    }
}
