using Microsoft.EntityFrameworkCore;
using Wayfarer.Application.Abstractions;
using Wayfarer.Domain.Entities;
using Wayfarer.Infrastructure.Persistence;
using Wayfarer.Shared.Dtos;

namespace Wayfarer.Infrastructure.Repositories;

public class DestinationRepository(WayfarerDbContext db) : IDestinationRepository
{
    public Task<List<Destination>> SearchAsync(DestinationFilter f, CancellationToken ct = default)
    {
        var q = db.Destinations.AsNoTracking().AsQueryable();

        if (!string.IsNullOrWhiteSpace(f.Search))
        {
            var term = $"%{f.Search.Trim()}%";
            q = q.Where(d => EF.Functions.ILike(d.Name, term) || EF.Functions.ILike(d.Country, term) || EF.Functions.ILike(d.Region, term));
        }
        if (Enum.TryParse<TravelStyle>(f.Style, true, out var style)) q = q.Where(d => d.Style == style);
        if (Enum.TryParse<DestinationCollection>(f.Collection, true, out var col)) q = q.Where(d => d.Collection == col);
        if (!string.IsNullOrWhiteSpace(f.Season))
        {
            var season = f.Season.Trim().ToLowerInvariant();
            q = q.Where(d => d.BestSeasons.Contains(season));
        }
        if (f.MaxDailyCost is { } max) q = q.Where(d => d.DailyCostEstimate <= max);

        return q.OrderBy(d => d.Name).ToListAsync(ct);
    }

    public Task<Destination?> GetBySlugAsync(string slug, CancellationToken ct = default) =>
        db.Destinations.AsNoTracking().Include(d => d.Places).FirstOrDefaultAsync(d => d.Slug == slug, ct);

    public async Task<HashSet<Guid>> GetSavedIdsAsync(Guid userId, CancellationToken ct = default) =>
        (await db.SavedDestinations.Where(s => s.UserId == userId).Select(s => s.DestinationId).ToListAsync(ct)).ToHashSet();

    public Task<List<Destination>> GetSavedAsync(Guid userId, CancellationToken ct = default) =>
        db.SavedDestinations.AsNoTracking().Where(s => s.UserId == userId)
            .OrderByDescending(s => s.SavedAt).Select(s => s.Destination).ToListAsync(ct);

    public Task<bool> ExistsAsync(Guid destinationId, CancellationToken ct = default) =>
        db.Destinations.AnyAsync(d => d.Id == destinationId, ct);

    public Task<List<Destination>> GetTrendingAsync(int take, CancellationToken ct = default) =>
        db.Destinations.AsNoTracking()
            .OrderByDescending(d => db.SavedDestinations.Count(s => s.DestinationId == d.Id))
            .ThenBy(d => d.Name).Take(take).ToListAsync(ct);

    public async Task SaveAsync(Guid userId, Guid destinationId, CancellationToken ct = default)
    {
        if (await db.SavedDestinations.AnyAsync(s => s.UserId == userId && s.DestinationId == destinationId, ct)) return;
        db.SavedDestinations.Add(new SavedDestination { UserId = userId, DestinationId = destinationId });
        await db.SaveChangesAsync(ct);
    }

    public async Task UnsaveAsync(Guid userId, Guid destinationId, CancellationToken ct = default)
    {
        var row = await db.SavedDestinations.FirstOrDefaultAsync(s => s.UserId == userId && s.DestinationId == destinationId, ct);
        if (row is null) return;
        db.SavedDestinations.Remove(row);
        await db.SaveChangesAsync(ct);
    }
}
