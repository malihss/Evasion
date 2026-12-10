namespace Wayfarer.Domain.Entities;

public class Partner {
    public Guid UserId {get;set;}
    public string Role {get;set;}="Guide";
    public string Name {get;set;}="";
    public string Biography {get;set;}="";
    public string Languages {get;set;}="";
    public string Status {get;set;}="Pending";
}
public class Listing {
    public Guid Id {get;set;}=Guid.NewGuid();
    public Guid? OwnerId {get;set;}
    public string Slug {get;set;}="";
    public string Kind {get;set;}="";
    public string Title {get;set;}="";
    public string Description {get;set;}="";
    public decimal Price {get;set;}
    public int Capacity {get;set;}
    public DateOnly From {get;set;}
    public DateOnly Until {get;set;}
}
public class Reservation {
    public Guid Id {get;set;}=Guid.NewGuid();
    public Guid BuyerId {get;set;}
    public Guid RequestKey {get;set;}
    public DateOnly Date {get;set;}
    public int Travelers {get;set;}
    public int Nights {get;set;}
    public string Status {get;set;}="Sandbox booked";
    public DateTime Created {get;set;}=DateTime.UtcNow;
    public decimal Total {get;set;}
    /// <summary>Display label of the payment, e.g. "Visa •••• 4242". Card numbers are never stored.</summary>
    public string Payment {get;set;}="";
    /// <summary>Guide of the agency team assigned to accompany this booking.</summary>
    public Guid? GuideId {get;set;}
    public List<ReservationLine> Lines {get;set;}=[];
}
public class ReservationLine {
    public Guid Id {get;set;}=Guid.NewGuid();
    public Guid ReservationId {get;set;}
    public Guid ListingId {get;set;}
    public string Title {get;set;}="";
    public decimal Subtotal {get;set;}
    public string[] Seats {get;set;}=[];
    public string[] ReturnSeats {get;set;}=[];
    public int CheckedBags {get;set;}
    public int Rooms {get;set;}
}
public class TravelPost {
    public Guid Id {get;set;}=Guid.NewGuid();
    public Guid AuthorId {get;set;}
    public string Author {get;set;}="";
    public string Kind {get;set;}="Story";
    public string Title {get;set;}="";
    public string Slug {get;set;}="";
    public string Body {get;set;}="";
    public DateOnly Date {get;set;}
    public decimal Budget {get;set;}
    public bool Hidden {get;set;}
    /// <summary>Any place in the world (when the post is not about a curated destination).</summary>
    public string Place {get;set;}="";
    public string Country {get;set;}="";
    public string? Image {get;set;}
    public double? Lat {get;set;}
    public double? Lon {get;set;}
}
public class JoinApplication {
    public Guid Id {get;set;}=Guid.NewGuid();public Guid PostId {get;set;}public Guid TravelerId {get;set;}
    public string Name {get;set;}="";public bool Accepted {get;set;}
}
public class TravelMessage {
    public Guid Id {get;set;}=Guid.NewGuid();public Guid ApplicationId {get;set;}public Guid SenderId {get;set;} public string Body {get;set;}="";
    public DateTime Created {get;set;}=DateTime.UtcNow;
}
public class BookingReview {
    public Guid Id {get;set;}=Guid.NewGuid();public Guid ReservationId {get;set;}public int Rating {get;set;}public string Text {get;set;}="";
    public bool Hidden {get;set;}
}
public class ModerationReport {
    public Guid Id {get;set;}=Guid.NewGuid();public Guid ReporterId {get;set;}public Guid PostId {get;set;}public string Reason {get;set;}="";public bool Closed {get;set;}
}
public class TravelerBlock {public Guid UserId {get;set;}public Guid BlockedId {get;set;}}
public class AdminEvent {public Guid Id {get;set;}=Guid.NewGuid();public Guid ActorId {get;set;}public string Action {get;set;}="";public DateTime At {get;set;}=DateTime.UtcNow;}

public class JourneyRequest {
    public Guid Id {get;set;}=Guid.NewGuid();
    public Guid BuyerId {get;set;}
    public Guid PartnerId {get;set;}
    public string Destination {get;set;}="";
    public DateOnly Date {get;set;}
    public int Nights {get;set;}
    public int Travelers {get;set;}
    public decimal Budget {get;set;}
    public string Preferences {get;set;}="";
    public string Response {get;set;}="";
    public Guid[] ProposalListingIds {get;set;}=[];
    public DateTime Created {get;set;}=DateTime.UtcNow;
}
