namespace Wayfarer.Domain.Entities;

public class User
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Email { get; set; } = default!;
    public string DisplayName { get; set; } = default!;
    public string PasswordHash { get; set; } = default!;
    public string? PhotoUrl { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public TravelPreference? Preference { get; set; }
    public ICollection<Trip> OwnedTrips { get; set; } = new List<Trip>();
    public ICollection<TripMember> Memberships { get; set; } = new List<TripMember>();
    public ICollection<SavedDestination> SavedDestinations { get; set; } = new List<SavedDestination>();
}
