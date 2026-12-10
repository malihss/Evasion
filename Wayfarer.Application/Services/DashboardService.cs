using Wayfarer.Application.Abstractions;
using Wayfarer.Application.Exceptions;
using Wayfarer.Domain.Entities;
using Wayfarer.Shared.Dtos;

namespace Wayfarer.Application.Services;

public class DashboardService(ITripRepository trips, IUserRepository users, IDestinationRepository destinations, ICurrencyService fx) : IDashboardService
{
    public async Task<DashboardDto> GetAsync(Guid userId, CancellationToken ct = default)
    {
        var user = await users.GetByIdAsync(userId, ct) ?? throw new NotFoundException("Account not found.");
        var home = user.Preference?.HomeCurrency ?? "EUR";
        var all = await trips.ListForUserAsync(userId, ct);
        var today = DateOnly.FromDateTime(DateTime.UtcNow);

        var upcoming = all.Where(t => t.EndDate >= today).OrderBy(t => t.StartDate).ToList();
        var past = all.Where(t => t.EndDate < today).OrderByDescending(t => t.EndDate).ToList();
        var first = upcoming.FirstOrDefault();

        return new DashboardDto
        {
            Upcoming = upcoming.Select(t => Mapping.Summary(t, userId, fx)).ToList(),
            Past = past.Select(t => Mapping.Summary(t, userId, fx)).ToList(),
            NextTrip = first is null ? null : Mapping.Summary(first, userId, fx),
            SavedCount = (await destinations.GetSavedIdsAsync(userId, ct)).Count,
            HomeCurrency = home,
            TotalPlannedBudget = Math.Round(all.Sum(t => t.BudgetItems.Sum(i => fx.Convert(i.PlannedAmount, i.Currency, home))), 2),
            TripCount = all.Count,
            CountriesVisited = past.Select(t => t.Destination.Country).Distinct().Count(),
            DaysPlanned = all.Sum(t => t.EndDate.DayNumber - t.StartDate.DayNumber + 1),
            ActivitiesPlanned = all.Sum(t => t.Days.Sum(d => d.Activities.Count))
        };
    }
}
