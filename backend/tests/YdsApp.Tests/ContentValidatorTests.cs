using System.Text.Json;
using YdsApp.Domain.Content;
using YdsApp.Infrastructure.Content;

namespace YdsApp.Tests;

public class ContentValidatorTests
{
    private static readonly string Json = File.ReadAllText(Path.Combine(TestContent.Directory, "sist.json"));
    private static readonly RootFile Sist = ContentJson.Parse(Json);

    private static RootFile WithFirstWord(Func<WordEntry, WordEntry> change) =>
        Sist with { Words = [change(Sist.Words[0]), .. Sist.Words.Skip(1)] };

    private static RootFile WithFirstQuestion(Func<QuestionEntry, QuestionEntry> change) =>
        WithFirstWord(w => w with { Questions = [change(w.Questions[0])] });

    [Fact]
    public void All_content_files_are_valid()
    {
        var roots = Directory.GetFiles(TestContent.Directory, "*.json").Select(f => ContentJson.Parse(File.ReadAllText(f))).ToList();
        Assert.Empty(ContentValidator.Validate(roots));
    }

    public static TheoryData<string, RootFile> BrokenFiles => new()
    {
        { "not one of the options", WithFirstQuestion(q => q with { Answer = "help" }) },
        { "five different options", WithFirstQuestion(q => q with { Options = ["assist", "assist", "a", "b", "c"] }) },
        { "exactly one", WithFirstQuestion(q => q with { Prompt = "No blank here." }) },
        { "is not in 'assist'", WithFirstWord(w => w with { Highlight = "spect" }) },
        { "parents form a loop", WithFirstWord(w => w with { ParentKey = "assistance-noun" }) },
        { "is not in this family", WithFirstWord(w => w with { ParentKey = "missing" }) },
        { "duplicate word key", WithFirstWord(w => w with { Key = "insist-verb" }) },
        { "two complete examples", WithFirstWord(w => w with { Examples = [] }) },
        { "its root is retired", WithFirstWord(w => w with { Status = ContentStatus.Published }) with { Status = ContentStatus.Retired } },
    };

    [Theory]
    [MemberData(nameof(BrokenFiles))]
    public void Reports_the_problem(string expected, RootFile file) =>
        Assert.Contains(ContentValidator.Validate([file]), e => e.Contains(expected));

    [Fact]
    public void Two_roots_cannot_share_an_order() =>
        Assert.Contains(ContentValidator.Validate([Sist, Sist with { Key = "other", Words = [] }]), e => e.Contains("order 1 is used"));

    [Fact]
    public void A_misspelled_field_is_an_error() =>
        Assert.Throws<JsonException>(() => ContentJson.Parse(Json.Replace("\"meaningTr\"", "\"meaningTR_\"")));
}
