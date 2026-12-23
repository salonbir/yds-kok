using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using YdsApp.Domain.Content;
using YdsApp.Infrastructure.Content;
using YdsApp.Infrastructure.Review;

namespace YdsApp.Tests;

/// <summary>Every test uses its own root, so approving words in one cannot change another.</summary>
public class ReviewTests(ApiFixture api) : IClassFixture<ApiFixture>
{
    private async Task<T> WithAsync<TService, T>(Func<TService, Task<T>> action) where TService : notnull
    {
        await using var scope = api.Drafts.Services.CreateAsyncScope();
        return await action(scope.ServiceProvider.GetRequiredService<TService>());
    }

    // The cookie is Secure outside development, so the client has to speak https.
    private HttpClient Client() => api.Drafts.CreateClient(new() { BaseAddress = new Uri("https://localhost") });

    private async Task<(HttpClient Client, string Name)> SignInAsync()
    {
        var name = $"reviewer-{Guid.NewGuid():N}";
        var key = await WithAsync<ReviewerService, string>(s => s.AddAsync(name));
        var client = Client();
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/panel/api/login", new { key })).StatusCode);
        return (client, name);
    }

    private static async Task<JsonObject> WordAsync(HttpClient client, string root, string key) =>
        (await client.GetFromJsonAsync<JsonArray>($"/panel/api/roots/{root}/words"))!
            .Select(w => w!.AsObject()).Single(w => (string)w["word"]!["key"]! == key);

    private static async Task<HttpResponseMessage> SetStatusAsync(HttpClient client, string root, string key, string status, string? note = null) =>
        await client.PutAsJsonAsync($"/panel/api/words/{key}/status", new { version = (int)(await WordAsync(client, root, key))["version"]!, status, note });

    /// <summary>The edit the panel would send if nothing was changed.</summary>
    private static JsonObject EditOf(JsonObject word)
    {
        var edit = word["word"]!.DeepClone().AsObject();
        edit["version"] = (int)word["version"]!;
        return edit;
    }

    [Theory]
    [InlineData("GET", "/panel/api/roots")]
    [InlineData("GET", "/panel/api/me")]
    [InlineData("PUT", "/panel/api/words/reject-verb/status")]
    public async Task Panel_needs_a_reviewer(string method, string path)
    {
        var response = await Client().SendAsync(new HttpRequestMessage(new(method), path)
        {
            Content = method == "GET" ? null : JsonContent.Create(new { version = 1, status = "published" }),
        });
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task An_app_user_is_not_a_reviewer()
    {
        var client = Client();
        var token = (await (await client.PostAsync("/v1/auth/guest", null)).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString();
        client.DefaultRequestHeaders.Authorization = new("Bearer", token);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/panel/api/roots")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/panel/api/login", new { key = token })).StatusCode);
    }

    [Fact]
    public async Task A_disabled_reviewer_is_out_at_once()
    {
        var (client, name) = await SignInAsync();
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/panel/api/me")).StatusCode);
        Assert.True(await WithAsync<ReviewerService, bool>(s => s.DisableAsync(name)));
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/panel/api/me")).StatusCode);
    }

    [Fact]
    public async Task An_edit_is_saved_recorded_and_survives_a_new_import()
    {
        var (client, name) = await SignInAsync();
        var edit = EditOf(await WordAsync(client, "tract", "attract-verb"));
        Assert.Equal("B1", (string)edit["level"]!);
        edit["meaningsTr"] = new JsonArray(" cezbetmek ");
        edit["level"] = "B2";
        Assert.Equal(HttpStatusCode.OK, (await client.PutAsJsonAsync("/panel/api/words/attract-verb", edit)).StatusCode);

        var result = await WithAsync<ContentImporter, ImportResult>(i => i.ImportDirectoryAsync(TestContent.Directory));
        Assert.True(result.Kept >= 1);

        var word = (await WordAsync(client, "tract", "attract-verb"))["word"]!;
        Assert.Equal("cezbetmek", (string)word["meaningsTr"]![0]!);
        Assert.Equal("reviewed", (string)word["levelSource"]!);
        var history = await client.GetFromJsonAsync<JsonArray>("/panel/api/words/attract-verb/history");
        Assert.Equal((name, "edited"), ((string)Assert.Single(history!)!["reviewer"]!, (string)history![0]!["action"]!));
    }

    [Fact]
    public async Task Two_reviewers_cannot_overwrite_each_other()
    {
        var (first, _) = await SignInAsync();
        var (second, _) = await SignInAsync();
        var edits = Enumerable.Range(0, 2).Select(_ => EditOf(WordAsync(first, "tract", "extract-verb").Result)).ToList();
        for (var i = 0; i < 2; i++) edits[i]["formationTr"] = $"değişiklik {i}";

        var responses = await Task.WhenAll(
            first.PutAsJsonAsync("/panel/api/words/extract-verb", edits[0]), second.PutAsJsonAsync("/panel/api/words/extract-verb", edits[1]));
        Assert.Equal([HttpStatusCode.OK, HttpStatusCode.Conflict], responses.Select(r => r.StatusCode).Order());
    }

    [Fact]
    public async Task An_edit_that_breaks_a_question_is_refused()
    {
        var (client, _) = await SignInAsync();
        var edit = EditOf(await WordAsync(client, "tract", "distract-verb"));
        edit["questions"]![0]!["answer"] = "not an option";
        var response = await client.PutAsJsonAsync("/panel/api/words/distract-verb", edit);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
        Assert.Contains("not one of the options", (string)(await response.Content.ReadFromJsonAsync<JsonObject>())!["messages"]![0]!);
    }

    [Fact]
    public async Task A_word_is_approved_after_its_parent_and_reopened_before_it()
    {
        var (client, _) = await SignInAsync();
        Assert.Equal(HttpStatusCode.UnprocessableEntity, (await SetStatusAsync(client, "fer", "difference-noun", "published")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await SetStatusAsync(client, "fer", "differ-verb", "published")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await SetStatusAsync(client, "fer", "difference-noun", "published")).StatusCode);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, (await SetStatusAsync(client, "fer", "differ-verb", "draft")).StatusCode);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, (await SetStatusAsync(client, "fer", "infer-verb", "inReview")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await SetStatusAsync(client, "fer", "infer-verb", "inReview", "Örnek yapay.")).StatusCode);
    }

    [Fact]
    public async Task A_root_goes_live_only_when_every_word_is_approved()
    {
        var (client, _) = await SignInAsync();
        var users = api.ReviewedOnly.CreateClient();
        Task<HttpResponseMessage> Publish(bool published) => client.PutAsJsonAsync("/panel/api/roots/ject/published", new { published });

        Assert.Equal(HttpStatusCode.UnprocessableEntity, (await Publish(true)).StatusCode);
        // Files list a parent before its children, so the given order always works.
        foreach (var word in (await client.GetFromJsonAsync<JsonArray>("/panel/api/roots/ject/words"))!)
            Assert.Equal(HttpStatusCode.OK, (await SetStatusAsync(client, "ject", (string)word!["word"]!["key"]!, "published")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await users.GetAsync("/v1/roots/ject")).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await Publish(true)).StatusCode);
        await api.ImportAsync(i => i.ImportAsync(TestContent.Drafts()));
        var live = await users.GetFromJsonAsync<JsonElement>("/v1/roots/ject");
        Assert.Equal(17, live.GetProperty("words").GetArrayLength());

        Assert.Equal(HttpStatusCode.NoContent, (await Publish(false)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await users.GetAsync("/v1/roots/ject")).StatusCode);
    }

    [Fact]
    public async Task Exported_files_can_be_imported_again()
    {
        var directory = Directory.CreateTempSubdirectory("ydsapp-export-").FullName;
        try
        {
            Assert.True(await WithAsync<ContentExporter, int>(e => e.ExportAsync(directory)) >= 10);
            Assert.Contains("\"level\": \"B1\"", File.ReadAllText(Path.Combine(directory, "sist.json")));
            var exported = Directory.GetFiles(directory).Select(f => ContentJson.Parse(File.ReadAllText(f))).ToList();
            Assert.Empty(ContentValidator.Validate(exported));

            var original = TestContent.Draft(ContentJson.Parse(File.ReadAllText(Path.Combine(TestContent.Directory, "sist.json"))));
            var sist = exported.Single(r => r.Key == "sist");
            Assert.Equal(JsonSerializer.Serialize(original, ContentJson.Options), JsonSerializer.Serialize(sist, ContentJson.Options));
        }
        finally
        {
            Directory.Delete(directory, recursive: true);
        }
    }
}
