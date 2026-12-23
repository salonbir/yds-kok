namespace YdsApp.Domain.Review;

/// <summary>Someone who checks content. Separate from app users: a learner can never become one by accident.</summary>
public sealed class Reviewer
{
    public required Guid Id { get; init; }
    public required string Name { get; init; }

    /// <summary>Hash of the access key. The key itself is shown once, when it is created.</summary>
    public required byte[] KeyHash { get; init; }
    public required DateTimeOffset CreatedAt { get; init; }

    /// <summary>Disabled instead of deleted, so the history still says who made a change.</summary>
    public DateTimeOffset? DisabledAt { get; set; }
}

public enum RevisionAction { Edited, Approved, Flagged, Reopened, RootPublished, RootUnpublished }

/// <summary>One change made in the review panel. Rows are only ever added.</summary>
public sealed class ContentRevision
{
    public long Id { get; init; }
    public required string RootKey { get; init; }

    /// <summary>Null when the change is about the whole root.</summary>
    public string? WordKey { get; init; }
    public required Guid ReviewerId { get; init; }
    public required RevisionAction Action { get; init; }
    public string? Note { get; init; }

    /// <summary>For edits: the whole word before the change, so any edit can be undone.</summary>
    public string? Before { get; init; }
    public required DateTimeOffset At { get; init; }
}
