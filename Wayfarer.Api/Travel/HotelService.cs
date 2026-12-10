using System.Globalization;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Wayfarer.Application.Exceptions;
using Wayfarer.Domain.Entities;
using Wayfarer.Infrastructure.Persistence;

namespace Wayfarer.Api.Travel;

public record HotelSearchInput(double Lat, double Lon, DateOnly CheckIn, DateOnly CheckOut, int Adults = 2, int Rooms = 1, int RadiusKm = 5, string Currency = "EUR");
public record HotelRoomOffer(string OfferId, string Room, string Board, bool Refundable, string? FreeCancellationUntil, decimal Total, string Currency, decimal PerNight);
public record HotelResult(string Id, string Name, string Address, string City, double Lat, double Lon, double DistanceKm, double? Stars, double? Rating,
    int? Reviews, string? Photo, List<HotelRoomOffer> Offers);
public record HotelBookingInput(string HotelId, string OfferId, decimal ExpectedTotal, DateOnly CheckIn, DateOnly CheckOut, int Adults, int Rooms,
    string Currency, string GuestFirstName, string GuestLastName, string GuestEmail, string? Payment);

/// <summary>
/// Real hotels and real nightly rates from Nuitée Connect (LiteAPI v3), key in LiteApi:ApiKey.
/// Bookings are recorded as demonstrations (no reservation is sent to the hotel and nothing is charged)
/// unless LiteApi:AllowLive is set, which this project does not do.
/// </summary>
public class HotelService(IHttpClientFactory http, IConfiguration config, IMemoryCache cache, MarketDb db, ILogger<HotelService> log)
{
    private string Key => config["LiteApi:ApiKey"]?.Trim() ?? "";
    public bool Enabled => Key.Length > 0;
    public bool Sandbox => Key.StartsWith("sand_", StringComparison.Ordinal);
    public object Status() => new { enabled = Enabled, provider = "Nuitée (LiteAPI)", mode = !Enabled ? "off" : Sandbox ? "sandbox" : "real-rates",
        reason = Enabled ? null : "No hotel provider key is configured." };

    public async Task<List<HotelResult>> Search(HotelSearchInput r, CancellationToken ct)
    {
        Require(); Validate(r.Lat, r.Lon, r.CheckIn, r.CheckOut, r.Adults, r.Rooms);
        var radius = Math.Clamp(r.RadiusKm, 1, 30) * 1000;
        var currency = Currency(r.Currency);
        var key = $"hotels:{Math.Round(r.Lat, 3)}:{Math.Round(r.Lon, 3)}:{radius}:{r.CheckIn}:{r.CheckOut}:{r.Adults}:{r.Rooms}:{currency}";
        if (cache.TryGetValue(key, out List<HotelResult>? hit) && hit != null) return hit;

        string F(double v) => v.ToString(CultureInfo.InvariantCulture);
        // 1. Hotel content (names, photos, stars, exact position) around the point.
        using var hotelsDoc = await Send(HttpMethod.Get, $"data/hotels?latitude={F(r.Lat)}&longitude={F(r.Lon)}&radius={radius}&limit=150&timeout=8", null, ct);
        var hotels = new Dictionary<string, JsonElement>();
        foreach (var h in hotelsDoc.RootElement.GetProperty("data").EnumerateArray())
            if (S(h, "id") is { } id && !hotels.ContainsKey(id)) hotels[id] = h.Clone();
        if (hotels.Count == 0) return [];

        // 2. Live rates for those hotels and dates.
        var body = new JsonObject
        {
            ["hotelIds"] = new JsonArray(hotels.Keys.Select(k => (JsonNode)k).ToArray()),
            ["checkin"] = r.CheckIn.ToString("yyyy-MM-dd"), ["checkout"] = r.CheckOut.ToString("yyyy-MM-dd"),
            ["currency"] = currency, ["guestNationality"] = "MA",
            ["occupancies"] = Occupancies(r.Adults, r.Rooms), ["maxRatesPerHotel"] = 4, ["timeout"] = 12,
        };
        JsonDocument ratesDoc;
        try { ratesDoc = await Send(HttpMethod.Post, "hotels/rates", body, ct); }
        catch (BadRequestException) { return []; } // the provider answers 4xx when no room is available for these dates
        using var _ = ratesDoc;
        var nights = r.CheckOut.DayNumber - r.CheckIn.DayNumber;
        var results = new List<HotelResult>();
        if (ratesDoc.RootElement.TryGetProperty("data", out var data) && data.ValueKind == JsonValueKind.Array)
            foreach (var hr in data.EnumerateArray())
            {
                var id = S(hr, "hotelId");
                if (id == null || !hotels.TryGetValue(id, out var h)) continue;
                var offers = Offers(hr, nights);
                if (offers.Count == 0) continue;
                double lat = D(h, "latitude") ?? r.Lat, lon = D(h, "longitude") ?? r.Lon;
                results.Add(new HotelResult(id, S(h, "name") ?? "Hotel", S(h, "address") ?? "", S(h, "city") ?? "", lat, lon,
                    Math.Round(WorldService.Distance(r.Lat, r.Lon, lat, lon), 2), D(h, "stars"), D(h, "rating"),
                    h.TryGetProperty("reviewCount", out var rc) && rc.TryGetInt32(out var n) ? n : null,
                    S(h, "main_photo") ?? S(h, "thumbnail"), offers));
            }
        // Keep the 60 best-rated hotels with rooms, then show them cheapest first: a readable list and map.
        var sorted = results.OrderByDescending(x => (x.Rating ?? 0) * Math.Log10(10 + (x.Reviews ?? 0))).Take(60).OrderBy(x => x.Offers.Min(o => o.Total)).ToList();
        cache.Set(key, sorted, TimeSpan.FromMinutes(10));
        return sorted;
    }

    /// <summary>Re-checks the rate with the provider, then records the stay.</summary>
    public async Task<HotelOrder> Book(Guid buyer, HotelBookingInput r, CancellationToken ct)
    {
        Require(); Validate(0, 0, r.CheckIn, r.CheckOut, r.Adults, r.Rooms);
        if (!Regex.IsMatch(r.GuestFirstName ?? "", @"^[\p{L}][\p{L} '\-]{0,49}$") || !Regex.IsMatch(r.GuestLastName ?? "", @"^[\p{L}][\p{L} '\-]{0,49}$"))
            throw new BadRequestException("Enter the lead guest's first and last name (letters only).");
        if (!Regex.IsMatch(r.GuestEmail ?? "", @"^[^@\s]+@[^@\s]+\.[^@\s]+$")) throw new BadRequestException("Enter a valid email for the lead guest.");
        if (string.IsNullOrWhiteSpace(r.HotelId) || r.HotelId.Length > 40 || string.IsNullOrWhiteSpace(r.OfferId)) throw new BadRequestException("Choose a room.");

        // Prebook: the provider confirms the final price and conditions of this exact offer (no booking, no charge).
        JsonDocument pre;
        try
        {
            pre = await Send(HttpMethod.Post, "https://book.liteapi.travel/v3.0/rates/prebook?timeout=30",
                new JsonObject { ["offerId"] = r.OfferId, ["usePaymentSdk"] = false }, ct);
        }
        catch (BadRequestException) { throw new ConflictException("This room is no longer available at this price. Please search again."); }
        using var _pre = pre;
        var d = pre.RootElement.GetProperty("data");
        if (S(d, "hotelId") is { } hid && hid != r.HotelId) throw new BadRequestException("This offer belongs to another hotel.");
        var price = Dec(d, "price");
        if (price is null or <= 0) throw new ConflictException("The hotel did not confirm a price. Please search again.");
        var currency = S(d, "currency") ?? Currency(r.Currency);
        var total = Math.Round(price.Value, 2);
        if (total != r.ExpectedTotal)
            throw new ConflictException($"The hotel changed the price to {total.ToString("0.00", CultureInfo.InvariantCulture)} {currency}. Please review and confirm again.");
        var rate = d.TryGetProperty("roomTypes", out var rts) && rts.ValueKind == JsonValueKind.Array && rts.GetArrayLength() > 0
                   && rts[0].TryGetProperty("rates", out var rr) && rr.ValueKind == JsonValueKind.Array && rr.GetArrayLength() > 0 ? rr[0] : default;
        var refundable = rate.ValueKind == JsonValueKind.Object && rate.TryGetProperty("cancellationPolicies", out var cp) && S(cp, "refundableTag") == "RFN";
        var offer = new HotelRoomOffer(r.OfferId, rate.ValueKind == JsonValueKind.Object ? S(rate, "name") ?? "Room" : "Room",
            rate.ValueKind == JsonValueKind.Object ? S(rate, "boardName") ?? "Room only" : "Room only", refundable, null, total, currency, 0);

        using var hotelDoc = await Send(HttpMethod.Get, "data/hotels?hotelIds=" + Uri.EscapeDataString(r.HotelId) + "&limit=1", null, ct);
        var h = hotelDoc.RootElement.GetProperty("data").EnumerateArray().FirstOrDefault();
        var order = new HotelOrder
        {
            BuyerId = buyer, Reference = "EV-" + RandomCode(6), HotelId = r.HotelId,
            HotelName = h.ValueKind == JsonValueKind.Object ? S(h, "name") ?? "Hotel" : "Hotel", Address = h.ValueKind == JsonValueKind.Object ? S(h, "address") ?? "" : "",
            Latitude = h.ValueKind == JsonValueKind.Object ? D(h, "latitude") ?? 0 : 0, Longitude = h.ValueKind == JsonValueKind.Object ? D(h, "longitude") ?? 0 : 0,
            Room = offer.Room, Board = offer.Board, Refundable = offer.Refundable, CheckIn = r.CheckIn, CheckOut = r.CheckOut, Adults = r.Adults, Rooms = r.Rooms,
            GuestName = r.GuestFirstName.Trim() + " " + r.GuestLastName.Trim(), Total = offer.Total, Currency = offer.Currency,
            Payment = Regex.IsMatch(r.Payment ?? "", @"^[\p{L}\d •·]{0,60}$") ? (r.Payment ?? "").Trim() : "", Demo = true,
        };
        db.HotelOrders.Add(order);
        await db.SaveChangesAsync(ct);
        return order;
    }

    public async Task<HotelOrder> Cancel(Guid buyer, Guid id, CancellationToken ct)
    {
        var o = await db.HotelOrders.FirstOrDefaultAsync(x => x.Id == id && x.BuyerId == buyer, ct) ?? throw new NotFoundException("Stay not found.");
        if (o.Status != "Confirmed") throw new ConflictException("This stay is already cancelled.");
        if (o.CheckIn <= DateOnly.FromDateTime(DateTime.UtcNow)) throw new ConflictException("This stay has already started.");
        o.Status = o.Refundable ? "Cancelled · refunded" : "Cancelled · non-refundable";
        await db.SaveChangesAsync(ct);
        return o;
    }

    private static List<HotelRoomOffer> Offers(JsonElement hotelRates, int nights)
    {
        var list = new List<HotelRoomOffer>();
        if (!hotelRates.TryGetProperty("roomTypes", out var types) || types.ValueKind != JsonValueKind.Array) return list;
        foreach (var t in types.EnumerateArray())
        {
            var offerId = S(t, "offerId");
            var price = t.TryGetProperty("offerRetailRate", out var rr) ? rr : default;
            var amount = price.ValueKind == JsonValueKind.Object ? Dec(price, "amount") : null;
            if (offerId == null || amount is null or <= 0) continue;
            var rate = t.TryGetProperty("rates", out var rates) && rates.ValueKind == JsonValueKind.Array && rates.GetArrayLength() > 0 ? rates[0] : default;
            var refundable = false; string? until = null;
            if (rate.ValueKind == JsonValueKind.Object && rate.TryGetProperty("cancellationPolicies", out var cp) && cp.ValueKind == JsonValueKind.Object)
            {
                refundable = S(cp, "refundableTag") == "RFN";
                if (refundable && cp.TryGetProperty("cancelPolicyInfos", out var infos) && infos.ValueKind == JsonValueKind.Array && infos.GetArrayLength() > 0)
                    until = S(infos[0], "cancelTime");
            }
            var total = Math.Round(amount.Value, 2);
            list.Add(new HotelRoomOffer(offerId, rate.ValueKind == JsonValueKind.Object ? S(rate, "name") ?? "Room" : "Room",
                rate.ValueKind == JsonValueKind.Object ? S(rate, "boardName") ?? "Room only" : "Room only", refundable, until,
                total, S(price, "currency") ?? "EUR", Math.Round(total / Math.Max(1, nights), 2)));
        }
        return list.OrderBy(o => o.Total).ToList();
    }

    private static JsonArray Occupancies(int adults, int rooms)
    {
        var arr = new JsonArray();
        for (var i = 0; i < rooms; i++) arr.Add(new JsonObject { ["adults"] = adults / rooms + (i < adults % rooms ? 1 : 0) });
        return arr;
    }

    private static void Validate(double lat, double lon, DateOnly inDate, DateOnly outDate, int adults, int rooms)
    {
        if (lat is < -90 or > 90 || lon is < -180 or > 180) throw new BadRequestException("Choose a valid destination.");
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        if (inDate < today) throw new BadRequestException("Choose a check-in date from today.");
        if (outDate <= inDate) throw new BadRequestException("The check-out date must be after check-in.");
        if (outDate.DayNumber - inDate.DayNumber > 30) throw new BadRequestException("Stays are limited to 30 nights.");
        if (inDate > today.AddDays(360)) throw new BadRequestException("Hotels publish rates up to about one year ahead.");
        if (rooms is < 1 or > 5 || adults < rooms || adults > rooms * 4) throw new BadRequestException("Choose 1 to 4 adults per room, and up to 5 rooms.");
    }

    private static string Currency(string c) => Regex.IsMatch(c ?? "", "^[A-Z]{3}$") ? c : "EUR";
    private void Require() { if (!Enabled) throw new ServiceUnavailableException("Hotel booking is not connected yet: add the provider key."); }
    private static string RandomCode(int n) =>
        new(Enumerable.Range(0, n).Select(_ => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[System.Security.Cryptography.RandomNumberGenerator.GetInt32(32)]).ToArray());

    private async Task<JsonDocument> Send(HttpMethod method, string path, JsonObject? body, CancellationToken ct)
    {
        using var req = new HttpRequestMessage(method, path);
        req.Headers.Add("X-API-Key", Key);
        if (body != null) req.Content = JsonContent.Create(body);
        HttpResponseMessage res;
        try { res = await http.CreateClient("liteapi").SendAsync(req, ct); }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException && !ct.IsCancellationRequested)
        {
            log.LogWarning(e, "Hotel provider request failed: {Path}", path);
            throw new ServiceUnavailableException("The hotel provider did not answer. Please try again in a moment.");
        }
        using (res)
        {
            var text = await res.Content.ReadAsStringAsync(ct);
            if (res.IsSuccessStatusCode)
                try { return JsonDocument.Parse(text); } catch (JsonException) { throw new ServiceUnavailableException("The hotel provider sent an unreadable answer."); }
            log.LogWarning("Hotel provider {Status} on {Path}: {Body}", (int)res.StatusCode, path, text.Length > 300 ? text[..300] : text);
            if ((int)res.StatusCode is 401 or 403) throw new ServiceUnavailableException("The hotel provider rejected the API key.");
            if ((int)res.StatusCode >= 500 || (int)res.StatusCode == 429) throw new ServiceUnavailableException("The hotel provider is busy. Please try again in a moment.");
            // LiteAPI answers 200 with empty data when nothing is available; other 4xx are request problems.
            throw new BadRequestException("The hotel provider could not process this search.");
        }
    }

    private static string? S(JsonElement e, string n) => e.ValueKind == JsonValueKind.Object && e.TryGetProperty(n, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
    private static double? D(JsonElement e, string n) => e.ValueKind == JsonValueKind.Object && e.TryGetProperty(n, out var v) && v.ValueKind == JsonValueKind.Number ? v.GetDouble() : null;
    private static decimal? Dec(JsonElement e, string n) => e.TryGetProperty(n, out var v) && v.ValueKind == JsonValueKind.Number ? v.GetDecimal() : null;
}
