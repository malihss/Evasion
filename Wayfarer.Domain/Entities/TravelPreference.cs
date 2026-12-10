namespace Wayfarer.Domain.Entities;

public class TravelPreference
{
    public Guid UserId { get; set; }
    public User User { get; set; } = default!;
    public TravelStyle? PreferredStyle { get; set; }
    public decimal? DefaultDailyBudget { get; set; }
    public string HomeCurrency { get; set; } = "EUR";
    public List<string> Interests { get; set; } = new();
}
