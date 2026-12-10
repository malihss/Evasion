using Microsoft.EntityFrameworkCore;
using Wayfarer.Domain.Entities;

namespace Wayfarer.Infrastructure.Persistence;

public static class SeedData
{
    public static async Task InitializeAsync(WayfarerDbContext db)
    {
        // Use migrations when the project has them; otherwise create the schema directly so a first run still works.
        if (db.Database.GetMigrations().Any()) await db.Database.MigrateAsync();
        else await db.Database.EnsureCreatedAsync();
        if (await db.Destinations.AnyAsync()) return;

        db.Destinations.AddRange(
            Dest("kyoto", "Kyoto", "Japan", "Kansai", "Temples, tea houses and lantern-lit lanes in Japan's old capital.",
                "Kyoto kept its wooden machiya streets, its gardens and its ritual calendar. Mornings belong to the temples before the crowds arrive; evenings to Gion's narrow alleys and small kitchens.",
                35.0116, 135.7681, 140, TravelStyle.Cultural, DestinationCollection.Classics, ["spring", "autumn"],
                ["Walk the Fushimi Inari gate trail at sunrise", "Take a tea ceremony in Higashiyama", "Cycle the Kamo River path"],
                ["Buy a bus-and-subway day pass", "Book popular temples and restaurants early in cherry-blossom and foliage weeks"],
                Place("Fushimi Inari Taisha", PlaceType.Attraction, "Thousands of vermilion torii gates winding up Mount Inari.", 34.9671, 135.7727, 0),
                Place("Nishiki Market", PlaceType.Restaurant, "Five blocks of food stalls: pickles, tofu, grilled seafood and sweets.", 35.0050, 135.7646, 25),
                Place("Kinkaku-ji", PlaceType.Attraction, "The Golden Pavilion reflected in its mirror pond.", 35.0394, 135.7292, 5)),

            Dest("lisbon", "Lisbon", "Portugal", "Lisbon District", "Tiled hillsides, tram lines and custard tarts above the Tagus.",
                "Lisbon is built on seven hills and rewards walking. Miradouros give you the rooftops, Alfama gives you fado, and the river quarter gives you the best pastries in Europe.",
                38.7223, -9.1393, 110, TravelStyle.Foodie, DestinationCollection.WeekendGetaways, ["spring", "summer", "autumn"],
                ["Ride tram 28 through Alfama", "Eat pastéis de nata in Belém", "Watch sunset from Portas do Sol"],
                ["Wear shoes with grip: the cobbles are slick", "Use the metro and ride-hailing for the steep hills"],
                Place("Belém Tower", PlaceType.Attraction, "A 16th-century fortress on the riverbank, a symbol of Portugal's age of exploration.", 38.6916, -9.2160, 8),
                Place("Time Out Market", PlaceType.Restaurant, "A hall of kitchens run by the city's best-known chefs.", 38.7071, -9.1458, 22),
                Place("Miradouro das Portas do Sol", PlaceType.Attraction, "Terrace over Alfama's rooftops and the river.", 38.7139, -9.1295, 0)),

            Dest("amalfi-coast", "Amalfi Coast", "Italy", "Campania", "Lemon terraces and cliffside villages above the Tyrrhenian Sea.",
                "A single winding road links pastel villages stacked into the cliffs. Hike the old mule paths above the water, take the ferry between towns, and finish with seafood by the harbor.",
                40.6340, 14.6027, 220, TravelStyle.Romantic, DestinationCollection.RomanticEscapes, ["spring", "summer", "autumn"],
                ["Hike the Path of the Gods", "Take the ferry between Positano and Amalfi", "Tour the gardens of Ravello"],
                ["Travel by ferry in high season: the coast road jams", "Pack for stairs: nearly every village is vertical"],
                Place("Amalfi Cathedral", PlaceType.Attraction, "Arab-Norman cathedral with a striped facade above a grand staircase.", 40.6340, 14.6029, 3),
                Place("Villa Cimbrone", PlaceType.Attraction, "Gardens ending at the Terrace of Infinity, hung above the sea.", 40.6490, 14.6119, 10),
                Place("Path of the Gods trailhead", PlaceType.Attraction, "A 7 km clifftop trail between Bomerano and Nocelle.", 40.6310, 14.5560, 0)),

            Dest("chefchaouen", "Chefchaouen", "Morocco", "Tanger-Tetouan-Al Hoceima", "A blue-washed mountain town in the Rif.",
                "Chefchaouen's medina is painted in shades of blue, with whitewashed squares, mountain springs and slow cafés. It is small enough to walk end to end in an afternoon and good enough to stay for days.",
                35.1688, -5.2636, 70, TravelStyle.Relaxed, DestinationCollection.HiddenGems, ["spring", "autumn"],
                ["Wander the blue medina at first light", "Climb to the Spanish Mosque for sunset", "Hike to Akchour waterfalls"],
                ["Bring layers: evenings in the mountains are cool", "Ask before photographing people"],
                Place("Kasbah Museum", PlaceType.Attraction, "A 15th-century fortress with a garden courtyard and a view over Plaza Uta el-Hammam.", 35.1688, -5.2630, 3),
                Place("Ras El Maa", PlaceType.Attraction, "The spring at the edge of the medina where locals wash and meet.", 35.1700, -5.2600, 0),
                Place("Spanish Mosque viewpoint", PlaceType.Attraction, "Hill-top mosque with the best panorama of the town at sunset.", 35.1650, -5.2540, 0)),

            Dest("banff", "Banff", "Canada", "Alberta", "Turquoise lakes below the Canadian Rockies.",
                "Banff sits inside a national park of glaciers, alpine meadows and lakes in impossible colours. Summer is for hiking and canoes; winter for skiing and hot springs.",
                51.1784, -115.5708, 190, TravelStyle.Adventure, DestinationCollection.Classics, ["summer", "winter"],
                ["Canoe on Moraine Lake at dawn", "Ride the Banff Gondola", "Soak in the Upper Hot Springs"],
                ["Reserve the Lake Louise shuttle ahead of time", "Carry bear spray on backcountry trails"],
                Place("Lake Louise", PlaceType.Attraction, "Glacial lake framed by Victoria Glacier.", 51.4254, -116.1773, 0),
                Place("Banff Gondola", PlaceType.Attraction, "Cable car to the summit of Sulphur Mountain.", 51.1465, -115.5685, 60),
                Place("Moraine Lake", PlaceType.Attraction, "Valley of the Ten Peaks reflected in vivid blue water.", 51.3217, -116.1860, 0)),

            Dest("santorini", "Santorini", "Greece", "South Aegean", "White villages on the rim of a flooded volcano.",
                "Santorini is the rim of a volcanic caldera, with villages clinging to the edge and sunsets over the water. Beyond Oia there are black-sand beaches, wineries and Bronze Age ruins.",
                36.3932, 25.4615, 240, TravelStyle.Romantic, DestinationCollection.RomanticEscapes, ["spring", "summer", "autumn"],
                ["Walk the caldera path from Fira to Oia", "Taste Assyrtiko at a cliffside winery", "Explore the ruins at Akrotiri"],
                ["Visit Oia at midday and keep sunset for another village", "Rent a scooter only if you are an experienced rider"],
                Place("Oia", PlaceType.Attraction, "Famous for blue-domed churches and caldera sunsets.", 36.4618, 25.3753, 0),
                Place("Akrotiri archaeological site", PlaceType.Attraction, "A Minoan-era town preserved under volcanic ash.", 36.3517, 25.4033, 14),
                Place("Amoudi Bay", PlaceType.Restaurant, "Harbour tavernas with grilled fish below the cliffs of Oia.", 36.4604, 25.3737, 35)),

            Dest("marrakech", "Marrakech", "Morocco", "Marrakech-Safi", "Souks, riads and rose-coloured walls beneath the Atlas.",
                "Marrakech runs on the rhythm of its medina: the call to prayer, the souks, and the evening show of Jemaa el-Fnaa. Retreat to a riad courtyard or the Majorelle garden when it gets loud.",
                31.6295, -7.9811, 95, TravelStyle.Cultural, DestinationCollection.WeekendGetaways, ["spring", "autumn", "winter"],
                ["Lose yourself in the souks", "Sip mint tea on a rooftop at dusk", "Visit Jardin Majorelle early"],
                ["Agree taxi fares before you ride", "Visit the souks in the morning for calmer shopping"],
                Place("Jemaa el-Fnaa", PlaceType.Attraction, "The medina's main square, with storytellers, musicians and food stalls after dark.", 31.6258, -7.9891, 0),
                Place("Jardin Majorelle", PlaceType.Attraction, "Cobalt-blue villa and cactus garden created by Jacques Majorelle.", 31.6417, -8.0033, 15),
                Place("Bahia Palace", PlaceType.Attraction, "19th-century palace of carved cedar ceilings and tiled courtyards.", 31.6216, -7.9831, 8))
        );

        await db.SaveChangesAsync();
    }

    private static Destination Dest(string slug, string name, string country, string region, string summary, string description,
        double lat, double lng, decimal cost, TravelStyle style, DestinationCollection collection,
        string[] seasons, string[] highlights, string[] tips, params DestinationPlace[] places) => new()
    {
        Slug = slug, Name = name, Country = country, Region = region, Summary = summary, Description = description,
        HeroImageUrl = $"images/destinations/{slug}.jpg", Latitude = lat, Longitude = lng, DailyCostEstimate = cost,
        Style = style, Collection = collection, BestSeasons = seasons.ToList(),
        Highlights = highlights.ToList(), Tips = tips.ToList(), Places = places.ToList(),
        Gallery = Enumerable.Range(1, 3).Select(i => $"images/destinations/{slug}-{i}.jpg").ToList()
    };

    private static DestinationPlace Place(string name, PlaceType type, string description, double lat, double lng, decimal cost) => new()
    {
        Name = name, Type = type, Description = description, Latitude = lat, Longitude = lng, EstimatedCost = cost
    };
}
