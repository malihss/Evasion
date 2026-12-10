using System.Globalization;
using System.Text.Json;

namespace Wayfarer.Api.Travel;

public record AtlasPlace(string Name, string Country, string CountryCode, string Continent, double Lat, double Lon,
    List<string> Styles, string? Image, string? Description);

/// <summary>
/// A built-in atlas of popular destinations around the world. Coordinates and travel styles come from Data/atlas.txt;
/// photos and one-line descriptions from Data/atlas-images.json, generated once from Wikipedia and Wikidata
/// (a landscape photo for countries and islands instead of the flag), so the page never depends on their rate limits.
/// </summary>
public class AtlasService
{
    private static readonly Dictionary<char, string> StyleNames = new()
    {
        ['B'] = "Relaxed", ['C'] = "Cultural", ['A'] = "Adventure", ['R'] = "Romantic", ['F'] = "Foodie", ['N'] = "Nature"
    };

    private record Photo(string? Image, string? Description);

    private static readonly Lazy<List<AtlasPlace>> Places = new(Load);

    public Task<List<AtlasPlace>> All(CancellationToken ct) => Task.FromResult(Places.Value);

    private static string Resource(string name)
    {
        using var stream = typeof(AtlasService).Assembly.GetManifestResourceStream(name)
            ?? throw new InvalidOperationException("Missing embedded resource " + name);
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }

    private static List<AtlasPlace> Load()
    {
        var photos = JsonSerializer.Deserialize<Dictionary<string, Photo>>(Resource("atlas-images.json"),
            new JsonSerializerOptions { PropertyNameCaseInsensitive = true }) ?? [];
        var list = new List<AtlasPlace>();
        foreach (var line in Resource("atlas.txt").Split('\n'))
        {
            var row = line.TrimEnd('\r');
            if (row.Length == 0 || row[0] == '#') continue;
            var f = row.Split(';');
            if (f.Length < 7) continue;
            var wiki = f.Length > 7 && f[7].Length > 0 ? f[7] : f[0];
            photos.TryGetValue(wiki, out var photo);
            list.Add(new AtlasPlace(f[0], f[1], f[2], f[3],
                double.Parse(f[4], CultureInfo.InvariantCulture), double.Parse(f[5], CultureInfo.InvariantCulture),
                f[6].Where(StyleNames.ContainsKey).Select(c => StyleNames[c]).ToList(), photo?.Image, photo?.Description));
        }
        // Interleave the continents (one place from each in turn) so the first page shows the whole world.
        return list.GroupBy(p => p.Continent).SelectMany(g => g.Select((p, i) => (p, i))).OrderBy(x => x.i).Select(x => x.p).ToList();
    }
}
