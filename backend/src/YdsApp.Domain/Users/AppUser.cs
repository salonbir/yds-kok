namespace YdsApp.Domain.Users;

/// <summary>Everyone starts as a guest. Sign-in will later attach to this same row, so progress is kept.</summary>
public sealed class AppUser
{
    public required Guid Id { get; init; }
    public required DateTimeOffset CreatedAt { get; init; }
}

/// <summary>One signed-in device. Only the token's hash is stored, so a leaked database gives no access.</summary>
public sealed class UserSession
{
    public required byte[] TokenHash { get; init; }
    public required Guid UserId { get; init; }
    public required DateTimeOffset CreatedAt { get; init; }
}
