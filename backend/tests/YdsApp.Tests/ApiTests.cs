using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using YdsApp.Domain.Content;
using YdsApp.Infrastructure.Content;

namespace YdsApp.Tests;

public class ApiTests(ApiFixture api) : IClassFixture<ApiFixture>
{
    private static object Answer(Guid id, string? selected = "assist", string question = "assist-verb-q1", int daysAgo = 0) => new
    {
        id, questionKey = question, selected, durationMs = 4200, answeredAt = FixedClock.Now.AddDays(-daysAgo),
    };

    private async Task<HttpClient> SignInAsync()
    {
        var client = api.Drafts.CreateClient();
        var response = await client.PostAsync("/v1/auth/guest", null);
        response.EnsureSuccessStatusCode();
        var token = (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    private static async Task<JsonElement> SendAsync(HttpClient client, params object[] answers)
    {
        var response = await client.PostAsJsonAsync("/v1/me/answers", new { answers });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadFromJsonAsync<JsonElement>();
    }

    private static async Task<JsonElement> OnlyWordAsync(HttpClient client) =>
        Assert.Single((await client.GetFromJsonAsync<JsonElement>("/v1/me/progress")).EnumerateArray());

    [Fact]
    public async Task Root_returns_the_whole_family()
    {
        var root = await api.Drafts.CreateClient().GetFromJsonAsync<JsonElement>("/v1/roots/sist");
        var words = root.GetProperty("words").EnumerateArray().ToList();
        var assistance = words.Single(w => w.GetProperty("key").GetString() == "assistance-noun");

        Assert.Equal(27, words.Count);
        Assert.Equal("assist-verb", words[0].GetProperty("key").GetString());
        Assert.Equal("assist-verb", assistance.GetProperty("parentKey").GetString());
        Assert.Equal("B1", assistance.GetProperty("level").GetString());
        Assert.Equal(2, assistance.GetProperty("examples").GetArrayLength());
        Assert.Equal(5, assistance.GetProperty("questions")[0].GetProperty("options").GetArrayLength());
        Assert.Equal(2, root.GetProperty("lookalikes").GetArrayLength());
    }

    [Fact]
    public async Task Every_word_and_sentence_has_a_recording()
    {
        var client = api.Drafts.CreateClient();
        var missing = new List<string>();
        string? path = null;
        foreach (var root in (await client.GetFromJsonAsync<JsonElement>("/v1/roots")).EnumerateArray())
            foreach (var word in (await client.GetFromJsonAsync<JsonElement>($"/v1/roots/{root.GetProperty("key").GetString()}")).GetProperty("words").EnumerateArray())
            {
                path = word.GetProperty("audio").GetString();
                if (path is null) missing.Add(word.GetProperty("lemma").GetString()!);
                missing.AddRange(word.GetProperty("examples").EnumerateArray()
                    .Where(x => x.GetProperty("audio").ValueKind == JsonValueKind.Null).Select(x => x.GetProperty("en").GetString()!));
            }

        Assert.Empty(missing);
        var file = await client.GetAsync(path);
        Assert.Equal((HttpStatusCode.OK, "audio/mpeg"), (file.StatusCode, file.Content.Headers.ContentType?.MediaType));
    }

    [Fact]
    public void Every_word_in_the_files_is_published()
    {
        var roots = Directory.GetFiles(TestContent.Directory, "*.json").Select(f => ContentJson.Parse(File.ReadAllText(f)));
        Assert.All(roots, r => Assert.True(r.Status == ContentStatus.Published && r.Words.All(w => w.Status == ContentStatus.Published), r.Key));
    }

    [Fact]
    public async Task Unreviewed_content_is_hidden()
    {
        var client = api.ReviewedOnly.CreateClient();

        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/v1/roots/sist")).StatusCode);
        var list = await client.GetFromJsonAsync<JsonElement>("/v1/roots");
        Assert.DoesNotContain(list.EnumerateArray(), r => r.GetProperty("key").GetString() == "sist");
    }

    [Theory]
    [InlineData(null)]
    [InlineData("made-up-token")]
    public async Task Progress_needs_a_valid_token(string? token)
    {
        var client = api.Drafts.CreateClient();
        if (token is not null)
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/v1/me/progress")).StatusCode);
    }

    [Fact]
    public async Task Sending_the_same_answer_twice_counts_once()
    {
        var client = await SignInAsync();
        var answer = Answer(Guid.NewGuid());

        Assert.Equal(1, (await SendAsync(client, answer, answer)).GetProperty("accepted").GetArrayLength());
        Assert.Equal(1, (await SendAsync(client, answer)).GetProperty("duplicates").GetArrayLength());
        Assert.Equal(1, (await OnlyWordAsync(client)).GetProperty("correctCount").GetInt32());
    }

    [Fact]
    public async Task Simultaneous_batches_lose_nothing()
    {
        var client = await SignInAsync();
        await Task.WhenAll(Enumerable.Range(0, 12).Select(i => SendAsync(client, Answer(Guid.NewGuid(), daysAgo: i))));

        Assert.Equal(12, (await OnlyWordAsync(client)).GetProperty("correctCount").GetInt32());
    }

    [Fact]
    public async Task Late_offline_answers_give_the_same_state()
    {
        var client = await SignInAsync();
        await SendAsync(client, Answer(Guid.NewGuid(), daysAgo: 0));
        await SendAsync(client, Answer(Guid.NewGuid(), daysAgo: 5), Answer(Guid.NewGuid(), daysAgo: 4));

        Assert.Equal("learned", (await OnlyWordAsync(client)).GetProperty("stage").GetString());
    }

    [Fact]
    public async Task Bad_answers_are_reported_without_blocking_good_ones()
    {
        var client = await SignInAsync();
        var result = await SendAsync(client,
            Answer(Guid.NewGuid()),
            Answer(Guid.NewGuid(), question: "no-such-question"),
            Answer(Guid.NewGuid(), selected: "not an option"),
            Answer(Guid.Empty));

        Assert.Equal(1, result.GetProperty("accepted").GetArrayLength());
        Assert.Equal(["unknown_question", "unknown_option", "invalid_id"],
            result.GetProperty("rejected").EnumerateArray().Select(r => r.GetProperty("reason").GetString()!));
    }

    [Fact]
    public async Task Skipped_is_wrong_and_a_fast_phone_clock_is_corrected()
    {
        var client = await SignInAsync();
        await SendAsync(client, Answer(Guid.NewGuid(), selected: null, daysAgo: -30));

        var word = await OnlyWordAsync(client);
        Assert.Equal(1, word.GetProperty("wrongCount").GetInt32());
        Assert.Equal(FixedClock.Now, word.GetProperty("lastAnsweredAt").GetDateTimeOffset());
    }

    [Theory]
    [InlineData("""{"answers":[]}""")]
    [InlineData("""{"answers":null}""")]
    [InlineData("""{"answers":[{"id":"x"}]}""")]
    [InlineData("""{"answers":[null]}""")]
    [InlineData("""{}""")]
    public async Task Malformed_requests_get_400(string body)
    {
        var client = await SignInAsync();
        var response = await client.PostAsync("/v1/me/answers", new StringContent(body, null, "application/json"));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task A_zero_character_is_not_a_server_error()
    {
        // PostgreSQL cannot store or compare text with this character and would fail the whole request.
        var client = await SignInAsync();
        var result = await SendAsync(client, Answer(Guid.NewGuid(), question: "a\0b"), Answer(Guid.NewGuid()));
        Assert.Equal(1, result.GetProperty("accepted").GetArrayLength());
        Assert.Equal(1, result.GetProperty("rejected").GetArrayLength());
    }

    [Theory]
    [InlineData("/v1/roots", true)]
    [InlineData("/v1/grammar", true)]
    [InlineData("/v1/me/grammar", false)]
    [InlineData("/v1/me/progress", false)]
    public async Task Only_public_content_is_compressed(string path, bool compressed)
    {
        var client = await SignInAsync();
        client.DefaultRequestHeaders.AcceptEncoding.ParseAdd("gzip");
        var response = await client.GetAsync(path);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(compressed, response.Content.Headers.ContentEncoding.Contains("gzip"));
    }

    [Fact]
    public async Task Goal_is_saved_and_replaced()
    {
        var client = await SignInAsync();
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/v1/me/goal")).StatusCode);

        // The first one is what app versions with a daily limit send; the extra field must not break them.
        foreach (object body in new object[] { new { exam = "yds", examDate = "2027-03-28", dailyMinutes = 20 }, new { exam = "yokdil", examDate = "2027-07-25" } })
            Assert.Equal(HttpStatusCode.NoContent, (await client.PutAsJsonAsync("/v1/me/goal", body)).StatusCode);

        var goal = await client.GetFromJsonAsync<JsonElement>("/v1/me/goal");
        Assert.Equal(("yokdil", "2027-07-25"), (goal.GetProperty("exam").GetString(), goal.GetProperty("examDate").GetString()));
        Assert.Equal(HttpStatusCode.BadRequest,
            (await client.PutAsJsonAsync("/v1/me/goal", new { exam = "toefl", examDate = "2027-03-28" })).StatusCode);
    }

    [Fact]
    public async Task Users_only_see_their_own_progress()
    {
        await SendAsync(await SignInAsync(), Answer(Guid.NewGuid()));
        var other = await SignInAsync();
        Assert.Equal(0, (await other.GetFromJsonAsync<JsonElement>("/v1/me/progress")).GetArrayLength());
    }

    [Fact]
    public async Task Deleting_the_account_removes_everything()
    {
        var client = await SignInAsync();
        var id = Guid.NewGuid();
        await SendAsync(client, Answer(id));

        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync("/v1/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/v1/me/progress")).StatusCode);
        await api.WithDbAsync(async db => Assert.False(await db.Attempts.AnyAsync(a => a.Id == id)));
    }

    [Fact]
    public async Task Reimport_updates_text_and_hides_removed_words()
    {
        // A separate root, so other tests that read "sist" are not affected.
        var template = ContentJson.Parse(File.ReadAllText(Path.Combine(TestContent.Directory, "sist.json")));
        WordEntry Copy(int i) => template.Words[i] with
        {
            Key = $"copy-{i}", ParentKey = null, Status = ContentStatus.Published,
            Questions = [template.Words[i].Questions[0] with { Key = $"copy-{i}-q1" }],
        };
        var first = template with { Key = "copy", Order = 0, Status = ContentStatus.Published, Words = [Copy(0), Copy(4)] };
        var second = first with { MeaningTr = "yeni anlam", Words = [Copy(0) with { Examples = [new("New one.", "Yeni."), new("Two.", "İki.")] }] };

        await api.ImportAsync(i => i.ImportAsync([first]));
        await api.ImportAsync(i => i.ImportAsync([first]));
        await api.ImportAsync(i => i.ImportAsync([second]));

        // Order 0 comes before "sist" (1); the key alone would do the same, so a later order is checked as well.
        var list = await api.Drafts.CreateClient().GetFromJsonAsync<JsonElement>("/v1/roots");
        Assert.Equal("copy", list[0].GetProperty("key").GetString());
        await api.ImportAsync(i => i.ImportAsync([second with { Order = 999 }]));
        list = await api.Drafts.CreateClient().GetFromJsonAsync<JsonElement>("/v1/roots");
        Assert.Equal("copy", list[list.GetArrayLength() - 1].GetProperty("key").GetString());

        var root = await api.ReviewedOnly.CreateClient().GetFromJsonAsync<JsonElement>("/v1/roots/copy");
        var word = Assert.Single(root.GetProperty("words").EnumerateArray());
        Assert.Equal("yeni anlam", root.GetProperty("meaningTr").GetString());
        Assert.Equal("New one.", word.GetProperty("examples")[0].GetProperty("en").GetString());
        await api.WithDbAsync(async db => Assert.Equal(ContentStatus.Retired, (await db.Words.SingleAsync(w => w.Key == "copy-4")).Status));

        var moved = first with { Key = "elsewhere" };
        await Assert.ThrowsAsync<ContentImportException>(() => api.ImportAsync(i => i.ImportAsync([moved])));
    }
}
