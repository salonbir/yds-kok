using System.Text.RegularExpressions;
using YdsApp.Domain.Content;

namespace YdsApp.Infrastructure.Content;

/// <summary>Finds mistakes a reviewer can miss. Returns every problem at once, not only the first.</summary>
public static partial class ContentValidator
{
    private const string Blank = "____";

    public static IReadOnlyList<string> Validate(IReadOnlyCollection<RootFile> roots)
    {
        var errors = new List<string>();
        AddDuplicates(errors, "root", roots.Select(r => r.Key));
        AddDuplicates(errors, "word", roots.SelectMany(r => r.Words).Select(w => w.Key));
        AddDuplicates(errors, "question", roots.SelectMany(r => r.Words).SelectMany(w => w.Questions).Select(q => q.Key));

        foreach (var group in roots.GroupBy(r => r.Order).Where(g => g.Count() > 1))
            errors.Add($"order {group.Key} is used by more than one root: {string.Join(", ", group.Select(r => r.Key))}");

        foreach (var root in roots)
            ValidateRoot(root, errors);
        return errors;
    }

    private static void ValidateRoot(RootFile root, List<string> errors)
    {
        CheckKey(root.Key, errors);
        Require(errors, root.Key, (root.Form, "form"), (root.MeaningTr, "meaningTr"), (root.Origin, "origin"));
        if (root.Words.Count == 0)
            errors.Add($"{root.Key}: no words");

        // Duplicate keys are already reported; keep the first so checking can continue.
        var byKey = root.Words.GroupBy(w => w.Key).ToDictionary(g => g.Key, g => g.First());
        foreach (var word in root.Words)
            ValidateWord(root, word, byKey, errors);
    }

    private static void ValidateWord(RootFile root, WordEntry word, Dictionary<string, WordEntry> family, List<string> errors)
    {
        CheckKey(word.Key, errors);
        errors.AddRange(ValidateText(word));
        ValidateParent(word, family, errors);
        // A published root may still get new drafts, but a published word needs a root that is, or was, approved.
        if (word.Status == ContentStatus.Published && root.Status == ContentStatus.Retired)
            errors.Add($"{word.Key}: is published but its root is retired");
    }

    /// <summary>The rules for one word on its own, without its family.</summary>
    public static IReadOnlyList<string> ValidateText(WordEntry word)
    {
        var errors = new List<string>();
        Require(errors, word.Key, (word.Lemma, "lemma"), (word.Highlight, "highlight"), (word.FormationTr, "formationTr"));

        if (!word.Lemma.Contains(word.Highlight, StringComparison.OrdinalIgnoreCase))
            errors.Add($"{word.Key}: highlight '{word.Highlight}' is not in '{word.Lemma}'");
        if (word.MeaningsTr.Count == 0 || word.MeaningsTr.Any(string.IsNullOrWhiteSpace))
            errors.Add($"{word.Key}: needs at least one Turkish meaning, none empty");
        if (word.Examples.Count < 2 || word.Examples.Any(x => string.IsNullOrWhiteSpace(x.En) || string.IsNullOrWhiteSpace(x.Tr)))
            errors.Add($"{word.Key}: needs two complete examples");
        if (word.Questions.Count == 0)
            errors.Add($"{word.Key}: needs at least one question");

        foreach (var question in word.Questions)
            ValidateQuestion(question, errors);
        return errors;
    }

    private static void ValidateParent(WordEntry word, Dictionary<string, WordEntry> family, List<string> errors)
    {
        var seen = new HashSet<string> { word.Key };
        for (var current = word; current.ParentKey is { } parentKey;)
        {
            if (!family.TryGetValue(parentKey, out var parent))
            {
                errors.Add($"{word.Key}: parent '{parentKey}' is not in this family");
                return;
            }
            if (!seen.Add(parentKey))
            {
                errors.Add($"{word.Key}: parents form a loop");
                return;
            }
            if (word.Status == ContentStatus.Published && parent.Status != ContentStatus.Published)
                errors.Add($"{word.Key}: is published but '{parentKey}' is not");
            current = parent;
        }
    }

    public static void ValidateQuestion(QuestionEntry question, List<string> errors)
    {
        CheckKey(question.Key, errors);
        Require(errors, question.Key, (question.ExplanationTr, "explanationTr"));
        if (question.Prompt.Split(Blank).Length != 2)
            errors.Add($"{question.Key}: prompt needs exactly one {Blank}");
        if (question.Options.Count != 5 || question.Options.Any(string.IsNullOrWhiteSpace)
            || question.Options.Distinct(StringComparer.OrdinalIgnoreCase).Count() != 5)
            errors.Add($"{question.Key}: needs five different options");
        if (!question.Options.Contains(question.Answer))
            errors.Add($"{question.Key}: answer '{question.Answer}' is not one of the options");
    }

    public static void CheckKey(string key, List<string> errors)
    {
        if (key.Length > 80 || !KeyPattern().IsMatch(key))
            errors.Add($"'{key}': keys use a-z, 0-9 and '-', up to 80 characters");
    }

    private static void Require(List<string> errors, string owner, params (string Value, string Name)[] fields)
    {
        foreach (var (value, name) in fields)
            if (string.IsNullOrWhiteSpace(value))
                errors.Add($"{owner}: {name} is empty");
    }

    private static void AddDuplicates(List<string> errors, string kind, IEnumerable<string> keys) =>
        errors.AddRange(keys.GroupBy(k => k).Where(g => g.Count() > 1).Select(g => $"{g.Key}: duplicate {kind} key"));

    [GeneratedRegex("^[a-z0-9]+(-[a-z0-9]+)*$")]
    private static partial Regex KeyPattern();
}
