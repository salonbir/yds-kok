using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using YdsApp.Domain.Content;
using YdsApp.Infrastructure.Content;
using YdsApp.Infrastructure.Review;

namespace YdsApp.Api;

public sealed record PanelLoginRequest(string Key);
public sealed record StatusRequest(int Version, ContentStatus Status, string? Note = null);
public sealed record PublishRequest(bool Published);
public sealed record ReviewWordResponse(int Version, WordEntry Word);

/// <summary>The content panel under /panel. Everything except the login needs a reviewer's cookie.</summary>
public static class ReviewEndpoints
{
    public const string Scheme = "Reviewer";
    public const string LoginRateLimit = "panel-login";
    private const int MaxNoteLength = 1000;

    /// <summary>
    /// A cookie rather than a token in the page: scripts cannot read it (HttpOnly), other sites cannot
    /// make the browser send it (SameSite=Strict), and /panel is the only path that receives it.
    /// </summary>
    public static void AddReviewerCookie(this AuthenticationBuilder auth, bool isDevelopment) => auth.AddCookie(Scheme, o =>
    {
        o.Cookie.Name = "panel";
        o.Cookie.Path = "/panel";
        o.Cookie.HttpOnly = true;
        o.Cookie.SameSite = SameSiteMode.Strict;
        o.Cookie.SecurePolicy = isDevelopment ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
        o.ExpireTimeSpan = TimeSpan.FromHours(12);
        o.SlidingExpiration = true;
        // This is an API: answer 401 instead of redirecting to a login page.
        o.Events.OnRedirectToLogin = context =>
        {
            context.Response.StatusCode = StatusCodes.Status401Unauthorized;
            return Task.CompletedTask;
        };
        // Checked on every request, so a disabled reviewer is out at once and not after 12 hours.
        o.Events.OnValidatePrincipal = async context =>
        {
            var reviewers = context.HttpContext.RequestServices.GetRequiredService<ReviewerService>();
            if (!await reviewers.IsActiveAsync(context.Principal!.UserId(), context.HttpContext.RequestAborted))
                context.RejectPrincipal();
        };
    });

    public static void MapReviewPanel(this WebApplication app)
    {
        var panel = app.MapGroup("/panel/api").RequireAuthorization(p => p.AddAuthenticationSchemes(Scheme).RequireAuthenticatedUser());

        panel.MapPost("/login", async (PanelLoginRequest request, ReviewerService reviewers, HttpContext http, CancellationToken ct) =>
        {
            if (await reviewers.FindByKeyAsync(request.Key.Trim(), ct) is not { } reviewer)
                return Results.Unauthorized();
            var identity = new ClaimsIdentity(
                [new Claim(ClaimTypes.NameIdentifier, reviewer.Id.ToString()), new Claim(ClaimTypes.Name, reviewer.Name)], Scheme);
            await http.SignInAsync(Scheme, new ClaimsPrincipal(identity));
            return Results.Ok(new { reviewer.Name });
        }).AllowAnonymous().RequireRateLimiting(LoginRateLimit);

        panel.MapPost("/logout", (HttpContext http) => http.SignOutAsync(Scheme));
        panel.MapGet("/me", (ClaimsPrincipal user) => new { user.Identity!.Name });

        panel.MapGet("/roots", (ReviewService review, CancellationToken ct) => review.ListRootsAsync(ct));
        panel.MapGet("/roots/{key}/words", async (string key, ReviewService review, CancellationToken ct) =>
            (await review.ListWordsAsync(key, ct)).Select(ToResponse));
        panel.MapPut("/roots/{key}/published", async (string key, PublishRequest request, ReviewService review, ClaimsPrincipal user, CancellationToken ct) =>
            ToResult(await review.SetRootPublishedAsync(key, request.Published, user.UserId(), ct)));

        panel.MapPut("/words/{key}", async (string key, WordEdit edit, ReviewService review, ClaimsPrincipal user, CancellationToken ct) =>
            ToResult(await review.EditAsync(key, edit, user.UserId(), ct)));
        panel.MapPut("/words/{key}/status", async (string key, StatusRequest request, ReviewService review, ClaimsPrincipal user, CancellationToken ct) =>
        {
            if (request.Status == ContentStatus.Retired)
                return Refuse(["Bu durum panelden verilemez."], StatusCodes.Status422UnprocessableEntity);
            if (request.Note?.Length > MaxNoteLength)
                return Refuse([$"Not en fazla {MaxNoteLength} karakter olabilir."], StatusCodes.Status422UnprocessableEntity);
            if (request.Status == ContentStatus.InReview && string.IsNullOrWhiteSpace(request.Note))
                return Refuse(["Sorunun ne olduğunu yazın."], StatusCodes.Status422UnprocessableEntity);
            return ToResult(await review.SetStatusAsync(key, request.Version, request.Status, request.Note, user.UserId(), ct));
        });
        panel.MapGet("/words/{key}/history", (string key, ReviewService review, CancellationToken ct) => review.HistoryAsync(key, ct));
    }

    private static ReviewWordResponse ToResponse(Word word) => new(word.Version, word.ToEntry());

    private static IResult ToResult(ReviewResult result) => result.Error switch
    {
        null => result.Word is { } word ? Results.Ok(ToResponse(word)) : Results.NoContent(),
        ReviewError.NotFound => Results.NotFound(),
        ReviewError.ChangedByOther => Refuse(result.Messages, StatusCodes.Status409Conflict),
        _ => Refuse(result.Messages, StatusCodes.Status422UnprocessableEntity),
    };

    private static IResult Refuse(IReadOnlyList<string> messages, int status) => Results.Json(new { messages }, statusCode: status);
}
