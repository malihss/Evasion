using System.Text.RegularExpressions;
using Wayfarer.Application.Abstractions;

namespace Wayfarer.Application.Services;

public class ExportService(ITripService trips, IBudgetService budget, IPdfExporter pdf) : IExportService
{
    public async Task<(byte[] Bytes, string FileName)> ExportAsync(Guid tripId, Guid userId, CancellationToken ct = default)
    {
        var trip = await trips.GetAsync(tripId, userId, ct);
        var b = await budget.GetAsync(tripId, userId, null, ct);
        var safe = Regex.Replace(trip.Name, @"[^\w\-]+", "-").Trim('-');
        return (pdf.Render(trip, b), $"{(safe.Length == 0 ? "trip" : safe)}-travel-guide.pdf");
    }
}
