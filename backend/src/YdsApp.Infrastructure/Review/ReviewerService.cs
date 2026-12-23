using Microsoft.EntityFrameworkCore;
using YdsApp.Domain.Review;

namespace YdsApp.Infrastructure.Review;

public sealed class ReviewerService(AppDbContext db, TimeProvider clock)
{
    /// <summary>Returns the access key. It is not stored, so this is the only time it can be read.</summary>
    public async Task<string> AddAsync(string name, CancellationToken ct = default)
    {
        if (await db.Reviewers.AnyAsync(r => r.Name == name, ct))
            throw new InvalidOperationException($"There is already a reviewer called '{name}'.");
        var key = AccessKey.Create();
        db.Reviewers.Add(new Reviewer { Id = Guid.CreateVersion7(), Name = name, KeyHash = AccessKey.Hash(key), CreatedAt = clock.GetUtcNow() });
        await db.SaveChangesAsync(ct);
        return key;
    }

    public async Task<bool> DisableAsync(string name, CancellationToken ct = default)
    {
        var now = clock.GetUtcNow();
        return await db.Reviewers.Where(r => r.Name == name && r.DisabledAt == null)
            .ExecuteUpdateAsync(s => s.SetProperty(r => r.DisabledAt, now), ct) > 0;
    }

    public Task<Reviewer?> FindByKeyAsync(string key, CancellationToken ct)
    {
        var hash = AccessKey.Hash(key);
        return db.Reviewers.AsNoTracking().SingleOrDefaultAsync(r => r.KeyHash == hash && r.DisabledAt == null, ct);
    }

    public Task<bool> IsActiveAsync(Guid id, CancellationToken ct) =>
        db.Reviewers.AnyAsync(r => r.Id == id && r.DisabledAt == null, ct);
}
