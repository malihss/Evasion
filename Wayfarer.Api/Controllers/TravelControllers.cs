using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Wayfarer.Api.Travel;
using Wayfarer.Infrastructure.Persistence;

namespace Wayfarer.Api.Controllers;

/// <summary>Any city, region, island or country in the world (OpenStreetMap + Wikipedia).</summary>
[ApiController, Route("api/world")]
public class WorldController(WorldService world, AtlasService atlas, MarketDb db) : ControllerBase
{
    public record SavedPlaceInput(string Name, string Country, string Kind, double Lat, double Lon, string? Image);
    public record SavedPlace(string Name, string Country, string Kind, double Lat, double Lon, string? Image, DateTime Created);

    /// <summary>Places anywhere in the world that the traveler saved to the wishlist.</summary>
    [Authorize, HttpGet("saved")]
    public Task<List<SavedPlace>> Saved(CancellationToken ct) =>
        db.Database.SqlQuery<SavedPlace>($"SELECT \"Name\",\"Country\",\"Kind\",\"Lat\",\"Lon\",\"Image\",\"Created\" FROM evasion.\"SavedPlaces\" WHERE \"UserId\"={User.GetUserId()} ORDER BY \"Created\" DESC").ToListAsync(ct);

    [Authorize, HttpPut("saved")]
    public async Task<IActionResult> Save(SavedPlaceInput p, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(p.Name) || p.Name.Length > 120 || (p.Country ?? "").Length > 120 || p.Lat is < -90 or > 90 || p.Lon is < -180 or > 180) return BadRequest();
        var image = p.Image is { } i && i.Length < 800 && Uri.TryCreate(i, UriKind.Absolute, out var u) && u.Scheme == "https" && (u.Host == "wikimedia.org" || u.Host.EndsWith(".wikimedia.org")) ? i : null;
        var kind = p.Kind is "Country" or "Region" or "Island" ? p.Kind : "City";
        await db.Database.ExecuteSqlInterpolatedAsync($"INSERT INTO evasion.\"SavedPlaces\" (\"UserId\",\"Name\",\"Country\",\"Kind\",\"Lat\",\"Lon\",\"Image\") VALUES ({User.GetUserId()},{p.Name.Trim()},{(p.Country ?? "").Trim()},{kind},{p.Lat},{p.Lon},{image}) ON CONFLICT (\"UserId\",\"Name\",\"Country\") DO UPDATE SET \"Image\"=COALESCE(EXCLUDED.\"Image\",evasion.\"SavedPlaces\".\"Image\")", ct);
        return NoContent();
    }

    [Authorize, HttpDelete("saved")]
    public async Task<IActionResult> Unsave(string name, string? country, CancellationToken ct)
    {
        await db.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM evasion.\"SavedPlaces\" WHERE \"UserId\"={User.GetUserId()} AND \"Name\"={name} AND \"Country\"={country ?? ""}", ct);
        return NoContent();
    }

    /// <summary>Hundreds of popular destinations worldwide, with a Wikipedia photo and short description.</summary>
    [HttpGet("atlas")]
    public Task<List<AtlasPlace>> Atlas(CancellationToken ct) => atlas.All(ct);

    [HttpGet("search")]
    public Task<List<WorldPlace>> Search(string q, CancellationToken ct) => world.Search(q ?? "", ct);

    /// <summary>Real hotels, restaurants, cafés, sights or nature spots around a point (OpenStreetMap).</summary>
    [HttpGet("pois")]
    public Task<List<Poi>> Pois(double lat, double lon, string category, [FromServices] PoiService pois, CancellationToken ct) =>
        pois.Around(lat, lon, (category ?? "").ToLowerInvariant(), ct);

    [HttpGet("locate")]
    public async Task<ActionResult<WorldPoint>> Locate(string q, double lat, double lon, CancellationToken ct) =>
        await world.Locate(q ?? "", lat, lon, ct) is { } p ? p : NotFound();

    [HttpGet("place")]
    public Task<WorldPlaceDetail> Place(string name, double lat, double lon, string? country, string? kind, string? lang, CancellationToken ct) =>
        world.Place(name, country ?? "", kind ?? "City", lat, lon, ct, lang ?? "en");
}

/// <summary>Real flight offers and tickets through Duffel (test mode by default).</summary>
[ApiController, Route("api/flights")]
public class FlightsController(FlightService flights, MarketDb db) : ControllerBase
{
    [HttpGet("status")] public object Status() => flights.Status();
    [HttpGet("airports")] public Task<List<AirportSuggestion>> Airports(string q, CancellationToken ct) => flights.Airports(q ?? "", ct);
    [HttpPost("search")] public Task<List<FlightOffer>> Search(FlightSearchInput input, CancellationToken ct) => flights.Search(input, ct);
    [HttpGet("offers/{id}")] public Task<FlightOffer> Offer(string id, CancellationToken ct) => flights.Offer(id, ct);
    [Authorize, HttpPost("orders")] public async Task<object> Book(FlightBookingInput input, [FromServices] Wayfarer.Api.Mail.EmailService mail, [FromServices] Wayfarer.Application.Abstractions.IUserRepository users, CancellationToken ct)
    {
        var result = await flights.Book(User.GetUserId(), input, ct);
        var o = await db.FlightOrders.Where(x => x.BuyerId == User.GetUserId()).OrderByDescending(x => x.Created).FirstOrDefaultAsync(ct);
        if (o != null && await users.GetByIdAsync(User.GetUserId(), ct) is { } u)
            await mail.Send(u.Email, $"Votre vol {o.Route} est réservé", "Votre billet est réservé",
                $"<p>Bonjour {Wayfarer.Api.Mail.EmailService.Html(u.DisplayName)},</p><p><b>{Wayfarer.Api.Mail.EmailService.Html(o.Airline)}</b> · {Wayfarer.Api.Mail.EmailService.Html(o.Route)}<br>Départ : {Wayfarer.Api.Mail.EmailService.Html(o.DepartureAt)}{(string.IsNullOrEmpty(o.ReturnAt) ? "" : "<br>Retour : " + Wayfarer.Api.Mail.EmailService.Html(o.ReturnAt))}<br>{o.Passengers} voyageur(s) · {o.Total:0.00} {o.Currency}<br>Référence : <b>{Wayfarer.Api.Mail.EmailService.Html(o.BookingReference)}</b></p><p>Réservation de démonstration : aucun billet réel n’est émis et rien n’est débité.</p>",
                "Voir mes réservations", $"{Request.Scheme}://{Request.Host}/bookings");
        return result;
    }
    [Authorize, HttpGet("orders")] public async Task<object> Orders(CancellationToken ct) =>
        await db.FlightOrders.Where(x => x.BuyerId == User.GetUserId()).OrderByDescending(x => x.Created).ToListAsync(ct);
    [Authorize, HttpPost("orders/{id:guid}/cancel")] public async Task<object> Cancel(Guid id, CancellationToken ct) => await flights.Cancel(User.GetUserId(), id, ct);
}

/// <summary>Real hotels and nightly rates (Nuitée / LiteAPI); bookings are demonstrations.</summary>
[ApiController, Route("api/hotels")]
public class HotelsController(HotelService hotels, MarketDb db) : ControllerBase
{
    [HttpGet("status")] public object Status() => hotels.Status();
    [HttpPost("search")] public Task<List<HotelResult>> Search(HotelSearchInput input, CancellationToken ct) => hotels.Search(input, ct);
    [Authorize, HttpPost("orders")] public async Task<Wayfarer.Domain.Entities.HotelOrder> Book(HotelBookingInput input, [FromServices] Wayfarer.Api.Mail.EmailService mail, [FromServices] Wayfarer.Application.Abstractions.IUserRepository users, CancellationToken ct)
    {
        var o = await hotels.Book(User.GetUserId(), input, ct);
        if (await users.GetByIdAsync(User.GetUserId(), ct) is { } u)
            await mail.Send(u.Email, $"Votre séjour à {o.HotelName} est confirmé", "Votre séjour est confirmé",
                $"<p>Bonjour {Wayfarer.Api.Mail.EmailService.Html(u.DisplayName)},</p><p><b>{Wayfarer.Api.Mail.EmailService.Html(o.HotelName)}</b><br>{Wayfarer.Api.Mail.EmailService.Html(o.Address)}<br>Du {o.CheckIn:dd/MM/yyyy} au {o.CheckOut:dd/MM/yyyy} · {Wayfarer.Api.Mail.EmailService.Html(o.Room)}<br>Référence : <b>{Wayfarer.Api.Mail.EmailService.Html(o.Reference)}</b></p><p>Réservation de démonstration : aucune chambre n’est réservée et rien n’est débité.</p>",
                "Voir mes réservations", $"{Request.Scheme}://{Request.Host}/bookings");
        return o;
    }
    [Authorize, HttpGet("orders")] public async Task<object> Orders(CancellationToken ct) =>
        await db.HotelOrders.Where(x => x.BuyerId == User.GetUserId()).OrderByDescending(x => x.Created).ToListAsync(ct);
    [Authorize, HttpPost("orders/{id:guid}/cancel")] public Task<Wayfarer.Domain.Entities.HotelOrder> Cancel(Guid id, CancellationToken ct) => hotels.Cancel(User.GetUserId(), id, ct);
}
