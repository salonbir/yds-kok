using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication;
using Microsoft.EntityFrameworkCore;
using YdsApp.Api;
using YdsApp.Infrastructure;
using YdsApp.Infrastructure.Content;
using YdsApp.Infrastructure.Grammar;
using YdsApp.Infrastructure.Progress;
using YdsApp.Infrastructure.Review;
using YdsApp.Infrastructure.Users;

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.ConfigureKestrel(o => o.Limits.MaxRequestBodySize = 256 * 1024);

builder.Services.AddDbContext<AppDbContext>((services, options) => options.UseNpgsql(
    services.GetRequiredService<IConfiguration>().GetConnectionString("Database")
    ?? throw new InvalidOperationException("ConnectionStrings:Database is not set.")));
builder.Services.AddSingleton(services =>
    services.GetRequiredService<IConfiguration>().GetSection("Content").Get<ContentOptions>() ?? new ContentOptions());
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddScoped<ContentReader>();
builder.Services.AddScoped<ContentImporter>();
builder.Services.AddSingleton<AudioCatalog>();
builder.Services.AddScoped<ContentExporter>();
builder.Services.AddScoped<AppBundle>();
builder.Services.AddScoped<ReviewService>();
builder.Services.AddScoped<ReviewerService>();
builder.Services.AddScoped<UserService>();
builder.Services.AddScoped<ProgressService>();
builder.Services.AddSingleton(_ => GrammarCatalog.Load(GrammarCatalog.DefaultDirectory));
builder.Services.AddScoped<GrammarProgressService>();

builder.Services.ConfigureHttpJsonOptions(o =>
{
    o.SerializerOptions.RespectNullableAnnotations = true;
    o.SerializerOptions.RespectRequiredConstructorParameters = true;
    o.SerializerOptions.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.CamelCase, allowIntegerValues: false));
});
// Only the web preview of the mobile app needs this; phones do not use CORS.
if (builder.Environment.IsDevelopment())
    builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.WithOrigins("http://localhost:8081", "http://127.0.0.1:8081").AllowAnyHeader().AllowAnyMethod()));
builder.Services.AddProblemDetails();
// Lesson content is a lot of repeated text, and phones download all of it.
builder.Services.AddResponseCompression(o => o.EnableForHttps = true);
builder.Services.AddAuthentication(TokenAuthenticationHandler.SchemeName)
    .AddScheme<AuthenticationSchemeOptions, TokenAuthenticationHandler>(TokenAuthenticationHandler.SchemeName, null)
    .AddReviewerCookie(builder.Environment.IsDevelopment());
builder.Services.AddAuthorization();

// Creating a guest needs no login, so it is the one call a script could use to fill the database.
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    o.AddPolicy(Endpoints.GuestRateLimit, http => RateLimitPartition.GetFixedWindowLimiter(
        http.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = http.RequestServices.GetRequiredService<IConfiguration>().GetValue("RateLimits:GuestsPerHour", 60),
            Window = TimeSpan.FromHours(1),
        }));
    o.AddPolicy(ReviewEndpoints.LoginRateLimit, http => RateLimitPartition.GetFixedWindowLimiter(
        http.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(5) }));
});

var app = builder.Build();

// Database changes are explicit commands, not a side effect of starting the server.
switch (args)
{
    case ["migrate"]:
        await using (var scope = app.Services.CreateAsyncScope())
            await scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.MigrateAsync();
        Console.WriteLine("Database is up to date.");
        return 0;

    case ["import", var directory]:
        await using (var scope = app.Services.CreateAsyncScope())
        {
            try
            {
                Console.WriteLine(await scope.ServiceProvider.GetRequiredService<ContentImporter>().ImportDirectoryAsync(directory));
                return 0;
            }
            catch (ContentImportException e)
            {
                Console.Error.WriteLine(e.Message);
                return 1;
            }
        }

    case ["export", var directory]:
        await using (var scope = app.Services.CreateAsyncScope())
            Console.WriteLine($"{await scope.ServiceProvider.GetRequiredService<ContentExporter>().ExportAsync(directory)} files written.");
        return 0;

    case ["export-app", var directory]:
        await using (var scope = app.Services.CreateAsyncScope())
            Console.WriteLine(await scope.ServiceProvider.GetRequiredService<AppBundle>().WriteAsync(directory));
        return 0;

    case ["add-reviewer", var name]:
        await using (var scope = app.Services.CreateAsyncScope())
            Console.WriteLine($"Access key for {name} (shown only once): {await scope.ServiceProvider.GetRequiredService<ReviewerService>().AddAsync(name)}");
        return 0;

    case ["disable-reviewer", var name]:
        await using (var scope = app.Services.CreateAsyncScope())
            Console.WriteLine(await scope.ServiceProvider.GetRequiredService<ReviewerService>().DisableAsync(name) ? "Disabled." : "No active reviewer has that name.");
        return 0;
}

if (app.Environment.IsProduction() && app.Services.GetRequiredService<ContentOptions>().IncludeUnreviewed)
    throw new InvalidOperationException("Content:IncludeUnreviewed must be off in production.");

// Read now, so a broken grammar file stops the deployment and not the first user.
app.Services.GetRequiredService<GrammarCatalog>();

app.UseExceptionHandler();
app.UseStatusCodePages();
if (app.Environment.IsDevelopment())
    app.UseCors();
// The panel's own page. The strict policy means text typed by a reviewer can never run as a script.
app.UseDefaultFiles();
app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = context =>
    {
        var headers = context.Context.Response.Headers;
        headers.ContentSecurityPolicy = "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
        headers.XContentTypeOptions = "nosniff";
        // A recording never changes under the same name; pages do.
        headers.CacheControl = context.Context.Request.Path.StartsWithSegments("/audio") ? "public, max-age=31536000, immutable" : "no-cache";
    },
});
// Only public content: compressing answers that hold secrets, such as a sign-in token, over HTTPS can leak them.
app.UseWhen(http => http.Request.Path.StartsWithSegments("/v1/roots") || http.Request.Path.StartsWithSegments("/v1/grammar"), branch => branch.UseResponseCompression());
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();
app.MapYdsApi();
app.MapReviewPanel();

// A page for looking at content while building. It is not published and does not exist outside development.
if (app.Environment.IsDevelopment())
    app.MapGet("/", () => Results.File(Path.Combine(app.Environment.ContentRootPath, "preview", "index.html"), "text/html"));

await app.RunAsync();
return 0;

public partial class Program;
