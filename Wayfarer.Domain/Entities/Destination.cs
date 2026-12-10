namespace Wayfarer.Domain.Entities;

public class Destination
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Slug { get; set; } = default!;
    public string Name { get; set; } = default!;
    public string Country { get; set; } = default!;
    public string Region { get; set; } = default!;
    public string Summary { get; set; } = default!;
    public string Description { get; set; } = default!;
    public string HeroImageUrl { get; set; } = default!;
    public double Latitude { get; set; }
    public double Longitude { get; set; }
    public decimal DailyCostEstimate { get; set; }
    public string Currency { get; set; } = "EUR";
    public TravelStyle Style { get; set; }
    public DestinationCollection Collection { get; set; }
    public List<string> BestSeasons { get; set; } = new();
    public List<string> Highlights { get; set; } = new();
    public List<string> Tips { get; set; } = new();
    public List<string> Gallery { get; set; } = new();

    public ICollection<DestinationPlace> Places { get; set; } = new List<DestinationPlace>();
}

/// <summary>Catalogue entry (attraction, restaurant, hotel...) that can be added to an itinerary from the map.</summary>
public class DestinationPlace
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid DestinationId { get; set; }
    public Destination Destination { get; set; } = default!;
    public string Name { get; set; } = default!;
    public PlaceType Type { get; set; }
    public string Description { get; set; } = default!;
    public double Latitude { get; set; }
    public double Longitude { get; set; }
    public decimal EstimatedCost { get; set; }
}
