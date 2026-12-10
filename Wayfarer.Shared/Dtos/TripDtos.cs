using System.ComponentModel.DataAnnotations;

namespace Wayfarer.Shared.Dtos;

public class TripRequest : IValidatableObject
{
    [Required(ErrorMessage = "Give your trip a name."), StringLength(120, MinimumLength = 2, ErrorMessage = "Use between 2 and 120 characters.")]
    public string Name { get; set; } = "";

    [Required(ErrorMessage = "Choose a destination.")]
    public Guid? DestinationId { get; set; }

    public DateOnly StartDate { get; set; } = DateOnly.FromDateTime(DateTime.Today.AddDays(30));
    public DateOnly EndDate { get; set; } = DateOnly.FromDateTime(DateTime.Today.AddDays(37));

    [Range(1, 50, ErrorMessage = "Travelers must be between 1 and 50.")]
    public int Travelers { get; set; } = 2;

    public string Style { get; set; } = "Relaxed";

    [Range(0, 10_000_000, ErrorMessage = "Enter an amount of 0 or more.")]
    public decimal BudgetMin { get; set; }

    [Range(0, 10_000_000, ErrorMessage = "Enter an amount of 0 or more.")]
    public decimal BudgetMax { get; set; } = 2000;

    [Required, StringLength(3, MinimumLength = 3)]
    public string Currency { get; set; } = "EUR";

    public List<string> Interests { get; set; } = new();

    public IEnumerable<ValidationResult> Validate(ValidationContext ctx)
    {
        if (EndDate < StartDate)
            yield return new ValidationResult("The end date must be on or after the start date.", [nameof(EndDate)]);
        else if (EndDate.DayNumber - StartDate.DayNumber >= 60)
            yield return new ValidationResult("Trips can span up to 60 days.", [nameof(EndDate)]);
        if (BudgetMax < BudgetMin)
            yield return new ValidationResult("The maximum must be at least the minimum.", [nameof(BudgetMax)]);
    }
}

public class TripSummaryDto
{
    public Guid Id { get; set; }
    public string Name { get; set; } = "";
    public string DestinationName { get; set; } = "";
    public string Country { get; set; } = "";
    public string DestinationSlug { get; set; } = "";
    public string HeroImageUrl { get; set; } = "";
    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }
    public int Travelers { get; set; }
    public string Style { get; set; } = "";
    public string Currency { get; set; } = "EUR";
    public decimal BudgetMin { get; set; }
    public decimal BudgetMax { get; set; }
    public decimal PlannedTotal { get; set; }
    public int ActivityCount { get; set; }
    public int MemberCount { get; set; }
    public string MyRole { get; set; } = "Viewer";
    public int DaysUntilStart { get; set; }
}

public class TripDetailDto : TripSummaryDto
{
    public Guid DestinationId { get; set; }
    public double DestinationLatitude { get; set; }
    public double DestinationLongitude { get; set; }
    public List<string> Interests { get; set; } = new();
    public string? ShareToken { get; set; }
    public List<ItineraryDayDto> Days { get; set; } = new();
    public List<MemberDto> Members { get; set; } = new();
}

public class ItineraryDayDto
{
    public Guid Id { get; set; }
    public int DayNumber { get; set; }
    public DateOnly Date { get; set; }
    public string? Title { get; set; }
    public List<ActivityDto> Activities { get; set; } = new();
}

public class DayRequest
{
    [StringLength(120)] public string? Title { get; set; }
}

public class ActivityDto
{
    public Guid Id { get; set; }
    public Guid DayId { get; set; }
    public Guid? PlaceId { get; set; }
    public string Title { get; set; } = "";
    public string Type { get; set; } = "Attraction";
    public TimeOnly? StartTime { get; set; }
    public TimeOnly? EndTime { get; set; }
    public decimal EstimatedCost { get; set; }
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public string? Notes { get; set; }
    public string? BookingUrl { get; set; }
    public int SortOrder { get; set; }
    public Guid? AssignedToUserId { get; set; }
    public string? AssignedToName { get; set; }
    public int Votes { get; set; }
    public bool VotedByMe { get; set; }
}

public class ActivityRequest : IValidatableObject
{
    [Required(ErrorMessage = "Name the activity."), StringLength(160)]
    public string Title { get; set; } = "";
    public string Type { get; set; } = "Attraction";
    public TimeOnly? StartTime { get; set; }
    public TimeOnly? EndTime { get; set; }

    [Range(0, 1_000_000, ErrorMessage = "Enter a cost of 0 or more.")]
    public decimal EstimatedCost { get; set; }

    [Range(-90, 90)] public double? Latitude { get; set; }
    [Range(-180, 180)] public double? Longitude { get; set; }
    [StringLength(2000)] public string? Notes { get; set; }
    [StringLength(500)] public string? BookingUrl { get; set; }
    public Guid? PlaceId { get; set; }
    public Guid? AssignedToUserId { get; set; }

    public IEnumerable<ValidationResult> Validate(ValidationContext ctx)
    {
        if (StartTime is { } s && EndTime is { } e && e < s)
            yield return new ValidationResult("The end time must be after the start time.", [nameof(EndTime)]);
        if (!string.IsNullOrWhiteSpace(BookingUrl) &&
            !(Uri.TryCreate(BookingUrl, UriKind.Absolute, out var u) && (u.Scheme == Uri.UriSchemeHttp || u.Scheme == Uri.UriSchemeHttps)))
            yield return new ValidationResult("Enter a full link starting with https://", [nameof(BookingUrl)]);
        if ((Latitude is null) != (Longitude is null))
            yield return new ValidationResult("Provide both latitude and longitude, or neither.", [nameof(Latitude)]);
    }
}

public class ReorderRequest
{
    [Required] public List<Guid> ActivityIds { get; set; } = new();
}

public class MemberDto
{
    public Guid UserId { get; set; }
    public string DisplayName { get; set; } = "";
    public string Email { get; set; } = "";
    public string? PhotoUrl { get; set; }
    public string Role { get; set; } = "Viewer";
}

public class ShareDto { public string? Token { get; set; } }
