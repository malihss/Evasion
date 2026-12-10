namespace Wayfarer.Domain.Entities;

/// <summary>A flight ticket booked through the external flight provider (Duffel).</summary>
public class FlightOrder
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid BuyerId { get; set; }
    public string ProviderOrderId { get; set; } = default!;
    public string BookingReference { get; set; } = "";
    public string Airline { get; set; } = "";
    public string Route { get; set; } = "";
    public string DepartureAt { get; set; } = "";
    public string ReturnAt { get; set; } = "";
    public int Passengers { get; set; }
    public decimal Total { get; set; }
    public string Currency { get; set; } = "EUR";
    public string Status { get; set; } = "Confirmed";
    public decimal? RefundAmount { get; set; }
    public bool LiveMode { get; set; }
    public DateTimeOffset Created { get; set; } = DateTimeOffset.UtcNow;
}
