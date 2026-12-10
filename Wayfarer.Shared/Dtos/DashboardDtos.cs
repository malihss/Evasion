using System.ComponentModel.DataAnnotations;

namespace Wayfarer.Shared.Dtos;

public class DashboardDto
{
    public List<TripSummaryDto> Upcoming { get; set; } = new();
    public List<TripSummaryDto> Past { get; set; } = new();
    public TripSummaryDto? NextTrip { get; set; }
    public int SavedCount { get; set; }
    public decimal TotalPlannedBudget { get; set; }
    public string HomeCurrency { get; set; } = "EUR";
    public int TripCount { get; set; }
    public int CountriesVisited { get; set; }
    public int DaysPlanned { get; set; }
    public int ActivitiesPlanned { get; set; }
}

public class ProfileDto
{
    public UserDto User { get; set; } = new();
    public string? PreferredStyle { get; set; }
    public decimal? DefaultDailyBudget { get; set; }
    public string HomeCurrency { get; set; } = "EUR";
    public List<string> Interests { get; set; } = new();
}

public class UpdateProfileRequest
{
    [Required(ErrorMessage = "Enter your name."), StringLength(60, MinimumLength = 2)]
    public string DisplayName { get; set; } = "";
    public string? PreferredStyle { get; set; }
    [Range(0, 1_000_000, ErrorMessage = "Enter an amount of 0 or more.")]
    public decimal? DefaultDailyBudget { get; set; }
    [Required, StringLength(3, MinimumLength = 3)]
    public string HomeCurrency { get; set; } = "EUR";
    public List<string> Interests { get; set; } = new();
}
