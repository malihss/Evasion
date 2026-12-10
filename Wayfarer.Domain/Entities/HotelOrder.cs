namespace Wayfarer.Domain.Entities;

/// <summary>A hotel stay booked from a real rate of the hotel provider (Nuitée / LiteAPI).</summary>
public class HotelOrder
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid BuyerId { get; set; }
    public string Reference { get; set; } = "";
    public string HotelId { get; set; } = "";
    public string HotelName { get; set; } = "";
    public string Address { get; set; } = "";
    public double Latitude { get; set; }
    public double Longitude { get; set; }
    public string Room { get; set; } = "";
    public string Board { get; set; } = "";
    public bool Refundable { get; set; }
    public DateOnly CheckIn { get; set; }
    public DateOnly CheckOut { get; set; }
    public int Adults { get; set; }
    public int Rooms { get; set; } = 1;
    public string GuestName { get; set; } = "";
    public decimal Total { get; set; }
    public string Currency { get; set; } = "EUR";
    public string Payment { get; set; } = "";
    public string Status { get; set; } = "Confirmed";
    /// <summary>True when the rate was real but no reservation was sent to the hotel.</summary>
    public bool Demo { get; set; } = true;
    public DateTimeOffset Created { get; set; } = DateTimeOffset.UtcNow;
}
