namespace Wayfarer.Domain.Entities;

public class Trip
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid OwnerId { get; set; }
    public User Owner { get; set; } = default!;
    public Guid DestinationId { get; set; }
    public Destination Destination { get; set; } = default!;
    public string Name { get; set; } = default!;
    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }
    public int Travelers { get; set; } = 1;
    public TravelStyle Style { get; set; }
    public decimal BudgetMin { get; set; }
    public decimal BudgetMax { get; set; }
    public string Currency { get; set; } = "EUR";
    public List<string> Interests { get; set; } = new();
    public string? ShareToken { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public ICollection<TripMember> Members { get; set; } = new List<TripMember>();
    public ICollection<ItineraryDay> Days { get; set; } = new List<ItineraryDay>();
    public ICollection<BudgetItem> BudgetItems { get; set; } = new List<BudgetItem>();
    public ICollection<Comment> Comments { get; set; } = new List<Comment>();
    public ICollection<Invitation> Invitations { get; set; } = new List<Invitation>();
}

public class TripMember
{
    public Guid TripId { get; set; }
    public Trip Trip { get; set; } = default!;
    public Guid UserId { get; set; }
    public User User { get; set; } = default!;
    public TripMemberRole Role { get; set; }
    public DateTime JoinedAt { get; set; } = DateTime.UtcNow;
}

public class ItineraryDay
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TripId { get; set; }
    public Trip Trip { get; set; } = default!;
    public int DayNumber { get; set; }
    public DateOnly Date { get; set; }
    public string? Title { get; set; }
    public ICollection<Activity> Activities { get; set; } = new List<Activity>();
}

public class Activity
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ItineraryDayId { get; set; }
    public ItineraryDay ItineraryDay { get; set; } = default!;
    public Guid? PlaceId { get; set; }
    public DestinationPlace? Place { get; set; }
    public Guid? AssignedToUserId { get; set; }
    public User? AssignedTo { get; set; }
    public string Title { get; set; } = default!;
    public ActivityType Type { get; set; }
    public TimeOnly? StartTime { get; set; }
    public TimeOnly? EndTime { get; set; }
    public decimal EstimatedCost { get; set; }
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public string? Notes { get; set; }
    public string? BookingUrl { get; set; }
    public int SortOrder { get; set; }
    public ICollection<ActivityVote> Votes { get; set; } = new List<ActivityVote>();
}

public class ActivityVote
{
    public Guid ActivityId { get; set; }
    public Activity Activity { get; set; } = default!;
    public Guid UserId { get; set; }
    public User User { get; set; } = default!;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class BudgetItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TripId { get; set; }
    public Trip Trip { get; set; } = default!;
    public BudgetCategory Category { get; set; }
    public string Description { get; set; } = default!;
    public decimal PlannedAmount { get; set; }
    public decimal? ActualAmount { get; set; }
    public string Currency { get; set; } = "EUR";
}

public class Comment
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TripId { get; set; }
    public Trip Trip { get; set; } = default!;
    public Guid? ActivityId { get; set; }
    public Activity? Activity { get; set; }
    public Guid UserId { get; set; }
    public User User { get; set; } = default!;
    public string Body { get; set; } = default!;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class Invitation
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TripId { get; set; }
    public Trip Trip { get; set; } = default!;
    public Guid InvitedByUserId { get; set; }
    public User InvitedBy { get; set; } = default!;
    public string Email { get; set; } = default!;
    public string Token { get; set; } = default!;
    public TripMemberRole Role { get; set; } = TripMemberRole.Editor;
    public InvitationStatus Status { get; set; } = InvitationStatus.Pending;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime ExpiresAt { get; set; } = DateTime.UtcNow.AddDays(14);
}

public class SavedDestination
{
    public Guid UserId { get; set; }
    public User User { get; set; } = default!;
    public Guid DestinationId { get; set; }
    public Destination Destination { get; set; } = default!;
    public DateTime SavedAt { get; set; } = DateTime.UtcNow;
}
