using Wayfarer.Application.Abstractions;
using Wayfarer.Application.Exceptions;
using Wayfarer.Domain.Entities;
using Wayfarer.Shared.Dtos;

namespace Wayfarer.Application.Services;

public class DestinationService(IDestinationRepository repo) : IDestinationService
{
    public async Task<List<DestinationSummaryDto>> SearchAsync(DestinationFilter filter, Guid? userId, CancellationToken ct = default)
    {
        var items = await repo.SearchAsync(filter, ct);
        var saved = userId is null ? new HashSet<Guid>() : await repo.GetSavedIdsAsync(userId.Value, ct);
        return items.Select(d => ToSummary(d, saved.Contains(d.Id))).ToList();
    }

    public async Task<DestinationDetailDto> GetBySlugAsync(string slug, Guid? userId, CancellationToken ct = default)
    {
        var d = await repo.GetBySlugAsync(slug, ct) ?? throw new NotFoundException("This destination does not exist.");
        var saved = userId is not null && (await repo.GetSavedIdsAsync(userId.Value, ct)).Contains(d.Id);
        return new DestinationDetailDto
        {
            Id = d.Id, Slug = d.Slug, Name = d.Name, Country = d.Country, Region = d.Region,
            Summary = d.Summary, Description = d.Description, HeroImageUrl = d.HeroImageUrl,
            DailyCostEstimate = d.DailyCostEstimate, Currency = d.Currency,
            Style = d.Style.ToString(), Collection = d.Collection.ToString(),
            BestSeasons = d.BestSeasons, Latitude = d.Latitude, Longitude = d.Longitude, IsSaved = saved,
            Highlights = d.Highlights, Tips = d.Tips, Gallery = d.Gallery,
            Places = d.Places.OrderBy(p => p.Type).ThenBy(p => p.Name).Select(p => new PlaceDto
            {
                Id = p.Id, Name = p.Name, Type = p.Type.ToString(), Description = p.Description,
                Latitude = p.Latitude, Longitude = p.Longitude, EstimatedCost = p.EstimatedCost
            }).ToList()
        };
    }

    public async Task<List<DestinationSummaryDto>> GetSavedAsync(Guid userId, CancellationToken ct = default) =>
        (await repo.GetSavedAsync(userId, ct)).Select(d => ToSummary(d, true)).ToList();

    public async Task<List<DestinationSummaryDto>> GetTrendingAsync(Guid? userId, CancellationToken ct = default)
    {
        var items = await repo.GetTrendingAsync(6, ct);
        var saved = userId is null ? new HashSet<Guid>() : await repo.GetSavedIdsAsync(userId.Value, ct);
        return items.Select(d => ToSummary(d, saved.Contains(d.Id))).ToList();
    }

    public async Task SaveAsync(Guid userId, Guid destinationId, CancellationToken ct = default)
    {
        if (!await repo.ExistsAsync(destinationId, ct)) throw new NotFoundException("This destination does not exist.");
        await repo.SaveAsync(userId, destinationId, ct);
    }

    public Task UnsaveAsync(Guid userId, Guid destinationId, CancellationToken ct = default) =>
        repo.UnsaveAsync(userId, destinationId, ct);

    private static DestinationSummaryDto ToSummary(Destination d, bool saved) => new()
    {
        Id = d.Id, Slug = d.Slug, Name = d.Name, Country = d.Country, Region = d.Region,
        Summary = d.Summary, HeroImageUrl = d.HeroImageUrl, DailyCostEstimate = d.DailyCostEstimate,
        Currency = d.Currency, Style = d.Style.ToString(), Collection = d.Collection.ToString(),
        BestSeasons = d.BestSeasons, Latitude = d.Latitude, Longitude = d.Longitude, IsSaved = saved
    };
}
