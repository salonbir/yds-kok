using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using YdsApp.Domain.Content;
using YdsApp.Infrastructure;
using YdsApp.Infrastructure.Content;

namespace YdsApp.Tests;

public static class TestContent
{
    public static readonly string Directory = Path.Combine(AppContext.BaseDirectory, "content", "roots");

    /// <summary>The real files as they were before approval, so the tests can check how approval works.</summary>
    public static List<RootFile> Drafts() => System.IO.Directory.GetFiles(Directory, "*.json").Select(f => Draft(ContentJson.Parse(File.ReadAllText(f)))).ToList();

    public static RootFile Draft(RootFile root) => root with
    {
        Status = ContentStatus.Draft, Words = root.Words.Select(w => w with { Status = ContentStatus.Draft }).ToList(),
    };
}

public sealed class FixedClock : TimeProvider
{
    public static readonly DateTimeOffset Now = new(2027, 1, 20, 12, 0, 0, TimeSpan.Zero);
    public override DateTimeOffset GetUtcNow() => Now;
}

/// <summary>
/// Runs the real API on a real PostgreSQL, in a new database that is dropped afterwards.
/// An in-memory database would not check row locks, foreign keys or JSON columns.
/// </summary>
public sealed class ApiFixture : IAsyncLifetime
{
    private readonly string _connection;

    public ApiFixture()
    {
        var server = Environment.GetEnvironmentVariable("YDSAPP_TEST_DB")
            ?? "Host=localhost;Port=5433;Username=ydsapp;Password=ydsapp_dev";
        _connection = new NpgsqlConnectionStringBuilder(server) { Database = $"ydsapp_test_{Guid.NewGuid():N}" }.ConnectionString;
        Drafts = CreateApi(includeUnreviewed: true);
        ReviewedOnly = CreateApi(includeUnreviewed: false);
    }

    public WebApplicationFactory<Program> Drafts { get; }
    public WebApplicationFactory<Program> ReviewedOnly { get; }

    public async Task InitializeAsync()
    {
        await WithDbAsync(db => db.Database.MigrateAsync());
        await ImportAsync(i => i.ImportAsync(TestContent.Drafts()));
    }

    public async Task DisposeAsync()
    {
        await WithDbAsync(db => db.Database.EnsureDeletedAsync());
        await Drafts.DisposeAsync();
        await ReviewedOnly.DisposeAsync();
    }

    public async Task WithDbAsync(Func<AppDbContext, Task> action)
    {
        await using var scope = Drafts.Services.CreateAsyncScope();
        await action(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    public async Task ImportAsync(Func<ContentImporter, Task> action)
    {
        await using var scope = Drafts.Services.CreateAsyncScope();
        await action(scope.ServiceProvider.GetRequiredService<ContentImporter>());
    }

    private WebApplicationFactory<Program> CreateApi(bool includeUnreviewed) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(b =>
        {
            b.UseEnvironment("Testing");
            b.UseSetting("ConnectionStrings:Database", _connection);
            b.UseSetting("Content:IncludeUnreviewed", includeUnreviewed.ToString());
            b.UseSetting("RateLimits:GuestsPerHour", "1000");
            b.ConfigureTestServices(s => s.AddSingleton<TimeProvider>(new FixedClock()));
        });
}
