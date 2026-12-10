using System.ComponentModel.DataAnnotations;

namespace Wayfarer.Shared.Dtos;

public class BudgetItemRequest
{
    [Required] public string Category { get; set; } = "Food";
    [Required(ErrorMessage = "Describe the expense."), StringLength(160)] public string Description { get; set; } = "";
    [Range(0, 100_000_000, ErrorMessage = "Enter an amount of 0 or more.")] public decimal PlannedAmount { get; set; }
    [Range(0, 100_000_000, ErrorMessage = "Enter an amount of 0 or more.")] public decimal? ActualAmount { get; set; }
    [Required, StringLength(3, MinimumLength = 3)] public string Currency { get; set; } = "EUR";
}

public class BudgetItemDto
{
    public Guid Id { get; set; }
    public string Category { get; set; } = "";
    public string Description { get; set; } = "";
    public decimal PlannedAmount { get; set; }
    public decimal? ActualAmount { get; set; }
    public string Currency { get; set; } = "EUR";
    public decimal PlannedConverted { get; set; }
    public decimal? ActualConverted { get; set; }
}

public class CategoryTotalDto
{
    public string Category { get; set; } = "";
    public decimal Planned { get; set; }
    public decimal Actual { get; set; }
}

public class BudgetSummaryDto
{
    public string Currency { get; set; } = "EUR";
    public decimal BudgetMin { get; set; }
    public decimal BudgetMax { get; set; }
    public decimal PlannedTotal { get; set; }
    public decimal ActualTotal { get; set; }
    public decimal RemainingVsActual { get; set; }
    public decimal RemainingVsPlanned { get; set; }
    public decimal ItineraryEstimate { get; set; }
    public List<BudgetItemDto> Items { get; set; } = new();
    public List<CategoryTotalDto> ByCategory { get; set; } = new();
}

public class CurrencyDto
{
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public decimal PerUsd { get; set; }
}
