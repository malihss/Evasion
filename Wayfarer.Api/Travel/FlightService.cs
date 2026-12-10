using System.Globalization;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Wayfarer.Application.Exceptions;
using Wayfarer.Domain.Entities;
using Wayfarer.Infrastructure.Persistence;

namespace Wayfarer.Api.Travel;

public record AirportSuggestion(string Code, string Name, string City, string CountryCode, string Kind, double? Lat, double? Lon);
public record FlightSearchInput(string Origin, string Destination, DateOnly DepartDate, DateOnly? ReturnDate, int Adults = 1, string Cabin = "economy", bool DirectOnly = false);
public record FlightSegment(string From, string To, string DepartingAt, string ArrivingAt, string Carrier, string FlightNumber, string Duration);
public record FlightSlice(string From, string FromName, string To, string ToName, string DepartingAt, string ArrivingAt, string Duration, int Stops, List<FlightSegment> Segments);
public record FlightOffer(string Id, decimal Total, string Currency, string Airline, string AirlineCode, string? Logo, string ExpiresAt, List<FlightSlice> Slices, int Passengers, string Cabin);
public record PassengerInput(string Title, string GivenName, string FamilyName, DateOnly BornOn, string Gender, string Email, string Phone);
public record FlightBookingInput(string OfferId, decimal ExpectedTotal, List<PassengerInput> Passengers);

/// <summary>
/// Flight search and ticketing through the Duffel API (https://duffel.com/docs). The access token is read from
/// Duffel:AccessToken. With a live token and Duffel:AllowLive=false (default), fares are real but bookings are simulated, because a live order spends real money.
/// </summary>
public class FlightService(IHttpClientFactory http, IConfiguration config, MarketDb db, ILogger<FlightService> log)
{
    private string Token => config["Duffel:AccessToken"]?.Trim() ?? "";
    public bool IsTest => Token.StartsWith("duffel_test_", StringComparison.Ordinal);
    public bool Enabled => Token.Length > 0;
    /// <summary>Live token without Duffel:AllowLive: real airlines and real fares, but the booking is simulated (no ticket, no payment).</summary>
    public bool Simulated => !IsTest && !config.GetValue<bool>("Duffel:AllowLive");
    public object Status() => new { enabled = Enabled, mode = !Enabled ? "off" : IsTest ? "test" : Simulated ? "real-fares" : "live", provider = "Duffel",
        reason = Token.Length == 0 ? "No Duffel access token is configured." : null };

    public async Task<List<AirportSuggestion>> Airports(string query, CancellationToken ct)
    {
        Require();
        query = query.Trim();
        if (query.Length < 2) return [];
        using var doc = await Send(HttpMethod.Get, "places/suggestions?query=" + Uri.EscapeDataString(query), null, ct);
        var list = new List<AirportSuggestion>();
        foreach (var p in doc.RootElement.GetProperty("data").EnumerateArray())
        {
            var code = S(p, "iata_code");
            if (string.IsNullOrEmpty(code)) continue;
            list.Add(new AirportSuggestion(code, S(p, "name") ?? code, S(p, "city_name") ?? S(p, "name") ?? "", S(p, "iata_country_code") ?? "",
                S(p, "type") ?? "airport", D(p, "latitude"), D(p, "longitude")));
        }
        return list.Take(10).ToList();
    }

    public async Task<List<FlightOffer>> Search(FlightSearchInput input, CancellationToken ct)
    {
        Require();
        var origin = Code(input.Origin, "departure");
        var destination = Code(input.Destination, "arrival");
        if (origin == destination) throw new BadRequestException("Choose two different airports.");
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        if (input.DepartDate < today) throw new BadRequestException("Choose a departure date in the future.");
        if (input.DepartDate > today.AddDays(330)) throw new BadRequestException("Airlines only sell flights up to about 11 months ahead.");
        if (input.ReturnDate is { } r && r < input.DepartDate) throw new BadRequestException("The return date must be after the departure date.");
        if (input.Adults is < 1 or > 9) throw new BadRequestException("Book between 1 and 9 travelers.");
        var cabin = input.Cabin is "economy" or "premium_economy" or "business" or "first" ? input.Cabin : "economy";

        var slices = new JsonArray { Slice(origin, destination, input.DepartDate) };
        if (input.ReturnDate is { } back) slices.Add(Slice(destination, origin, back));
        var passengers = new JsonArray();
        for (var i = 0; i < input.Adults; i++) passengers.Add(new JsonObject { ["type"] = "adult" });
        var body = new JsonObject { ["data"] = new JsonObject { ["slices"] = slices, ["passengers"] = passengers, ["cabin_class"] = cabin } };
        if (input.DirectOnly) body["data"]!["max_connections"] = 0;

        using var doc = await Send(HttpMethod.Post, "air/offer_requests?return_offers=true&supplier_timeout=20000", body, ct);
        var data = doc.RootElement.GetProperty("data");
        return data.GetProperty("offers").EnumerateArray()
            .Select(o => MapOffer(o, input.Adults, cabin))
            // Same airline and same flight times = the same trip sold with different fare options: keep the cheapest.
            .GroupBy(o => o.AirlineCode + "|" + string.Join("|", o.Slices.Select(x => x.DepartingAt + x.ArrivingAt + x.Stops)))
            .Select(g => g.MinBy(o => o.Total)!)
            .OrderBy(o => o.Total).Take(300).ToList();
    }

    public async Task<FlightOffer> Offer(string id, CancellationToken ct)
    {
        Require();
        using var doc = await Send(HttpMethod.Get, "air/offers/" + OfferId(id), null, ct);
        var o = doc.RootElement.GetProperty("data");
        return MapOffer(o, o.GetProperty("passengers").GetArrayLength(), "economy");
    }

    public async Task<FlightOrder> Book(Guid buyer, FlightBookingInput input, CancellationToken ct)
    {
        Require();
        if (input.Passengers is not { Count: >= 1 and <= 9 }) throw new BadRequestException("Add the details of every traveler.");
        foreach (var p in input.Passengers)
        {
            if (p.Title is not ("mr" or "ms" or "mrs" or "miss" or "dr")) throw new BadRequestException("Choose a title for every traveler.");
            if (p.Gender is not ("m" or "f")) throw new BadRequestException("Choose the gender shown on each passport.");
            if (!Regex.IsMatch(p.GivenName ?? "", @"^[\p{L}][\p{L} '\-]{0,49}$") || !Regex.IsMatch(p.FamilyName ?? "", @"^[\p{L}][\p{L} '\-]{0,49}$"))
                throw new BadRequestException("Enter first and last names exactly as on the passport (letters only).");
            if (p.BornOn >= DateOnly.FromDateTime(DateTime.UtcNow).AddYears(-18)) throw new BadRequestException("Every traveler booked here must be an adult (18+).");
            if (!Regex.IsMatch(p.Email ?? "", @"^[^@\s]+@[^@\s]+\.[^@\s]+$")) throw new BadRequestException("Enter a valid email for every traveler.");
            if (!Regex.IsMatch(p.Phone ?? "", @"^\+[1-9]\d{6,14}$")) throw new BadRequestException("Enter phone numbers in international format, e.g. +212600000000.");
        }

        using var offerDoc = await Send(HttpMethod.Get, "air/offers/" + OfferId(input.OfferId), null, ct);
        var offer = offerDoc.RootElement.GetProperty("data");
        var ids = offer.GetProperty("passengers").EnumerateArray().Select(p => p.GetProperty("id").GetString()!).ToList();
        if (ids.Count != input.Passengers.Count) throw new BadRequestException($"This fare is for {ids.Count} traveler(s).");
        var mapped = MapOffer(offer, ids.Count, "economy");
        if (mapped.Total != input.ExpectedTotal)
            throw new ConflictException($"The airline changed the price to {mapped.Total.ToString("0.00", CultureInfo.InvariantCulture)} {mapped.Currency}. Please review and confirm again.");

        var passengers = new JsonArray();
        for (var i = 0; i < ids.Count; i++)
        {
            var p = input.Passengers[i];
            passengers.Add(new JsonObject
            {
                ["id"] = ids[i], ["title"] = p.Title, ["gender"] = p.Gender, ["given_name"] = p.GivenName.Trim(), ["family_name"] = p.FamilyName.Trim(),
                ["born_on"] = p.BornOn.ToString("yyyy-MM-dd"), ["email"] = p.Email.Trim(), ["phone_number"] = p.Phone.Trim()
            });
        }
        var body = new JsonObject { ["data"] = new JsonObject {
            ["type"] = "instant", ["selected_offers"] = new JsonArray { mapped.Id }, ["passengers"] = passengers,
            ["payments"] = new JsonArray { new JsonObject { ["type"] = "balance", ["currency"] = mapped.Currency, ["amount"] = S(offer, "total_amount") } } } };
        if (Simulated)
        {
            // Real fare checked with the airline a moment ago, but no order is created: nothing is ticketed or paid.
            var demo = new FlightOrder
            {
                BuyerId = buyer, ProviderOrderId = "demo-" + Guid.NewGuid().ToString("N"), BookingReference = DemoReference(),
                Airline = mapped.Airline, Route = string.Join(" · ", mapped.Slices.Select(s => s.From + " → " + s.To)),
                DepartureAt = mapped.Slices[0].DepartingAt, ReturnAt = mapped.Slices.Count > 1 ? mapped.Slices[^1].DepartingAt : "",
                Passengers = ids.Count, Total = mapped.Total, Currency = mapped.Currency, LiveMode = false
            };
            db.FlightOrders.Add(demo);
            await db.SaveChangesAsync(ct);
            return demo;
        }
        using var orderDoc = await Send(HttpMethod.Post, "air/orders", body, ct);
        var order = orderDoc.RootElement.GetProperty("data");

        var entity = new FlightOrder
        {
            BuyerId = buyer, ProviderOrderId = S(order, "id")!, BookingReference = S(order, "booking_reference") ?? "",
            Airline = mapped.Airline, Route = string.Join(" · ", mapped.Slices.Select(s => s.From + " → " + s.To)),
            DepartureAt = mapped.Slices[0].DepartingAt, ReturnAt = mapped.Slices.Count > 1 ? mapped.Slices[^1].DepartingAt : "",
            Passengers = ids.Count, Total = decimal.Parse(S(order, "total_amount") ?? S(offer, "total_amount")!, CultureInfo.InvariantCulture),
            Currency = S(order, "total_currency") ?? mapped.Currency, LiveMode = order.TryGetProperty("live_mode", out var lm) && lm.GetBoolean()
        };
        db.FlightOrders.Add(entity);
        await db.SaveChangesAsync(ct);
        return entity;
    }

    public async Task<FlightOrder> Cancel(Guid buyer, Guid id, CancellationToken ct)
    {
        Require();
        var order = await db.FlightOrders.FirstOrDefaultAsync(x => x.Id == id && x.BuyerId == buyer, ct) ?? throw new NotFoundException("Ticket not found.");
        if (order.Status != "Confirmed") throw new ConflictException("This ticket is already cancelled.");
        if (order.ProviderOrderId.StartsWith("demo-", StringComparison.Ordinal))
        {
            order.Status = "Cancelled"; order.RefundAmount = order.Total;
            await db.SaveChangesAsync(ct);
            return order;
        }
        using var pending = await Send(HttpMethod.Post, "air/order_cancellations",
            new JsonObject { ["data"] = new JsonObject { ["order_id"] = order.ProviderOrderId } }, ct);
        var cancellationId = S(pending.RootElement.GetProperty("data"), "id")!;
        using var confirmed = await Send(HttpMethod.Post, $"air/order_cancellations/{cancellationId}/actions/confirm", null, ct);
        var c = confirmed.RootElement.GetProperty("data");
        order.Status = "Cancelled";
        order.RefundAmount = decimal.TryParse(S(c, "refund_amount"), NumberStyles.Number, CultureInfo.InvariantCulture, out var refund) ? refund : null;
        await db.SaveChangesAsync(ct);
        return order;
    }

    private static string DemoReference() =>
        new(Enumerable.Range(0, 6).Select(_ => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[System.Security.Cryptography.RandomNumberGenerator.GetInt32(32)]).ToArray());

    private FlightOffer MapOffer(JsonElement o, int passengers, string cabin)
    {
        var owner = o.GetProperty("owner");
        var slices = o.GetProperty("slices").EnumerateArray().Select(s =>
        {
            var segs = s.GetProperty("segments").EnumerateArray().Select(g => new FlightSegment(
                S(g.GetProperty("origin"), "iata_code") ?? "", S(g.GetProperty("destination"), "iata_code") ?? "",
                S(g, "departing_at") ?? "", S(g, "arriving_at") ?? "",
                S(g.GetProperty("operating_carrier"), "name") ?? S(g.GetProperty("marketing_carrier"), "name") ?? "",
                (S(g.GetProperty("marketing_carrier"), "iata_code") ?? "") + (S(g, "marketing_carrier_flight_number") ?? ""),
                S(g, "duration") ?? "")).ToList();
            var origin = s.GetProperty("origin"); var dest = s.GetProperty("destination");
            return new FlightSlice(S(origin, "iata_code") ?? "", S(origin, "city_name") ?? S(origin, "name") ?? "",
                S(dest, "iata_code") ?? "", S(dest, "city_name") ?? S(dest, "name") ?? "",
                segs.FirstOrDefault()?.DepartingAt ?? "", segs.LastOrDefault()?.ArrivingAt ?? "", S(s, "duration") ?? "", Math.Max(0, segs.Count - 1), segs);
        }).ToList();
        return new FlightOffer(S(o, "id")!, decimal.Parse(S(o, "total_amount")!, CultureInfo.InvariantCulture), S(o, "total_currency") ?? "EUR",
            S(owner, "name") ?? "", S(owner, "iata_code") ?? "", S(owner, "logo_symbol_url"), S(o, "expires_at") ?? "", slices, passengers, cabin);
    }

    private async Task<JsonDocument> Send(HttpMethod method, string path, JsonObject? body, CancellationToken ct)
    {
        var client = http.CreateClient("duffel");
        using var req = new HttpRequestMessage(method, path);
        req.Headers.Authorization = new("Bearer", Token);
        if (body != null) req.Content = JsonContent.Create(body);
        HttpResponseMessage res;
        try { res = await client.SendAsync(req, ct); }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException && !ct.IsCancellationRequested)
        {
            log.LogWarning(e, "Duffel request failed: {Path}", path);
            throw new ServiceUnavailableException("The flight provider did not answer. Please try again in a moment.");
        }
        using (res)
        {
            var doc = await JsonDocument.ParseAsync(await res.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
            if (res.IsSuccessStatusCode) return doc;
            var message = doc.RootElement.TryGetProperty("errors", out var errs) && errs.GetArrayLength() > 0
                ? S(errs[0], "message") ?? S(errs[0], "title") : null;
            log.LogWarning("Duffel {Status} on {Path}: {Message}", (int)res.StatusCode, path, message);
            doc.Dispose();
            if ((int)res.StatusCode == 401) throw new ServiceUnavailableException("The flight provider rejected the access token. Check the Duffel key.");
            if ((int)res.StatusCode is 404 or 410) throw new ConflictException("This fare has expired. Please search again.");
            if ((int)res.StatusCode >= 500 || (int)res.StatusCode == 429) throw new ServiceUnavailableException("The flight provider is busy. Please try again in a moment.");
            throw new BadRequestException(message ?? "The flight provider could not process this request.");
        }
    }

    private void Require()
    {
        if (!Enabled) throw new ServiceUnavailableException("Flight booking is not connected yet. Add a Duffel test access token to enable it.");
    }
    private static JsonObject Slice(string o, string d, DateOnly date) => new() { ["origin"] = o, ["destination"] = d, ["departure_date"] = date.ToString("yyyy-MM-dd") };
    private static string Code(string value, string what)
    {
        var v = (value ?? "").Trim().ToUpperInvariant();
        if (!Regex.IsMatch(v, "^[A-Z]{3}$")) throw new BadRequestException($"Choose a {what} airport or city from the list.");
        return v;
    }
    private static string OfferId(string id) => Regex.IsMatch(id ?? "", "^off_[A-Za-z0-9]+$") ? id : throw new BadRequestException("Choose a valid fare.");
    private static string? S(JsonElement e, string n) => e.ValueKind == JsonValueKind.Object && e.TryGetProperty(n, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
    private static double? D(JsonElement e, string n) => e.ValueKind == JsonValueKind.Object && e.TryGetProperty(n, out var v) && v.ValueKind == JsonValueKind.Number ? v.GetDouble() : null;
}
