using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using YdsApp.Domain.Progress;
using YdsApp.Infrastructure.Content;
using YdsApp.Infrastructure.Grammar;

namespace YdsApp.Tests;

public class GrammarTests(ApiFixture api) : IClassFixture<ApiFixture>
{
    private const string Topic = "present-tenses", Card = "present-simple";

    private async Task<HttpClient> SignInAsync()
    {
        var client = api.ReviewedOnly.CreateClient();
        var response = await client.PostAsync("/v1/auth/guest", null);
        var token = (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    private static object Mark(bool learned, int hours = 0, string key = Topic) => new { topicKey = key, learned, updatedAt = FixedClock.Now.AddHours(hours) };
    private static object Note(string text, int hours = 0, string key = Card) => new { cardKey = key, text, updatedAt = FixedClock.Now.AddHours(hours) };

    private static readonly GrammarQuestion Question =
        GrammarCatalog.Load(GrammarCatalog.DefaultDirectory).Categories[0].Topics.Single(t => t.Key == Topic).Questions[0];
    private static object Answer(bool right, double hours = 0, Guid? id = null) => new
    {
        id = id ?? Guid.NewGuid(), questionKey = Question.Key, answeredAt = FixedClock.Now.AddHours(hours),
        selected = right ? Question.Answer : Question.Options.First(o => o != Question.Answer),
    };

    private static async Task<List<JsonElement>> ResultsAsync(HttpClient client) =>
        (await client.GetFromJsonAsync<JsonElement>("/v1/me/grammar")).GetProperty("results").EnumerateArray().ToList();

    private static async Task SaveAsync(HttpClient client, object[] topics, object[] notes, params object[] answers) =>
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsJsonAsync("/v1/me/grammar", new { topics, notes, answers })).StatusCode);

    private static async Task<(JsonElement Topics, JsonElement Notes)> ReadAsync(HttpClient client)
    {
        var mine = await client.GetFromJsonAsync<JsonElement>("/v1/me/grammar");
        return (mine.GetProperty("topics"), mine.GetProperty("notes"));
    }

    [Fact]
    public async Task Grammar_is_public_complete_and_in_order()
    {
        var categories = (await api.ReviewedOnly.CreateClient().GetFromJsonAsync<JsonElement>("/v1/grammar")).EnumerateArray().ToList();
        Assert.Equal(13, categories.Count);
        Assert.Equal("zamanlar", categories[0].GetProperty("key").GetString());
        var examples = categories.SelectMany(c => c.GetProperty("topics").EnumerateArray()).SelectMany(t => t.GetProperty("cards").EnumerateArray())
            .SelectMany(c => c.GetProperty("examples").EnumerateArray()).ToList();
        Assert.Empty(examples.Where(x => x.GetProperty("audio").ValueKind == JsonValueKind.Null).Select(x => x.GetProperty("en").GetString()));
    }

    [Fact]
    public async Task Marks_and_notes_are_kept_per_user()
    {
        var client = await SignInAsync();
        await SaveAsync(client, [Mark(true)], [Note("üçüncü tekilde -s")]);

        var (topics, notes) = await ReadAsync(client);
        Assert.True(Assert.Single(topics.EnumerateArray()).GetProperty("learned").GetBoolean());
        Assert.Equal("üçüncü tekilde -s", Assert.Single(notes.EnumerateArray()).GetProperty("text").GetString());
        Assert.Equal(0, (await ReadAsync(await SignInAsync())).Notes.GetArrayLength());
    }

    [Fact]
    public async Task The_latest_change_wins_in_any_order()
    {
        var client = await SignInAsync();
        await SaveAsync(client, [Mark(false, -1)], [Note("", -1)]);
        // An older copy that arrives late must not bring a deleted note or an old mark back.
        await SaveAsync(client, [Mark(true, -2)], [Note("eski", -2)]);
        var (topics, notes) = await ReadAsync(client);
        Assert.False(topics[0].GetProperty("learned").GetBoolean());
        Assert.Equal("", notes[0].GetProperty("text").GetString());

        // A phone clock set ahead is corrected, so a later change can still win.
        await SaveAsync(client, [], [Note("saati ileri", 500)]);
        await SaveAsync(client, [], [Note("son hali", 501)]);
        Assert.Equal("son hali", (await ReadAsync(client)).Notes[0].GetProperty("text").GetString());
    }

    [Fact]
    public async Task Simultaneous_saves_do_not_fail()
    {
        var client = await SignInAsync();
        await Task.WhenAll(Enumerable.Range(1, 10).Select(i => SaveAsync(client, [Mark(true, -i)], [Note($"not {i}", -i)])));
        Assert.Equal("not 1", (await ReadAsync(client)).Notes[0].GetProperty("text").GetString());
    }

    [Fact]
    public async Task Unknown_keys_and_zero_characters_do_not_block_the_rest()
    {
        var client = await SignInAsync();
        await SaveAsync(client, [Mark(true, key: "made-up")], [Note("x", key: "made\0up"), Note("a\0b")]);
        var (topics, notes) = await ReadAsync(client);
        Assert.Equal(0, topics.GetArrayLength());
        Assert.Equal("ab", Assert.Single(notes.EnumerateArray()).GetProperty("text").GetString());
    }

    [Fact]
    public async Task Bad_requests_get_400_and_strangers_401()
    {
        var client = await SignInAsync();
        foreach (var body in new[] { "{}", """{"topics":[],"notes":[],"answers":[]}""", """{"topics":[null],"notes":[],"answers":[]}""", """{"topics":[],"notes":[],"answers":[null]}""", """{"topics":[],"notes":[{"cardKey":"present-simple","text":null,"updatedAt":"2027-01-01T00:00:00Z"}],"answers":[]}""" })
            Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsync("/v1/me/grammar", new StringContent(body, null, "application/json"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,
            (await client.PostAsJsonAsync("/v1/me/grammar", new { topics = Array.Empty<object>(), notes = new[] { Note(new string('a', 2001)) }, answers = Array.Empty<object>() })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await api.Drafts.CreateClient().GetAsync("/v1/me/grammar")).StatusCode);
    }

    [Fact]
    public async Task Deleting_the_account_deletes_notes_and_answers()
    {
        var client = await SignInAsync();
        var text = Guid.NewGuid().ToString();
        var id = Guid.NewGuid();
        await SaveAsync(client, [Mark(true)], [Note(text)], Answer(true, id: id));
        await api.WithDbAsync(async db => Assert.True(await db.GrammarAttempts.AnyAsync(a => a.Id == id)));
        await client.DeleteAsync("/v1/me");
        await api.WithDbAsync(async db =>
        {
            Assert.False(await db.GrammarNotes.AnyAsync(n => n.Text == text));
            Assert.False(await db.GrammarAttempts.AnyAsync(a => a.Id == id));
        });
    }

    [Fact]
    public async Task Answers_are_checked_by_the_server_and_counted_once()
    {
        var client = await SignInAsync();
        var wrong = Answer(false, -30, Guid.NewGuid());
        // The same answer twice in one request and again in the next, as after a lost connection.
        await SaveAsync(client, [], [], wrong, wrong);
        await SaveAsync(client, [], [], wrong, Answer(true, -29));
        var result = Assert.Single(await ResultsAsync(client));
        Assert.Equal(Question.Key, result.GetProperty("questionKey").GetString());
        Assert.True(result.GetProperty("isCorrect").GetBoolean());
        Assert.Equal(FixedClock.Now.AddHours(-30), result.GetProperty("mistakeAt").GetDateTimeOffset());

        await SaveAsync(client, [], [], Answer(true, -5));
        Assert.Equal(JsonValueKind.Null, Assert.Single(await ResultsAsync(client)).GetProperty("mistakeAt").ValueKind);
        Assert.Empty(await ResultsAsync(await SignInAsync()));
    }

    [Fact]
    public async Task Unusable_answers_do_not_block_the_rest()
    {
        var client = await SignInAsync();
        await SaveAsync(client, [], [],
            new { id = Guid.NewGuid(), questionKey = "made\0up", selected = "x", answeredAt = FixedClock.Now },
            new { id = Guid.NewGuid(), questionKey = Question.Key, selected = "not an option", answeredAt = FixedClock.Now },
            Answer(false, id: Guid.Empty),
            Answer(true, 500));
        // The clock of the phone was ahead.
        Assert.Equal(FixedClock.Now, Assert.Single(await ResultsAsync(client)).GetProperty("answeredAt").GetDateTimeOffset());
    }

    [Fact]
    public void Mistakes_match_the_cases_shared_with_the_phone()
    {
        var json = File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "shared", "grammar-cases.json"));
        foreach (var c in JsonDocument.Parse(json).RootElement.EnumerateArray())
        {
            var result = GrammarResult.From(c.GetProperty("answers").EnumerateArray().Select(a => new GrammarAttempt
            {
                Id = Guid.NewGuid(), UserId = Guid.Empty, QuestionKey = "q", Selected = "x", IsCorrect = a[1].GetBoolean(),
                AnsweredAt = FixedClock.Now.AddHours(a[0].GetDouble()), ReceivedAt = FixedClock.Now,
            }));
            var mistake = c.GetProperty("mistakeHours");
            Assert.Equal(
                (c.GetProperty("name").GetString(), c.GetProperty("correct").GetBoolean(), mistake.ValueKind == JsonValueKind.Null ? (DateTimeOffset?)null : FixedClock.Now.AddHours(mistake.GetDouble())),
                (c.GetProperty("name").GetString(), result.IsCorrect, result.MistakeAt));
        }
    }

    public static TheoryData<string, Func<GrammarCard, GrammarCard>> BrokenCards => new()
    {
        { "needs an example", c => c with { Examples = null } },
        { "*marked* part", c => c with { Examples = [new("No mark.", "İşaret yok.")] } },
        { "*marked* part", c => c with { Examples = [new("One *star.", "Tek yıldız.")] } },
        { "needs a text", c => c with { TextTr = null, Points = null } },
        { "keys use a-z", c => c with { Key = "Büyük Harf" } },
    };

    [Theory]
    [MemberData(nameof(BrokenCards))]
    public void A_broken_card_stops_the_server(string expected, Func<GrammarCard, GrammarCard> change)
    {
        var first = GrammarCatalog.Load(GrammarCatalog.DefaultDirectory).Categories[0];
        var topic = first.Topics[0];
        var broken = first with { Topics = [topic with { Cards = [change(topic.Cards[0])] }] };
        Assert.Contains(expected, Assert.Throws<ContentImportException>(() => new GrammarCatalog([broken])).Message);
    }
}
