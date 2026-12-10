using Microsoft.EntityFrameworkCore;
using Wayfarer.Domain.Entities;

namespace Wayfarer.Infrastructure.Persistence;

public class WayfarerDbContext(DbContextOptions<WayfarerDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<TravelPreference> TravelPreferences => Set<TravelPreference>();
    public DbSet<Destination> Destinations => Set<Destination>();
    public DbSet<DestinationPlace> DestinationPlaces => Set<DestinationPlace>();
    public DbSet<SavedDestination> SavedDestinations => Set<SavedDestination>();
    public DbSet<Trip> Trips => Set<Trip>();
    public DbSet<TripMember> TripMembers => Set<TripMember>();
    public DbSet<ItineraryDay> ItineraryDays => Set<ItineraryDay>();
    public DbSet<Activity> Activities => Set<Activity>();
    public DbSet<BudgetItem> BudgetItems => Set<BudgetItem>();
    public DbSet<Comment> Comments => Set<Comment>();
    public DbSet<Invitation> Invitations => Set<Invitation>();
    public DbSet<ActivityVote> ActivityVotes => Set<ActivityVote>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<User>(e =>
        {
            e.HasIndex(x => x.Email).IsUnique();
            e.Property(x => x.Email).HasMaxLength(254).IsRequired();
            e.Property(x => x.DisplayName).HasMaxLength(60).IsRequired();
            e.HasOne(x => x.Preference).WithOne(x => x.User)
                .HasForeignKey<TravelPreference>(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<TravelPreference>(e =>
        {
            e.HasKey(x => x.UserId);
            e.Property(x => x.HomeCurrency).HasMaxLength(3);
            e.Property(x => x.DefaultDailyBudget).HasPrecision(12, 2);
            e.Property(x => x.PreferredStyle).HasConversion<string>().HasMaxLength(20);
        });

        b.Entity<Destination>(e =>
        {
            e.HasIndex(x => x.Slug).IsUnique();
            e.HasIndex(x => x.Name);
            e.HasIndex(x => x.Country);
            e.HasIndex(x => x.Collection);
            e.Property(x => x.Slug).HasMaxLength(80).IsRequired();
            e.Property(x => x.Name).HasMaxLength(100).IsRequired();
            e.Property(x => x.Country).HasMaxLength(80).IsRequired();
            e.Property(x => x.Region).HasMaxLength(80).IsRequired();
            e.Property(x => x.Currency).HasMaxLength(3);
            e.Property(x => x.DailyCostEstimate).HasPrecision(12, 2);
            e.Property(x => x.Style).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Collection).HasConversion<string>().HasMaxLength(30);
        });

        b.Entity<DestinationPlace>(e =>
        {
            e.HasIndex(x => x.DestinationId);
            e.Property(x => x.Name).HasMaxLength(120).IsRequired();
            e.Property(x => x.Type).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.EstimatedCost).HasPrecision(12, 2);
            e.HasOne(x => x.Destination).WithMany(x => x.Places)
                .HasForeignKey(x => x.DestinationId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<SavedDestination>(e =>
        {
            e.HasKey(x => new { x.UserId, x.DestinationId });
            e.HasOne(x => x.User).WithMany(x => x.SavedDestinations).HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Destination).WithMany().HasForeignKey(x => x.DestinationId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<Trip>(e =>
        {
            e.HasIndex(x => x.OwnerId);
            e.HasIndex(x => x.ShareToken).IsUnique();
            e.Property(x => x.Name).HasMaxLength(120).IsRequired();
            e.Property(x => x.Currency).HasMaxLength(3);
            e.Property(x => x.BudgetMin).HasPrecision(12, 2);
            e.Property(x => x.BudgetMax).HasPrecision(12, 2);
            e.Property(x => x.Style).HasConversion<string>().HasMaxLength(20);
            e.ToTable(t => t.HasCheckConstraint("CK_Trip_Dates", "\"EndDate\" >= \"StartDate\""));
            e.ToTable(t => t.HasCheckConstraint("CK_Trip_Travelers", "\"Travelers\" >= 1"));
            e.HasOne(x => x.Owner).WithMany(x => x.OwnedTrips).HasForeignKey(x => x.OwnerId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Destination).WithMany().HasForeignKey(x => x.DestinationId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<TripMember>(e =>
        {
            e.HasKey(x => new { x.TripId, x.UserId });
            e.HasIndex(x => x.UserId);
            e.Property(x => x.Role).HasConversion<string>().HasMaxLength(20);
            e.HasOne(x => x.Trip).WithMany(x => x.Members).HasForeignKey(x => x.TripId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.User).WithMany(x => x.Memberships).HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<ItineraryDay>(e =>
        {
            e.HasIndex(x => new { x.TripId, x.DayNumber }).IsUnique();
            e.HasOne(x => x.Trip).WithMany(x => x.Days).HasForeignKey(x => x.TripId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<Activity>(e =>
        {
            e.HasIndex(x => new { x.ItineraryDayId, x.SortOrder });
            e.Property(x => x.Title).HasMaxLength(160).IsRequired();
            e.Property(x => x.Type).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.EstimatedCost).HasPrecision(12, 2);
            e.Property(x => x.BookingUrl).HasMaxLength(500);
            e.HasOne(x => x.ItineraryDay).WithMany(x => x.Activities).HasForeignKey(x => x.ItineraryDayId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Place).WithMany().HasForeignKey(x => x.PlaceId).OnDelete(DeleteBehavior.SetNull);
            e.HasOne(x => x.AssignedTo).WithMany().HasForeignKey(x => x.AssignedToUserId).OnDelete(DeleteBehavior.SetNull);
        });

        b.Entity<ActivityVote>(e =>
        {
            e.HasKey(x => new { x.ActivityId, x.UserId });
            e.HasOne(x => x.Activity).WithMany(x => x.Votes).HasForeignKey(x => x.ActivityId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<BudgetItem>(e =>
        {
            e.HasIndex(x => x.TripId);
            e.Property(x => x.Category).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Description).HasMaxLength(160).IsRequired();
            e.Property(x => x.PlannedAmount).HasPrecision(12, 2);
            e.Property(x => x.ActualAmount).HasPrecision(12, 2);
            e.Property(x => x.Currency).HasMaxLength(3);
            e.ToTable(t => t.HasCheckConstraint("CK_Budget_Planned", "\"PlannedAmount\" >= 0"));
            e.HasOne(x => x.Trip).WithMany(x => x.BudgetItems).HasForeignKey(x => x.TripId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<Comment>(e =>
        {
            e.HasIndex(x => new { x.TripId, x.CreatedAt });
            e.Property(x => x.Body).HasMaxLength(2000).IsRequired();
            e.HasOne(x => x.Trip).WithMany(x => x.Comments).HasForeignKey(x => x.TripId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Activity).WithMany().HasForeignKey(x => x.ActivityId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<Invitation>(e =>
        {
            e.HasIndex(x => x.Token).IsUnique();
            e.HasIndex(x => new { x.TripId, x.Email });
            e.Property(x => x.Email).HasMaxLength(254).IsRequired();
            e.Property(x => x.Token).HasMaxLength(64).IsRequired();
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Role).HasConversion<string>().HasMaxLength(20);
            e.HasOne(x => x.Trip).WithMany(x => x.Invitations).HasForeignKey(x => x.TripId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.InvitedBy).WithMany().HasForeignKey(x => x.InvitedByUserId).OnDelete(DeleteBehavior.Restrict);
        });
    }
}
