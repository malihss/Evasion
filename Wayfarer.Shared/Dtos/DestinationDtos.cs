namespace Wayfarer.Shared.Dtos;

public class DestinationSummaryDto
{
    public Guid Id { get; set; }
    public string Slug { get; set; } = "";
    public string Name { get; set; } = "";
    public string Country { get; set; } = "";
    public string Region { get; set; } = "";
    public string Summary { get; set; } = "";
    public string HeroImageUrl { get; set; } = "";
    public decimal DailyCostEstimate { get; set; }
    public string Currency { get; set; } = "EUR";
    public string Style { get; set; } = "";
    public string Collection { get; set; } = "";
    public List<string> BestSeasons { get; set; } = new();
    public double Latitude { get; set; }
    public double Longitude { get; set; }
    public bool IsSaved { get; set; }
}

public class PlaceDto
{
    public Guid Id { get; set; }
    public string Name { get; set; } = "";
    public string Type { get; set; } = "";
    public string Description { get; set; } = "";
    public double Latitude { get; set; }
    public double Longitude { get; set; }
    public decimal EstimatedCost { get; set; }
}

public class DestinationDetailDto : DestinationSummaryDto
{
    public string Description { get; set; } = "";
    public List<string> Highlights { get; set; } = new();
    public List<string> Tips { get; set; } = new();
    public List<string> Gallery { get; set; } = new();
    public List<PlaceDto> Places { get; set; } = new();
}

public class DestinationFilter
{
    public string? Search { get; set; }
    public string? Style { get; set; }
    public string? Season { get; set; }
    public string? Collection { get; set; }
    public decimal? MaxDailyCost { get; set; }
}
