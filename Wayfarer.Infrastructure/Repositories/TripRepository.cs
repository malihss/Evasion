using Microsoft.EntityFrameworkCore;
using Wayfarer.Application.Abstractions;
using Wayfarer.Domain.Entities;
using Wayfarer.Infrastructure.Persistence;

namespace Wayfarer.Infrastructure.Repositories;

public class TripRepository(WayfarerDbContext db) : ITripRepository
{
    private IQueryable<Trip> Full() => db.Trips.AsSplitQuery()
        .Include(t => t.Destination)
        .Include(t => t.Members).ThenInclude(m => m.User)
        .Include(t => t.BudgetItems)
        .Include(t => t.Days).ThenInclude(d => d.Activities).ThenInclude(a => a.AssignedTo)
        .Include(t => t.Days).ThenInclude(d => d.Activities).ThenInclude(a => a.Votes);

    public Task<Trip?> GetFullAsync(Guid tripId, CancellationToken ct = default) => Full().FirstOrDefaultAsync(t => t.Id == tripId, ct);

    public Task<Trip?> GetByShareTokenAsync(string token, CancellationToken ct = default) =>
        Full().AsNoTracking().FirstOrDefaultAsync(t => t.ShareToken == token, ct);

    public Task<List<Trip>> ListForUserAsync(Guid userId, CancellationToken ct = default) =>
        db.Trips.AsSplitQuery().AsNoTracking()
            .Include(t => t.Destination).Include(t => t.Members).Include(t => t.BudgetItems)
            .Include(t => t.Days).ThenInclude(d => d.Activities)
            .Where(t => t.Members.Any(m => m.UserId == userId))
            .OrderBy(t => t.StartDate).ToListAsync(ct);

    public Task<TripMember?> GetMemberAsync(Guid tripId, Guid userId, CancellationToken ct = default) =>
        db.TripMembers.FirstOrDefaultAsync(m => m.TripId == tripId && m.UserId == userId, ct);

    public Task<Destination?> GetDestinationAsync(Guid id, CancellationToken ct = default) =>
        db.Destinations.FirstOrDefaultAsync(d => d.Id == id, ct);

    public Task<DestinationPlace?> GetPlaceAsync(Guid id, CancellationToken ct = default) =>
        db.DestinationPlaces.FirstOrDefaultAsync(p => p.Id == id, ct);

    public Task<ItineraryDay?> GetDayAsync(Guid tripId, Guid dayId, CancellationToken ct = default) =>
        db.ItineraryDays.Include(d => d.Activities).FirstOrDefaultAsync(d => d.TripId == tripId && d.Id == dayId, ct);

    public Task<Activity?> GetActivityAsync(Guid tripId, Guid activityId, CancellationToken ct = default) =>
        db.Activities.Include(a => a.AssignedTo).Include(a => a.Votes)
            .FirstOrDefaultAsync(a => a.Id == activityId && a.ItineraryDay.TripId == tripId, ct);

    public Task<List<Activity>> GetActivitiesAsync(Guid tripId, IEnumerable<Guid> ids, CancellationToken ct = default)
    {
        var list = ids.ToList();
        return db.Activities.Where(a => list.Contains(a.Id) && a.ItineraryDay.TripId == tripId).ToListAsync(ct);
    }

    public Task<List<BudgetItem>> GetBudgetItemsAsync(Guid tripId, CancellationToken ct = default) =>
        db.BudgetItems.Where(b => b.TripId == tripId).ToListAsync(ct);

    public Task<BudgetItem?> GetBudgetItemAsync(Guid tripId, Guid itemId, CancellationToken ct = default) =>
        db.BudgetItems.FirstOrDefaultAsync(b => b.TripId == tripId && b.Id == itemId, ct);

    public Task<List<Comment>> GetCommentsAsync(Guid tripId, CancellationToken ct = default) =>
        db.Comments.AsNoTracking().Include(c => c.User).Include(c => c.Activity)
            .Where(c => c.TripId == tripId).OrderBy(c => c.CreatedAt).ToListAsync(ct);

    public Task<Comment?> GetCommentAsync(Guid tripId, Guid commentId, CancellationToken ct = default) =>
        db.Comments.Include(c => c.User).Include(c => c.Activity).FirstOrDefaultAsync(c => c.TripId == tripId && c.Id == commentId, ct);

    public Task<List<Invitation>> GetInvitationsAsync(Guid tripId, CancellationToken ct = default) =>
        db.Invitations.Where(i => i.TripId == tripId).OrderByDescending(i => i.CreatedAt).ToListAsync(ct);

    public Task<Invitation?> GetInvitationAsync(Guid tripId, Guid invitationId, CancellationToken ct = default) =>
        db.Invitations.FirstOrDefaultAsync(i => i.TripId == tripId && i.Id == invitationId, ct);

    public Task<Invitation?> GetInvitationByTokenAsync(string token, CancellationToken ct = default) =>
        db.Invitations.Include(i => i.Trip).ThenInclude(t => t.Destination).Include(i => i.InvitedBy)
            .FirstOrDefaultAsync(i => i.Token == token, ct);

    public void Add<T>(T entity) where T : class => db.Add(entity);
    public void Remove<T>(T entity) where T : class => db.Remove(entity);
    public Task SaveAsync(CancellationToken ct = default) => db.SaveChangesAsync(ct);
}
