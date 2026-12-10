using System.Security.Cryptography;
using Wayfarer.Application.Abstractions;
using Wayfarer.Application.Exceptions;
using Wayfarer.Domain.Entities;
using Wayfarer.Shared.Dtos;

namespace Wayfarer.Application.Services;

public class TripService(ITripRepository repo, ICurrencyService fx) : ITripService
{
    public async Task<List<TripSummaryDto>> ListAsync(Guid userId, CancellationToken ct = default) =>
        (await repo.ListForUserAsync(userId, ct)).Select(t => Mapping.Summary(t, userId, fx)).ToList();

    public async Task<TripDetailDto> GetAsync(Guid tripId, Guid userId, CancellationToken ct = default)
    {
        await Access.MemberAsync(repo, tripId, userId, ct);
        var t = await repo.GetFullAsync(tripId, ct) ?? throw new NotFoundException("This trip doesn’t exist.");
        return Mapping.Detail(t, userId, fx);
    }

    public async Task<TripDetailDto> GetSharedAsync(string token, CancellationToken ct = default)
    {
        var t = await repo.GetByShareTokenAsync(token, ct) ?? throw new NotFoundException("This shared link is no longer active.");
        return Mapping.Detail(t, null, fx, shared: true);
    }

    public async Task<TripDetailDto> CreateAsync(Guid userId, TripRequest r, CancellationToken ct = default)
    {
        var dest = await repo.GetDestinationAsync(r.DestinationId!.Value, ct) ?? throw new NotFoundException("This destination does not exist.");
        if (!fx.IsSupported(r.Currency)) throw new BadRequestException($"Currency {r.Currency} isn’t supported.");

        var trip = new Trip
        {
            OwnerId = userId, DestinationId = dest.Id, Name = r.Name.Trim(), StartDate = r.StartDate, EndDate = r.EndDate,
            Travelers = r.Travelers, Style = Mapping.ParseEnum<TravelStyle>(r.Style, "travel style"),
            BudgetMin = r.BudgetMin, BudgetMax = r.BudgetMax, Currency = r.Currency.ToUpperInvariant(),
            Interests = r.Interests.Select(i => i.Trim()).Where(i => i.Length > 0).Distinct().ToList()
        };
        trip.Members.Add(new TripMember { TripId = trip.Id, UserId = userId, Role = TripMemberRole.Owner });
        SyncDays(trip);
        repo.Add(trip);
        await repo.SaveAsync(ct);
        return await GetAsync(trip.Id, userId, ct);
    }

    public async Task<TripDetailDto> UpdateAsync(Guid tripId, Guid userId, TripRequest r, CancellationToken ct = default)
    {
        await Access.EditorAsync(repo, tripId, userId, ct);
        var t = await repo.GetFullAsync(tripId, ct) ?? throw new NotFoundException("This trip doesn’t exist.");
        if (!fx.IsSupported(r.Currency)) throw new BadRequestException($"Currency {r.Currency} isn’t supported.");

        t.Name = r.Name.Trim(); t.Travelers = r.Travelers;
        t.Style = Mapping.ParseEnum<TravelStyle>(r.Style, "travel style");
        t.BudgetMin = r.BudgetMin; t.BudgetMax = r.BudgetMax; t.Currency = r.Currency.ToUpperInvariant();
        t.Interests = r.Interests.Select(i => i.Trim()).Where(i => i.Length > 0).Distinct().ToList();
        t.StartDate = r.StartDate; t.EndDate = r.EndDate;
        SyncDays(t);
        await repo.SaveAsync(ct);
        return await GetAsync(tripId, userId, ct);
    }

    public async Task DeleteAsync(Guid tripId, Guid userId, CancellationToken ct = default)
    {
        await Access.OwnerAsync(repo, tripId, userId, ct);
        var t = await repo.GetFullAsync(tripId, ct) ?? throw new NotFoundException("This trip doesn’t exist.");
        repo.Remove(t);
        await repo.SaveAsync(ct);
    }

    public async Task UpdateDayAsync(Guid tripId, Guid dayId, Guid userId, DayRequest r, CancellationToken ct = default)
    {
        await Access.EditorAsync(repo, tripId, userId, ct);
        var day = await repo.GetDayAsync(tripId, dayId, ct) ?? throw new NotFoundException("This day doesn’t exist.");
        day.Title = string.IsNullOrWhiteSpace(r.Title) ? null : r.Title.Trim();
        await repo.SaveAsync(ct);
    }

    public async Task<ActivityDto> AddActivityAsync(Guid tripId, Guid dayId, Guid userId, ActivityRequest r, CancellationToken ct = default)
    {
        await Access.EditorAsync(repo, tripId, userId, ct);
        var day = await repo.GetDayAsync(tripId, dayId, ct) ?? throw new NotFoundException("This day doesn’t exist.");
        var a = new Activity { ItineraryDayId = day.Id, SortOrder = day.Activities.Count == 0 ? 0 : day.Activities.Max(x => x.SortOrder) + 1 };
        await Apply(a, r, tripId, ct);
        repo.Add(a);
        await repo.SaveAsync(ct);
        return Mapping.Activity((await repo.GetActivityAsync(tripId, a.Id, ct))!, userId);
    }

    public async Task<ActivityDto> UpdateActivityAsync(Guid tripId, Guid activityId, Guid userId, ActivityRequest r, CancellationToken ct = default)
    {
        await Access.EditorAsync(repo, tripId, userId, ct);
        var a = await repo.GetActivityAsync(tripId, activityId, ct) ?? throw new NotFoundException("This activity doesn’t exist.");
        await Apply(a, r, tripId, ct);
        await repo.SaveAsync(ct);
        return Mapping.Activity((await repo.GetActivityAsync(tripId, activityId, ct))!, userId);
    }

    public async Task DeleteActivityAsync(Guid tripId, Guid activityId, Guid userId, CancellationToken ct = default)
    {
        await Access.EditorAsync(repo, tripId, userId, ct);
        var a = await repo.GetActivityAsync(tripId, activityId, ct) ?? throw new NotFoundException("This activity doesn’t exist.");
        repo.Remove(a);
        await repo.SaveAsync(ct);
    }

    public async Task ReorderAsync(Guid tripId, Guid dayId, Guid userId, ReorderRequest r, CancellationToken ct = default)
    {
        await Access.EditorAsync(repo, tripId, userId, ct);
        var day = await repo.GetDayAsync(tripId, dayId, ct) ?? throw new NotFoundException("This day doesn’t exist.");
        var ids = r.ActivityIds.Distinct().ToList();
        var moved = await repo.GetActivitiesAsync(tripId, ids, ct);
        if (moved.Count != ids.Count) throw new NotFoundException("One of those activities doesn’t belong to this trip.");

        for (var i = 0; i < ids.Count; i++)
        {
            var a = moved.First(x => x.Id == ids[i]);
            a.ItineraryDayId = day.Id;
            a.SortOrder = i;
        }
        // Anything already on the day but not listed keeps its relative order after the listed ones.
        var rest = day.Activities.Where(x => !ids.Contains(x.Id)).OrderBy(x => x.SortOrder).ToList();
        for (var i = 0; i < rest.Count; i++) rest[i].SortOrder = ids.Count + i;
        await repo.SaveAsync(ct);
    }

    public async Task<ActivityDto> ToggleVoteAsync(Guid tripId, Guid activityId, Guid userId, CancellationToken ct = default)
    {
        await Access.MemberAsync(repo, tripId, userId, ct); // viewers may vote too
        var a = await repo.GetActivityAsync(tripId, activityId, ct) ?? throw new NotFoundException("This activity doesn’t exist.");
        var existing = a.Votes.FirstOrDefault(v => v.UserId == userId);
        if (existing is null) repo.Add(new ActivityVote { ActivityId = a.Id, UserId = userId });
        else repo.Remove(existing);
        await repo.SaveAsync(ct);
        return Mapping.Activity((await repo.GetActivityAsync(tripId, activityId, ct))!, userId);
    }

    public async Task<string> EnableShareAsync(Guid tripId, Guid userId, CancellationToken ct = default)
    {
        await Access.OwnerAsync(repo, tripId, userId, ct);
        var t = await repo.GetFullAsync(tripId, ct) ?? throw new NotFoundException("This trip doesn’t exist.");
        t.ShareToken ??= Convert.ToBase64String(RandomNumberGenerator.GetBytes(24)).Replace('+', '-').Replace('/', '_').TrimEnd('=');
        await repo.SaveAsync(ct);
        return t.ShareToken;
    }

    public async Task DisableShareAsync(Guid tripId, Guid userId, CancellationToken ct = default)
    {
        await Access.OwnerAsync(repo, tripId, userId, ct);
        var t = await repo.GetFullAsync(tripId, ct) ?? throw new NotFoundException("This trip doesn’t exist.");
        t.ShareToken = null;
        await repo.SaveAsync(ct);
    }

    // ---- helpers ----
    private async Task Apply(Activity a, ActivityRequest r, Guid tripId, CancellationToken ct)
    {
        if (r.PlaceId is { } pid)
        {
            var place = await repo.GetPlaceAsync(pid, ct) ?? throw new NotFoundException("That place doesn’t exist.");
            a.PlaceId = place.Id;
        }
        else a.PlaceId = null;

        if (r.AssignedToUserId is { } uid)
        {
            if (await repo.GetMemberAsync(tripId, uid, ct) is null)
                throw new BadRequestException("You can only assign activities to people on this trip.");
            a.AssignedToUserId = uid;
        }
        else a.AssignedToUserId = null;

        a.Title = r.Title.Trim();
        a.Type = Mapping.ParseEnum<ActivityType>(r.Type, "activity type");
        a.StartTime = r.StartTime; a.EndTime = r.EndTime; a.EstimatedCost = r.EstimatedCost;
        a.Latitude = r.Latitude; a.Longitude = r.Longitude;
        a.Notes = string.IsNullOrWhiteSpace(r.Notes) ? null : r.Notes.Trim();
        a.BookingUrl = string.IsNullOrWhiteSpace(r.BookingUrl) ? null : r.BookingUrl.Trim();
    }

    /// <summary>Makes the trip's itinerary days match its date range, without discarding planned activities.</summary>
    private static void SyncDays(Trip t)
    {
        var count = t.EndDate.DayNumber - t.StartDate.DayNumber + 1;
        var extra = t.Days.Where(d => d.DayNumber > count).ToList();
        if (extra.Any(d => d.Activities.Count > 0))
            throw new ConflictException($"Move or delete the activities on day {extra.First(d => d.Activities.Count > 0).DayNumber} onwards before shortening the trip.");
        foreach (var d in extra) t.Days.Remove(d);

        for (var n = 1; n <= count; n++)
        {
            var date = t.StartDate.AddDays(n - 1);
            var day = t.Days.FirstOrDefault(d => d.DayNumber == n);
            if (day is null) t.Days.Add(new ItineraryDay { TripId = t.Id, DayNumber = n, Date = date });
            else day.Date = date;
        }
    }
}
