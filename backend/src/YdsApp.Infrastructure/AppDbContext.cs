using Microsoft.EntityFrameworkCore;
using YdsApp.Domain.Content;
using YdsApp.Domain.Progress;
using YdsApp.Domain.Review;
using YdsApp.Domain.Users;

namespace YdsApp.Infrastructure;

public sealed class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<WordRoot> Roots => Set<WordRoot>();
    public DbSet<Word> Words => Set<Word>();
    public DbSet<Question> Questions => Set<Question>();
    public DbSet<AppUser> Users => Set<AppUser>();
    public DbSet<UserSession> Sessions => Set<UserSession>();
    public DbSet<StudyGoal> Goals => Set<StudyGoal>();
    public DbSet<AnswerAttempt> Attempts => Set<AnswerAttempt>();
    public DbSet<WordProgress> WordProgress => Set<WordProgress>();

    public DbSet<GrammarTopicMark> GrammarTopicMarks => Set<GrammarTopicMark>();
    public DbSet<GrammarNote> GrammarNotes => Set<GrammarNote>();
    public DbSet<GrammarAttempt> GrammarAttempts => Set<GrammarAttempt>();

    public DbSet<Reviewer> Reviewers => Set<Reviewer>();
    public DbSet<ContentRevision> Revisions => Set<ContentRevision>();

    protected override void ConfigureConventions(ModelConfigurationBuilder builder)
    {
        // Text enums stay readable in the database and survive reordering of the C# enum.
        builder.Properties<ContentStatus>().HaveConversion<string>().HaveMaxLength(20);
        builder.Properties<CefrLevel>().HaveConversion<string>().HaveMaxLength(2);
        builder.Properties<PartOfSpeech>().HaveConversion<string>().HaveMaxLength(20);
        builder.Properties<QuestionType>().HaveConversion<string>().HaveMaxLength(20);
        builder.Properties<LevelSource>().HaveConversion<string>().HaveMaxLength(20);
        builder.Properties<RevisionAction>().HaveConversion<string>().HaveMaxLength(20);
        builder.Properties<Exam>().HaveConversion<string>().HaveMaxLength(20);
        builder.Properties<LearningStage>().HaveConversion<string>().HaveMaxLength(20);
    }

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Entity<WordRoot>(e =>
        {
            e.ToTable("roots");
            e.HasKey(x => x.Key);
            e.Property(x => x.Key).HasMaxLength(80);
            e.OwnsMany(x => x.Lookalikes, o => o.ToJson());
            e.HasMany(x => x.Words).WithOne().HasForeignKey(x => x.RootKey).OnDelete(DeleteBehavior.Restrict);
        });

        model.Entity<Word>(e =>
        {
            e.ToTable("words");
            e.HasKey(x => x.Key);
            e.Property(x => x.Key).HasMaxLength(80);
            e.Property(x => x.Version).IsConcurrencyToken();
            e.OwnsMany(x => x.Examples, o => o.ToJson());
            e.HasOne<Word>().WithMany().HasForeignKey(x => x.ParentKey).OnDelete(DeleteBehavior.Restrict);
            e.HasMany(x => x.Questions).WithOne().HasForeignKey(x => x.WordKey).OnDelete(DeleteBehavior.Restrict);
        });

        model.Entity<Question>(e =>
        {
            e.ToTable("questions");
            e.HasKey(x => x.Key);
            e.Property(x => x.Key).HasMaxLength(80);
        });

        model.Entity<Reviewer>(e =>
        {
            e.ToTable("reviewers");
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.Name).HasMaxLength(80);
            e.HasIndex(x => x.Name).IsUnique();
            e.HasIndex(x => x.KeyHash).IsUnique();
        });

        model.Entity<ContentRevision>(e =>
        {
            e.ToTable("content_revisions");
            e.Property(x => x.Before).HasColumnType("jsonb");
            e.Property(x => x.Note).HasMaxLength(1000);
            e.HasIndex(x => x.WordKey);
            e.HasOne<WordRoot>().WithMany().HasForeignKey(x => x.RootKey).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Word>().WithMany().HasForeignKey(x => x.WordKey).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Reviewer>().WithMany().HasForeignKey(x => x.ReviewerId).OnDelete(DeleteBehavior.Restrict);
        });

        model.Entity<AppUser>(e =>
        {
            e.ToTable("users");
            e.Property(x => x.Id).ValueGeneratedNever();
        });

        model.Entity<UserSession>(e =>
        {
            e.ToTable("user_sessions");
            e.HasKey(x => x.TokenHash);
            e.HasOne<AppUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<StudyGoal>(e =>
        {
            e.ToTable("study_goals");
            e.HasKey(x => x.UserId);
            e.HasOne<AppUser>().WithOne().HasForeignKey<StudyGoal>(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<AnswerAttempt>(e =>
        {
            e.ToTable("answer_attempts");
            // The user is part of the key: one user's answer id can never collide with another's.
            e.HasKey(x => new { x.UserId, x.Id });
            e.HasIndex(x => new { x.UserId, x.WordKey, x.AnsweredAt });
            e.HasOne<AppUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<Question>().WithMany().HasForeignKey(x => x.QuestionKey).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Word>().WithMany().HasForeignKey(x => x.WordKey).OnDelete(DeleteBehavior.Restrict);
        });

        model.Entity<WordProgress>(e =>
        {
            e.ToTable("word_progress");
            e.HasKey(x => new { x.UserId, x.WordKey });
            e.HasIndex(x => new { x.UserId, x.DueAt });
            e.HasOne<AppUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<Word>().WithMany().HasForeignKey(x => x.WordKey).OnDelete(DeleteBehavior.Restrict);
        });

        model.Entity<GrammarTopicMark>(e =>
        {
            e.ToTable("grammar_topic_marks");
            e.HasKey(x => new { x.UserId, x.TopicKey });
            e.Property(x => x.TopicKey).HasMaxLength(80);
            e.HasOne<AppUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<GrammarNote>(e =>
        {
            e.ToTable("grammar_notes");
            e.HasKey(x => new { x.UserId, x.CardKey });
            e.Property(x => x.CardKey).HasMaxLength(80);
            e.Property(x => x.Text).HasMaxLength(GrammarNote.MaxLength);
            e.HasOne<AppUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<GrammarAttempt>(e =>
        {
            e.ToTable("grammar_attempts");
            e.HasKey(x => new { x.UserId, x.Id });
            e.Property(x => x.QuestionKey).HasMaxLength(80);
            e.HasOne<AppUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });
    }
}
