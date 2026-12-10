using Wayfarer.Application.Abstractions;
using Wayfarer.Application.Exceptions;
using Wayfarer.Domain.Entities;
using Wayfarer.Shared.Dtos;

namespace Wayfarer.Application.Services;

public class BudgetService(ITripRepository repo, ICurrencyService fx) : IBudgetService
{
    public async Task<BudgetSummaryDto> GetAsync(Guid tripId, Guid userId, string? currency, CancellationToken ct = default)
    {
        await Access.MemberAsync(repo, tripId, userId, ct);
        var t = await repo.GetFullAsync(tripId, ct) ?? throw new NotFoundException("This trip doesn’t exist.");
        return Build(t, currency);
    }

    public async Task<BudgetSummaryDto> GetSharedAsync(string shareToken, CancellationToken ct = default)
    {
        var t = await repo.GetByShareTokenAsync(shareToken, ct) ?? throw new NotFoundException("This shared link is no longer active.");
        return Build(t, null);
    }

    public async Task AddAsync(Guid tripId, Guid userId, BudgetItemRequest r, CancellationToken ct = default)
    {
        await Access.EditorAsync(repo, tripId, userId, ct);
        var item = new BudgetItem { TripId = tripId };
        Apply(item, r);
        repo.Add(item);
        await repo.SaveAsync(ct);
    }

    public async Task UpdateAsync(Guid tripId, Guid itemId, Guid userId, BudgetItemRequest r, CancellationToken ct = default)
    {
        await Access.EditorAsync(repo, tripId, userId, ct);
        var item = await repo.GetBudgetItemAsync(tripId, itemId, ct) ?? throw new NotFoundException("This budget item doesn’t exist.");
        Apply(item, r);
        await repo.SaveAsync(ct);
    }

    public async Task DeleteAsync(Guid tripId, Guid itemId, Guid userId, CancellationToken ct = default)
    {
        await Access.EditorAsync(repo, tripId, userId, ct);
        var item = await repo.GetBudgetItemAsync(tripId, itemId, ct) ?? throw new NotFoundException("This budget item doesn’t exist.");
        repo.Remove(item);
        await repo.SaveAsync(ct);
    }

    private void Apply(BudgetItem item, BudgetItemRequest r)
    {
        if (!fx.IsSupported(r.Currency)) throw new BadRequestException($"Currency {r.Currency} isn’t supported.");
        item.Category = Mapping.ParseEnum<BudgetCategory>(r.Category, "budget category");
        item.Description = r.Description.Trim();
        item.PlannedAmount = r.PlannedAmount;
        item.ActualAmount = r.ActualAmount;
        item.Currency = r.Currency.ToUpperInvariant();
    }

    private BudgetSummaryDto Build(Trip t, string? currency)
    {
        var cur = string.IsNullOrWhiteSpace(currency) ? t.Currency : currency.ToUpperInvariant();
        if (!fx.IsSupported(cur)) throw new BadRequestException($"Currency {cur} isn’t supported.");
        decimal C(decimal v, string from) => Math.Round(fx.Convert(v, from, cur), 2);

        var items = t.BudgetItems.OrderBy(i => i.Category).ThenBy(i => i.Description).Select(i => new BudgetItemDto
        {
            Id = i.Id, Category = i.Category.ToString(), Description = i.Description, PlannedAmount = i.PlannedAmount,
            ActualAmount = i.ActualAmount, Currency = i.Currency,
            PlannedConverted = C(i.PlannedAmount, i.Currency), ActualConverted = i.ActualAmount is { } a ? C(a, i.Currency) : null
        }).ToList();

        var planned = items.Sum(i => i.PlannedConverted);
        var actual = items.Sum(i => i.ActualConverted ?? 0);
        var max = C(t.BudgetMax, t.Currency);
        return new BudgetSummaryDto
        {
            Currency = cur, BudgetMin = C(t.BudgetMin, t.Currency), BudgetMax = max,
            PlannedTotal = planned, ActualTotal = actual,
            RemainingVsActual = max - actual, RemainingVsPlanned = max - planned,
            ItineraryEstimate = C(t.Days.SelectMany(d => d.Activities).Sum(a => a.EstimatedCost), t.Currency),
            Items = items,
            ByCategory = Enum.GetValues<BudgetCategory>().Select(c => new CategoryTotalDto
            {
                Category = c.ToString(),
                Planned = items.Where(i => i.Category == c.ToString()).Sum(i => i.PlannedConverted),
                Actual = items.Where(i => i.Category == c.ToString()).Sum(i => i.ActualConverted ?? 0)
            }).ToList()
        };
    }
}
