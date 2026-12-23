using Microsoft.EntityFrameworkCore;
using YdsApp.Domain.Users;

namespace YdsApp.Infrastructure.Users;

public sealed record GuestSession(Guid UserId, string Token);

public sealed class UserService(AppDbContext db, TimeProvider clock)
{
    public async Task<GuestSession> CreateGuestAsync(CancellationToken ct)
    {
        var token = AccessKey.Create();
        var user = new AppUser { Id = Guid.CreateVersion7(), CreatedAt = clock.GetUtcNow() };
        db.Users.Add(user);
        db.Sessions.Add(new UserSession { TokenHash = AccessKey.Hash(token), UserId = user.Id, CreatedAt = user.CreatedAt });
        await db.SaveChangesAsync(ct);
        return new GuestSession(user.Id, token);
    }

    public Task<Guid?> FindUserIdByTokenAsync(string token, CancellationToken ct)
    {
        var hash = AccessKey.Hash(token);
        return db.Sessions.Where(s => s.TokenHash == hash).Select(s => (Guid?)s.UserId).SingleOrDefaultAsync(ct);
    }

    public Task<StudyGoal?> FindGoalAsync(Guid userId, CancellationToken ct) =>
        db.Goals.AsNoTracking().SingleOrDefaultAsync(g => g.UserId == userId, ct);

    public async Task SaveGoalAsync(Guid userId, Exam exam, DateOnly examDate, CancellationToken ct)
    {
        // One statement, so saving twice at the same moment cannot fail on the primary key.
        var now = clock.GetUtcNow();
        await db.Database.ExecuteSqlAsync($"""
            INSERT INTO study_goals ("UserId", "Exam", "ExamDate", "UpdatedAt")
            VALUES ({userId}, {exam.ToString()}, {examDate}, {now})
            ON CONFLICT ("UserId") DO UPDATE SET "Exam" = EXCLUDED."Exam", "ExamDate" = EXCLUDED."ExamDate", "UpdatedAt" = EXCLUDED."UpdatedAt"
            """, ct);
    }

    /// <summary>Permanently removes the user. The database cascades to sessions, answers and progress.</summary>
    public Task DeleteAsync(Guid userId, CancellationToken ct) =>
        db.Users.Where(u => u.Id == userId).ExecuteDeleteAsync(ct);
}
