using System.Globalization;
using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;
using Wayfarer.Application.Exceptions;

namespace Wayfarer.Api.Travel;

/// <summary>A real place from OpenStreetMap: hotel, restaurant, sight...</summary>
public record Poi(string Id, string Name, string Category, string Type, double Lat, double Lon, double DistanceKm,
    string? Address, string? Website, string? Phone, int? Stars, string? Cuisine, string? OpeningHours, string? Wikipedia);

/// <summary>
/// Points of interest around a destination, read live from OpenStreetMap through the Overpass API.
/// Results are cached for a week per area and category, which keeps usage within the public service's fair-use policy.
/// </summary>
public class PoiService(IHttpClientFactory http, IMemoryCache cache, WorldService world, ILogger<PoiService> log)
{
    private static readonly string[] Endpoints = ["https://overpass-api.de/api/interpreter"];
    private static readonly SemaphoreSlim Gate = new(2, 2);

    /// <summary>Overpass filters and search radius (metres) for each category.</summary>
    private static readonly Dictionary<string, (string[] Filters, int Radius, int Max)> Categories = new()
    {
        ["hotels"] = (["nwr[\"tourism\"~\"^(hotel|guest_house|hostel|motel|apartment)$\"][\"name\"]"], 4000, 120),
        ["restaurants"] = (["nwr[\"amenity\"=\"restaurant\"][\"name\"]"], 1800, 120),
        ["cafes"] = (["nwr[\"amenity\"~\"^(cafe|bar|ice_cream)$\"][\"name\"]"], 1500, 100),
        ["sights"] = (["nwr[\"tourism\"~\"^(attraction|museum|viewpoint|gallery|zoo|theme_park|artwork)$\"][\"name\"]",
                       "nwr[\"historic\"~\"^(monument|castle|ruins|memorial|archaeological_site|fort|palace|church|city_gate)$\"][\"name\"]",
                       "nwr[\"amenity\"=\"place_of_worship\"][\"name\"][\"wikipedia\"]"], 6000, 120),
        ["nature"] = (["nwr[\"leisure\"~\"^(park|garden|nature_reserve)$\"][\"name\"]", "nwr[\"natural\"~\"^(beach|peak|waterfall|bay|cave_entrance)$\"][\"name\"]"], 12000, 80),
    };
    public static IEnumerable<string> CategoryNames => Categories.Keys;
    /// <summary>Fallback search terms for Nominatim when Overpass is overloaded.</summary>
    private static readonly Dictionary<string, string[]> Terms = new()
    {
        ["hotels"] = ["hotel", "guest house", "hostel"], ["restaurants"] = ["restaurant"], ["cafes"] = ["cafe", "bar"],
        ["sights"] = ["museum", "attraction", "monument", "viewpoint"], ["nature"] = ["park", "beach", "garden"],
    };

    public async Task<List<Poi>> Around(double lat, double lon, string category, CancellationToken ct)
    {
        if (lat is < -90 or > 90 || lon is < -180 or > 180) throw new BadRequestException("Choose a valid location.");
        if (!Categories.TryGetValue(category, out var spec)) throw new BadRequestException("Unknown category.");
        // Round to ~1 km so that nearby requests share the cache.
        double rl = Math.Round(lat, 2), rn = Math.Round(lon, 2);
        var key = $"poi:{category}:{rl}:{rn}";
        if (cache.TryGetValue(key, out List<Poi>? hit) && hit is not null) return hit;

        string F(double v) => v.ToString(CultureInfo.InvariantCulture);
        var around = $"(around:{spec.Radius},{F(lat)},{F(lon)})";
        var query = $"[out:json][timeout:10];({string.Concat(spec.Filters.Select(f => f + around + ";"))});out center tags {spec.Max * 3};";

        using var doc = await Fetch(query, ct);
        if (doc is null)
        {
            var fallback = await FromNominatim(lat, lon, category, spec.Radius, spec.Max, ct);
            cache.Set(key, fallback, TimeSpan.FromDays(fallback.Count > 0 ? 2 : 0.01));
            return fallback;
        }
        var list = new List<Poi>();
        foreach (var e in doc.RootElement.GetProperty("elements").EnumerateArray())
        {
            if (!e.TryGetProperty("tags", out var t)) continue;
            double? plat = e.TryGetProperty("lat", out var a) ? a.GetDouble() : e.TryGetProperty("center", out var c) ? c.GetProperty("lat").GetDouble() : null;
            double? plon = e.TryGetProperty("lon", out var b) ? b.GetDouble() : e.TryGetProperty("center", out var c2) ? c2.GetProperty("lon").GetDouble() : null;
            var name = Tag(t, "name:en") ?? Tag(t, "name");
            if (plat is null || plon is null || string.IsNullOrWhiteSpace(name)) continue;
            var type = Tag(t, "tourism") ?? Tag(t, "historic") ?? Tag(t, "amenity") ?? Tag(t, "leisure") ?? Tag(t, "natural") ?? category;
            var street = Tag(t, "addr:street");
            var address = street is null ? null : string.Join(" ", new[] { Tag(t, "addr:housenumber"), street }.Where(x => x != null)) +
                          (Tag(t, "addr:city") is { } city ? ", " + city : "");
            int? stars = int.TryParse((Tag(t, "stars") ?? "").Split(' ', 'S')[0], out var s) && s is > 0 and <= 7 ? s : null;
            var website = Tag(t, "website") ?? Tag(t, "contact:website") ?? Tag(t, "url");
            if (website != null && !website.StartsWith("http", StringComparison.OrdinalIgnoreCase)) website = "https://" + website;
            if (website != null && !Uri.TryCreate(website, UriKind.Absolute, out _)) website = null;
            list.Add(new Poi($"{e.GetProperty("type").GetString()}/{e.GetProperty("id").GetInt64()}", name.Trim(), category, Pretty(type),
                plat.Value, plon.Value, Math.Round(WorldService.Distance(lat, lon, plat.Value, plon.Value), 2),
                address, website, Tag(t, "phone") ?? Tag(t, "contact:phone"), stars,
                Tag(t, "cuisine")?.Replace(';', ',').Replace('_', ' '), Tag(t, "opening_hours"), Tag(t, "wikipedia")));
        }
        // Prefer well-documented places (website, wikipedia, stars), then the closest.
        var result = list.GroupBy(p => p.Name.ToLowerInvariant()).Select(g => g.OrderBy(p => p.DistanceKm).First())
            .OrderByDescending(p => (p.Wikipedia != null ? 2 : 0) + (p.Website != null ? 1 : 0) + (p.Stars != null ? 1 : 0))
            .ThenBy(p => p.DistanceKm).Take(spec.Max).OrderBy(p => p.DistanceKm).ToList();
        cache.Set(key, result, TimeSpan.FromDays(7));
        return result;
    }

    private async Task<List<Poi>> FromNominatim(double lat, double lon, string category, int radius, int max, CancellationToken ct)
    {
        string F(double v) => v.ToString(CultureInfo.InvariantCulture);
        double dLat = radius / 111_000.0, dLon = radius / (111_000.0 * Math.Max(0.2, Math.Cos(lat * Math.PI / 180)));
        var list = new List<Poi>();
        foreach (var term in Terms[category])
        {
            var url = "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=40&bounded=1&extratags=1&addressdetails=1&accept-language=en" +
                      $"&viewbox={F(lon - dLon)},{F(lat + dLat)},{F(lon + dLon)},{F(lat - dLat)}&q=" + Uri.EscapeDataString(term);
            JsonDocument doc;
            try { doc = await world.NominatimGet(url, ct); } catch (ServiceUnavailableException) { break; }
            using (doc)
                foreach (var r in doc.RootElement.EnumerateArray())
                {
                    var name = Tag(r, "name");
                    if (string.IsNullOrWhiteSpace(name)) continue;
                    double plat = double.Parse(r.GetProperty("lat").GetString()!, CultureInfo.InvariantCulture), plon = double.Parse(r.GetProperty("lon").GetString()!, CultureInfo.InvariantCulture);
                    var x = r.TryGetProperty("extratags", out var et) && et.ValueKind == JsonValueKind.Object ? et : default;
                    string? X(string n) => x.ValueKind == JsonValueKind.Object ? Tag(x, n) : null;
                    string? address = null;
                    if (r.TryGetProperty("address", out var ad) && Tag(ad, "road") is { } road)
                        address = string.Join(" ", new[] { Tag(ad, "house_number"), road }.Where(v => v != null)) + ((Tag(ad, "city") ?? Tag(ad, "town") ?? Tag(ad, "village")) is { } c ? ", " + c : "");
                    var website = X("website") ?? X("contact:website");
                    if (website != null && !website.StartsWith("http", StringComparison.OrdinalIgnoreCase)) website = "https://" + website;
                    int? stars = int.TryParse((X("stars") ?? "").Split(' ', 'S')[0], out var st) && st is > 0 and <= 7 ? st : null;
                    list.Add(new Poi($"{Tag(r, "osm_type")}/{r.GetProperty("osm_id").GetInt64()}", name.Trim(), category, Pretty(Tag(r, "type") ?? term),
                        plat, plon, Math.Round(WorldService.Distance(lat, lon, plat, plon), 2), address, website, X("phone") ?? X("contact:phone"), stars,
                        X("cuisine")?.Replace(';', ',').Replace('_', ' '), X("opening_hours"), X("wikipedia")));
                }
        }
        return list.GroupBy(p => p.Id).Select(g => g.First()).OrderBy(p => p.DistanceKm).Take(max).ToList();
    }

    private async Task<JsonDocument?> Fetch(string query, CancellationToken ct)
    {
        await Gate.WaitAsync(ct);
        try
        {
            foreach (var url in Endpoints)
            {
                try
                {
                    using var body = new FormUrlEncodedContent([new("data", query)]);
                    using var res = await http.CreateClient("overpass").PostAsync(url, body, ct);
                    if (res.IsSuccessStatusCode && res.Content.Headers.ContentType?.MediaType == "application/json")
                        return await JsonDocument.ParseAsync(await res.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
                    log.LogWarning("Overpass {Url} answered {Status}", url, (int)res.StatusCode);
                }
                catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException && !ct.IsCancellationRequested)
                {
                    log.LogWarning(ex, "Overpass {Url} unreachable", url);
                }
            }
            return null;
        }
        finally { Gate.Release(); }
    }

    private static string? Tag(JsonElement t, string name) => t.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
    private static string Pretty(string type) => CultureInfo.InvariantCulture.TextInfo.ToTitleCase(type.Replace('_', ' '));
}
