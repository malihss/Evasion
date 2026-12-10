using Wayfarer.Application.Abstractions;
using Wayfarer.Application.Exceptions;
using Wayfarer.Domain.Entities;
using Wayfarer.Shared.Dtos;

namespace Wayfarer.Application.Services;

internal static class Access
{
    public static async Task<TripMember> MemberAsync(ITripRepository repo, Guid tripId, Guid userId, CancellationToken ct) =>
        await repo.GetMemberAsync(tripId, userId, ct) ?? throw new NotFoundException("This trip doesn’t exist or you don’t have access to it.");

    public static async Task<TripMember> EditorAsync(ITripRepository repo, Guid tripId, Guid userId, CancellationToken ct)
    {
        var m = await MemberAsync(repo, tripId, userId, ct);
        if (m.Role == TripMemberRole.Viewer) throw new ForbiddenException("You have view-only access to this trip.");
        return m;
    }

    public static async Task<TripMember> OwnerAsync(ITripRepository repo, Guid tripId, Guid userId, CancellationToken ct)
    {
        var m = await MemberAsync(repo, tripId, userId, ct);
        if (m.Role != TripMemberRole.Owner) throw new ForbiddenException("Only the trip owner can do this.");
        return m;
    }
}

internal static class Mapping
{
    public static TripSummaryDto Summary(Trip t, Guid userId, ICurrencyService fx) => Fill(new TripSummaryDto(), t, userId, fx);

    private static T Fill<T>(T d, Trip t, Guid? userId, ICurrencyService fx) where T : TripSummaryDto
    {
        d.Id = t.Id; d.Name = t.Name;
        d.DestinationName = t.Destination.Name; d.Country = t.Destination.Country;
        d.DestinationSlug = t.Destination.Slug; d.HeroImageUrl = t.Destination.HeroImageUrl;
        d.StartDate = t.StartDate; d.EndDate = t.EndDate; d.Travelers = t.Travelers;
        d.Style = t.Style.ToString(); d.Currency = t.Currency; d.BudgetMin = t.BudgetMin; d.BudgetMax = t.BudgetMax;
        d.PlannedTotal = Math.Round(t.BudgetItems.Sum(i => fx.Convert(i.PlannedAmount, i.Currency, t.Currency)), 2);
        d.ActivityCount = t.Days.Sum(x => x.Activities.Count);
        d.MemberCount = t.Members.Count;
        d.MyRole = userId is { } u ? t.Members.FirstOrDefault(m => m.UserId == u)?.Role.ToString() ?? "Viewer" : "Viewer";
        d.DaysUntilStart = t.StartDate.DayNumber - DateOnly.FromDateTime(DateTime.UtcNow).DayNumber;
        return d;
    }

    public static TripDetailDto Detail(Trip t, Guid? userId, ICurrencyService fx, bool shared = false)
    {
        var d = Fill(new TripDetailDto(), t, userId, fx);
        d.DestinationId = t.DestinationId;
        d.DestinationLatitude = t.Destination.Latitude;
        d.DestinationLongitude = t.Destination.Longitude;
        d.Interests = t.Interests;
        var isOwner = userId is { } u && t.Members.Any(m => m.UserId == u && m.Role == TripMemberRole.Owner);
        d.ShareToken = isOwner ? t.ShareToken : null;
        d.Days = t.Days.OrderBy(x => x.DayNumber).Select(day => new ItineraryDayDto
        {
            Id = day.Id, DayNumber = day.DayNumber, Date = day.Date, Title = day.Title,
            Activities = day.Activities.OrderBy(a => a.SortOrder).ThenBy(a => a.StartTime).Select(a => Activity(a, userId)).ToList()
        }).ToList();
        d.Members = t.Members.OrderBy(m => m.Role).ThenBy(m => m.User.DisplayName).Select(m => new MemberDto
        {
            UserId = m.UserId, DisplayName = m.User.DisplayName, Email = shared ? "" : m.User.Email,
            PhotoUrl = m.User.PhotoUrl, Role = m.Role.ToString()
        }).ToList();
        if (shared) { d.MyRole = "Viewer"; d.MemberCount = t.Members.Count; }
        return d;
    }

    public static ActivityDto Activity(Activity a, Guid? userId) => new()
    {
        Id = a.Id, DayId = a.ItineraryDayId, PlaceId = a.PlaceId, Title = a.Title, Type = a.Type.ToString(),
        StartTime = a.StartTime, EndTime = a.EndTime, EstimatedCost = a.EstimatedCost,
        Latitude = a.Latitude, Longitude = a.Longitude, Notes = a.Notes, BookingUrl = a.BookingUrl,
        SortOrder = a.SortOrder, AssignedToUserId = a.AssignedToUserId, AssignedToName = a.AssignedTo?.DisplayName,
        Votes = a.Votes.Count, VotedByMe = userId is { } u && a.Votes.Any(v => v.UserId == u)
    };

    public static T ParseEnum<T>(string value, string label) where T : struct, Enum =>
        Enum.TryParse<T>(value, true, out var r) && Enum.IsDefined(r) ? r : throw new BadRequestException($"“{value}” is not a valid {label}.");
}
