using System.Globalization;
using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;
using Wayfarer.Application.Exceptions;

namespace Wayfarer.Api.Travel;

public record WorldPlace(string Id, string Name, string Kind, string Country, string CountryCode, string Region, double Lat, double Lon, string Label);
public record WorldPoint(string Name, double Lat, double Lon);
public record WorldAttraction(string Title, string Description, string? Image, double? Lat, double? Lon, string Url);
public record WorldPlaceDetail(string Name, string Country, string Kind, double Lat, double Lon, string Summary, string? Description,
    string? Image, string? WikipediaUrl, List<WorldAttraction> Attractions);

/// <summary>
/// Worldwide destination data from open sources: OpenStreetMap Nominatim (search) and Wikipedia (summary,
/// photo, nearby sights). Results are cached and Nominatim calls are throttled to its 1 request/second policy.
/// </summary>
public class WorldService(IHttpClientFactory http, IMemoryCache cache, ILogger<WorldService> log)
{
    public const string UserAgent = "EVASION-Travel/1.0 (local travel planning demo)";
    private static readonly SemaphoreSlim NominatimGate = new(1, 1);
    private static DateTime lastNominatimCall = DateTime.MinValue;
    private static readonly HashSet<string> PlaceTypes = ["city", "town", "village", "municipality", "country", "state", "province",
        "region", "island", "archipelago", "county", "hamlet", "suburb", "city_district", "quarter", "borough"];

    public async Task<List<WorldPlace>> Search(string query, CancellationToken ct)
    {
        query = query.Trim();
        if (query.Length < 2) return [];
        if (query.Length > 100) throw new BadRequestException("Search text is too long.");
        return await cache.GetOrCreateAsync("world:search:" + query.ToLowerInvariant(), async entry =>
        {
            entry.AbsoluteExpirationRelativeToNow = TimeSpan.FromHours(24);
            var url = "https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=15&accept-language=en&q=" + Uri.EscapeDataString(query);
            using var doc = await NominatimGet(url, ct);
            var results = new List<WorldPlace>();
            foreach (var r in doc.RootElement.EnumerateArray())
            {
                var kind = Str(r, "addresstype") ?? Str(r, "type") ?? "";
                if (!PlaceTypes.Contains(kind)) continue;
                var address = r.TryGetProperty("address", out var a) ? a : default;
                var name = Str(r, "name");
                if (string.IsNullOrWhiteSpace(name)) continue;
                // Nominatim also matches alternative names and spelling variants; keep places whose name resembles the query.
                var display = Str(r, "display_name") ?? "";
                if (!Resembles(name!, display, query)) continue;
                var country = address.ValueKind == JsonValueKind.Object ? Str(address, "country") ?? "" : "";
                var region = address.ValueKind == JsonValueKind.Object ? Str(address, "state") ?? Str(address, "region") ?? Str(address, "province") ?? "" : "";
                var code = address.ValueKind == JsonValueKind.Object ? (Str(address, "country_code") ?? "").ToUpperInvariant() : "";
                var id = (Str(r, "osm_type") ?? "x")[0] + r.GetProperty("osm_id").ToString();
                var label = kind == "country" ? "Country" : string.Join(", ", new[] { region, country }.Where(x => x.Length > 0 && x != name));
                var place = new WorldPlace(id, name!, Kind(kind), country, code, region,
                    double.Parse(r.GetProperty("lat").GetString()!, CultureInfo.InvariantCulture),
                    double.Parse(r.GetProperty("lon").GetString()!, CultureInfo.InvariantCulture), label);
                if (!results.Any(x => x.Name == place.Name && x.Country == place.Country && x.Kind == place.Kind)) results.Add(place);
                if (results.Count == 8) break;
            }
            return results;
        }) ?? [];
    }

    /// <summary>Finds a named spot (museum, restaurant, monument...) close to a trip destination.</summary>
    public async Task<WorldPoint?> Locate(string query, double lat, double lon, CancellationToken ct)
    {
        query = query.Trim();
        if (query.Length is < 2 or > 160) throw new BadRequestException("Enter a place name.");
        if (lat is < -90 or > 90 || lon is < -180 or > 180) throw new BadRequestException("Choose a valid destination.");
        var key = $"world:locate:{query.ToLowerInvariant()}|{Math.Round(lat, 2)}|{Math.Round(lon, 2)}";
        return await cache.GetOrCreateAsync(key, async entry =>
        {
            entry.AbsoluteExpirationRelativeToNow = TimeSpan.FromDays(7);
            const double box = 0.35;
            string F(double v) => v.ToString(CultureInfo.InvariantCulture);
            var url = "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=en&bounded=1" +
                      $"&viewbox={F(lon - box)},{F(lat + box)},{F(lon + box)},{F(lat - box)}&q=" + Uri.EscapeDataString(query);
            using var doc = await NominatimGet(url, ct);
            var r = doc.RootElement.EnumerateArray().FirstOrDefault();
            if (r.ValueKind != JsonValueKind.Object) return null;
            return new WorldPoint(Str(r, "name") is { Length: > 0 } n ? n : query,
                double.Parse(r.GetProperty("lat").GetString()!, CultureInfo.InvariantCulture),
                double.Parse(r.GetProperty("lon").GetString()!, CultureInfo.InvariantCulture));
        });
    }

    public async Task<WorldPlaceDetail> Place(string name, string country, string kind, double lat, double lon, CancellationToken ct, string lang = "en")
    {
        if (string.IsNullOrWhiteSpace(name) || name.Length > 120 || country.Length > 120) throw new BadRequestException("Choose a valid place.");
        if (lat is < -90 or > 90 || lon is < -180 or > 180) throw new BadRequestException("Choose a valid place.");
        lang = lang == "fr" ? "fr" : "en";
        var key = $"world:place:{lang}:{name}|{country}|{Math.Round(lat, 2)}|{Math.Round(lon, 2)}";
        return (await cache.GetOrCreateAsync(key, async entry =>
        {
            entry.AbsoluteExpirationRelativeToNow = TimeSpan.FromHours(24);
            var isCountry = kind.Equals("Country", StringComparison.OrdinalIgnoreCase);
            JsonElement? summary = null;
            foreach (var title in new[] { name, $"{name}, {country}" }.Distinct())
            {
                var s = await WikiSummary(title, ct);
                if (s is null) continue;
                var v = s.Value;
                if (Str(v, "type") == "disambiguation") continue;
                if (!isCountry && v.TryGetProperty("coordinates", out var c) &&
                    Distance(lat, lon, c.GetProperty("lat").GetDouble(), c.GetProperty("lon").GetDouble()) > 80) continue;
                summary = v; break;
            }
            // French: follow the English article's language link to the French article.
            if (lang == "fr" && summary is { } en && Str(en, "title") is { } enTitle && await FrenchTitle(enTitle, ct) is { } frTitle
                && await WikiSummary(frTitle, ct, "fr") is { } fr && Str(fr, "type") != "disambiguation")
                summary = fr;
            var attractions = await Nearby(lat, lon, name, isCountry, ct);
            if (lang == "fr") attractions = await FrenchAttractions(attractions, ct);
            var extract = summary is { } sm ? Str(sm, "extract") : null;
            return new WorldPlaceDetail(name, country, kind, lat, lon,
                extract ?? (lang == "fr" ? $"{name} est une destination {(country.Length > 0 ? "en " + country : "du monde")}. Explorez la carte et les lieux à voir ci-dessous." : $"{name} is a destination in {(country.Length > 0 ? country : "the world")}. Explore the map and nearby sights below."),
                summary is { } d ? Str(d, "description") : null,
                summary is { } i ? Image(i) : null,
                summary is { } u && u.TryGetProperty("content_urls", out var cu) ? Str(cu.GetProperty("desktop"), "page") : null,
                attractions);
        }))!;
    }

    private async Task<List<WorldAttraction>> Nearby(double lat, double lon, string name, bool isCountry, CancellationToken ct, string lang = "en")
    {
        var url = "https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&generator=geosearch" +
                  $"&ggscoord={lat.ToString(CultureInfo.InvariantCulture)}%7C{lon.ToString(CultureInfo.InvariantCulture)}" +
                  $"&ggsradius={(isCountry ? 10000 : 8000)}&ggslimit=40&prop=pageimages%7Cdescription%7Ccoordinates&piprop=thumbnail&pithumbsize=480";
        try
        {
            using var doc = await GetJson(url, ct);
            if (!doc.RootElement.TryGetProperty("query", out var q) || !q.TryGetProperty("pages", out var pages)) return [];
            var skip = new[] { "école", "gare", "hôpital", "rue", "entreprise", "quartier", "arrondissement", "drapeau", "blason", "station de", "lycée", "collège", "school", "station", "hospital", "street", "road", "company", "district", "neighbourhood", "ward", "electoral", "constituency", "village", "commune", "municipality", "human settlement",
                "agency", "court", "ministry", "embassy", "consulate", "bank", "headquarters", "organisation", "organization", "office", "university", "college", "hotel", "airline" };
            return pages.EnumerateArray()
                .Select(p => new
                {
                    Title = Str(p, "title") ?? "",
                    Desc = Str(p, "description") ?? "",
                    Image = p.TryGetProperty("thumbnail", out var t) ? Str(t, "source") : null,
                    Coord = p.TryGetProperty("coordinates", out var c) && c.GetArrayLength() > 0 ? c[0] : (JsonElement?)null,
                    Index = p.TryGetProperty("index", out var ix) ? ix.GetInt32() : 999
                })
                .Where(p => p.Image != null && !p.Image.Contains("Flag_of", StringComparison.OrdinalIgnoreCase) && !p.Image.Contains("Coat_of_arms", StringComparison.OrdinalIgnoreCase) && !p.Title.Equals(name, StringComparison.OrdinalIgnoreCase) &&
                            !skip.Any(k => p.Desc.Contains(k, StringComparison.OrdinalIgnoreCase)))
                .OrderBy(p => p.Index).Take(9)
                .Select(p => new WorldAttraction(p.Title, p.Desc, p.Image, p.Coord?.GetProperty("lat").GetDouble(), p.Coord?.GetProperty("lon").GetDouble(),
                    "https://en.wikipedia.org/wiki/" + Uri.EscapeDataString(p.Title.Replace(' ', '_'))))
                .ToList();
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            log.LogWarning(e, "Wikipedia nearby lookup failed");
            return [];
        }
    }

    private async Task<JsonElement?> WikiSummary(string title, CancellationToken ct, string lang = "en")
    {
        try
        {
            var client = http.CreateClient("world");
            using var res = await client.GetAsync($"https://{lang}.wikipedia.org/api/rest_v1/page/summary/" + Uri.EscapeDataString(title.Replace(' ', '_')) + "?redirect=true", ct);
            if (!res.IsSuccessStatusCode) return null;
            using var doc = await JsonDocument.ParseAsync(await res.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
            return doc.RootElement.Clone();
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            log.LogWarning(e, "Wikipedia summary lookup failed");
            return null;
        }
    }

    /// <summary>Swaps each sight's title, description and link for its French Wikipedia article when one exists.</summary>
    private async Task<List<WorldAttraction>> FrenchAttractions(List<WorldAttraction> list, CancellationToken ct)
    {
        if (list.Count == 0) return list;
        try
        {
            var map = new Dictionary<string, string>();
            using (var doc = await GetJson("https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&prop=langlinks&lllang=fr&lllimit=50&titles=" +
                                           Uri.EscapeDataString(string.Join("|", list.Select(a => a.Title))), ct))
                foreach (var page in doc.RootElement.GetProperty("query").GetProperty("pages").EnumerateArray())
                    if (page.TryGetProperty("langlinks", out var links) && Str(page, "title") is { } t)
                        foreach (var l in links.EnumerateArray()) if (Str(l, "title") is { } f) map[t] = f;
            if (map.Count == 0) return list;
            var desc = new Dictionary<string, string>();
            using (var doc = await GetJson("https://fr.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&prop=description&titles=" +
                                           Uri.EscapeDataString(string.Join("|", map.Values)), ct))
                foreach (var page in doc.RootElement.GetProperty("query").GetProperty("pages").EnumerateArray())
                    if (Str(page, "title") is { } t && Str(page, "description") is { } d) desc[t] = d;
            return list.Select(a => map.TryGetValue(a.Title, out var f)
                ? a with { Title = f, Description = desc.GetValueOrDefault(f) ?? a.Description, Url = "https://fr.wikipedia.org/wiki/" + Uri.EscapeDataString(f.Replace(' ', '_')) }
                : a).ToList();
        }
        catch (Exception e) when (e is not OperationCanceledException) { log.LogWarning(e, "French sight names lookup failed"); return list; }
    }

    /// <summary>Title of the French Wikipedia article linked from an English one, if any.</summary>
    private async Task<string?> FrenchTitle(string enTitle, CancellationToken ct)
    {
        try
        {
            using var doc = await GetJson("https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&prop=langlinks&lllang=fr&titles=" + Uri.EscapeDataString(enTitle), ct);
            foreach (var page in doc.RootElement.GetProperty("query").GetProperty("pages").EnumerateArray())
                if (page.TryGetProperty("langlinks", out var links))
                    foreach (var l in links.EnumerateArray()) return Str(l, "title");
        }
        catch (Exception e) when (e is not OperationCanceledException) { log.LogWarning(e, "Wikipedia language link lookup failed"); }
        return null;
    }

    internal async Task<JsonDocument> NominatimGet(string url, CancellationToken ct)
    {
        await NominatimGate.WaitAsync(ct);
        try
        {
            var wait = lastNominatimCall.AddMilliseconds(1100) - DateTime.UtcNow;
            if (wait > TimeSpan.Zero) await Task.Delay(wait, ct);
            lastNominatimCall = DateTime.UtcNow;
            return await GetJson(url, ct);
        }
        catch (HttpRequestException e)
        {
            log.LogWarning(e, "Nominatim search failed");
            throw new ServiceUnavailableException("Worldwide search is unavailable right now. Check your internet connection and try again.");
        }
        finally { NominatimGate.Release(); }
    }

    private async Task<JsonDocument> GetJson(string url, CancellationToken ct)
    {
        var client = http.CreateClient("world");
        using var res = await client.GetAsync(url, ct);
        res.EnsureSuccessStatusCode();
        return await JsonDocument.ParseAsync(await res.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
    }

    /// <summary>Use a 1280px Wikimedia thumbnail (one of its standard widths) instead of the full-size original.</summary>
    private static string? Image(JsonElement summary)
    {
        if (summary.TryGetProperty("originalimage", out var oi) && Str(oi, "source") is { } url)
        {
            var width = oi.TryGetProperty("width", out var w) && w.ValueKind == JsonValueKind.Number ? w.GetInt32() : 0;
            return width > 1280 && url.Contains("/thumb/") ? System.Text.RegularExpressions.Regex.Replace(url, @"/\d+px-", "/1280px-") : url;
        }
        return summary.TryGetProperty("thumbnail", out var th) ? Str(th, "source") : null;
    }

    /// <summary>True when the place name contains the query or differs from it by a small typo/spelling variant (Marrakech ≈ Marrakesh).</summary>
    private static bool Resembles(string name, string display, string query)
    {
        var q = Fold(query.Split(',')[0]);
        var n = Fold(name);
        if (n.Contains(q) || Fold(display).Split(',')[0].Contains(q)) return true;
        var cut = n.Length > q.Length ? n[..q.Length] : n;
        return Levenshtein(n, q) <= Math.Max(1, q.Length / 4) || (q.Length >= 5 && Levenshtein(cut, q) <= 1);
    }

    private static int Levenshtein(string a, string b)
    {
        var d = new int[b.Length + 1];
        for (var j = 0; j <= b.Length; j++) d[j] = j;
        for (var i = 1; i <= a.Length; i++)
        {
            var prev = d[0]; d[0] = i;
            for (var j = 1; j <= b.Length; j++)
            {
                var tmp = d[j];
                d[j] = Math.Min(Math.Min(d[j] + 1, d[j - 1] + 1), prev + (a[i - 1] == b[j - 1] ? 0 : 1));
                prev = tmp;
            }
        }
        return d[b.Length];
    }

    private static string Fold(string text) => new string(text.Normalize(System.Text.NormalizationForm.FormD)
        .Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark).ToArray()).ToLowerInvariant().Trim();

    private static string Kind(string t) => t switch
    {
        "country" => "Country",
        "state" or "province" or "region" or "county" => "Region",
        "island" or "archipelago" => "Island",
        "village" or "hamlet" => "Village",
        "town" => "Town",
        _ => "City"
    };

    private static string? Str(JsonElement e, string name) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

    public static double Distance(double lat1, double lon1, double lat2, double lon2)
    {
        double R = 6371, dLat = (lat2 - lat1) * Math.PI / 180, dLon = (lon2 - lon1) * Math.PI / 180;
        var a = Math.Sin(dLat / 2) * Math.Sin(dLat / 2) + Math.Cos(lat1 * Math.PI / 180) * Math.Cos(lat2 * Math.PI / 180) * Math.Sin(dLon / 2) * Math.Sin(dLon / 2);
        return 2 * R * Math.Asin(Math.Sqrt(a));
    }
}
