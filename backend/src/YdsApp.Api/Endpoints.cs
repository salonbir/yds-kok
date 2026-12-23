using System.Security.Claims;
using YdsApp.Domain.Progress;
using YdsApp.Infrastructure;
using YdsApp.Infrastructure.Content;
using YdsApp.Infrastructure.Grammar;
using YdsApp.Infrastructure.Progress;
using YdsApp.Infrastructure.Users;

namespace YdsApp.Api;

public static class Endpoints
{
    public const string GuestRateLimit = "guest";

    public static void MapYdsApi(this WebApplication app)
    {
        app.MapGet("/health", async (AppDbContext db, CancellationToken ct) =>
            await db.Database.CanConnectAsync(ct) ? Results.Ok() : Results.StatusCode(StatusCodes.Status503ServiceUnavailable));

        var v1 = app.MapGroup("/v1");

        v1.MapPost("/auth/guest", (UserService users, CancellationToken ct) => users.CreateGuestAsync(ct))
            .RequireRateLimiting(GuestRateLimit);

        v1.MapGet("/roots", (ContentReader content, CancellationToken ct) => content.ListRootsAsync(ct));

        v1.MapGet("/roots/{key}", async (string key, ContentReader content, AudioCatalog audio, CancellationToken ct) =>
            await content.FindRootAsync(key, ct) is { } root ? Results.Ok(RootResponse.From(root, audio)) : Results.NotFound());

        // One file for everything: the app keeps it on the phone, so grammar can be read without a connection.
        v1.MapGet("/grammar", (GrammarCatalog grammar, AudioCatalog audio) => grammar.Categories.Select(c => GrammarCategoryResponse.From(c, audio)));

        var mine = v1.MapGroup("/me").RequireAuthorization();

        mine.MapGet("/progress", async (ClaimsPrincipal user, ProgressService progress, CancellationToken ct) =>
            (await progress.GetAsync(user.UserId(), ct)).Select(WordProgressResponse.From));

        mine.MapPost("/answers", SubmitAnswersAsync);

        mine.MapGet("/grammar", (ClaimsPrincipal user, GrammarProgressService grammar, CancellationToken ct) => grammar.GetAsync(user.UserId(), ct));

        mine.MapPost("/grammar", SaveGrammarAsync);

        mine.MapGet("/goal", async (ClaimsPrincipal user, UserService users, CancellationToken ct) =>
            await users.FindGoalAsync(user.UserId(), ct) is { } goal
                ? Results.Ok(new GoalContract(goal.Exam, goal.ExamDate))
                : Results.NotFound());

        mine.MapPut("/goal", async (GoalContract goal, ClaimsPrincipal user, UserService users, CancellationToken ct) =>
        {
            await users.SaveGoalAsync(user.UserId(), goal.Exam, goal.ExamDate, ct);
            return Results.NoContent();
        });

        mine.MapDelete("/", async (ClaimsPrincipal user, UserService users, CancellationToken ct) =>
        {
            await users.DeleteAsync(user.UserId(), ct);
            return Results.NoContent();
        });
    }

    private static async Task<IResult> SaveGrammarAsync(
        SaveGrammarRequest request, ClaimsPrincipal user, GrammarProgressService grammar, CancellationToken ct)
    {
        if (request.Topics.Count + request.Notes.Count + request.Answers.Count is 0 or > GrammarProgressService.MaxBatchSize
            || request.Topics.Contains(null!) || request.Notes.Contains(null!) || request.Answers.Contains(null!))
            return Results.ValidationProblem(new Dictionary<string, string[]>
            {
                ["items"] = [$"Send between 1 and {GrammarProgressService.MaxBatchSize} items."],
            });
        if (request.Notes.Any(n => n.Text.Length > GrammarNote.MaxLength))
            return Results.ValidationProblem(new Dictionary<string, string[]>
            {
                ["notes"] = [$"A note can have at most {GrammarNote.MaxLength} characters."],
            });
        return await grammar.SaveAsync(user.UserId(), request.Topics, request.Notes, request.Answers, ct) ? Results.NoContent() : Results.Unauthorized();
    }

    private static async Task<IResult> SubmitAnswersAsync(
        SubmitAnswersRequest request, ClaimsPrincipal user, ProgressService progress, CancellationToken ct)
    {
        // The JSON settings refuse a missing list, but not a null inside it.
        if (request.Answers.Count is 0 or > ProgressService.MaxBatchSize || request.Answers.Contains(null!))
            return Results.ValidationProblem(new Dictionary<string, string[]>
            {
                ["answers"] = [$"Send between 1 and {ProgressService.MaxBatchSize} answers."],
            });

        var result = await progress.SubmitAsync(user.UserId(), request.Answers, ct);
        return result is null
            ? Results.Unauthorized()
            : Results.Ok(new SubmitAnswersResponse(
                result.Accepted, result.Duplicates, result.Rejected, result.UpdatedWords.Select(WordProgressResponse.From)));
    }
}
