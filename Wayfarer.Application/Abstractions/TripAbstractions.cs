using Wayfarer.Domain.Entities;
using Wayfarer.Shared.Dtos;

namespace Wayfarer.Application.Abstractions;

public interface ITripRepository
{
    Task<Trip?> GetFullAsync(Guid tripId, CancellationToken ct = default);
    Task<Trip?> GetByShareTokenAsync(string token, CancellationToken ct = default);
    Task<List<Trip>> ListForUserAsync(Guid userId, CancellationToken ct = default);
    Task<TripMember?> GetMemberAsync(Guid tripId, Guid userId, CancellationToken ct = default);
    Task<Destination?> GetDestinationAsync(Guid id, CancellationToken ct = default);
    Task<DestinationPlace?> GetPlaceAsync(Guid id, CancellationToken ct = default);
    Task<ItineraryDay?> GetDayAsync(Guid tripId, Guid dayId, CancellationToken ct = default);
    Task<Activity?> GetActivityAsync(Guid tripId, Guid activityId, CancellationToken ct = default);
    Task<List<Activity>> GetActivitiesAsync(Guid tripId, IEnumerable<Guid> ids, CancellationToken ct = default);
    Task<List<BudgetItem>> GetBudgetItemsAsync(Guid tripId, CancellationToken ct = default);
    Task<BudgetItem?> GetBudgetItemAsync(Guid tripId, Guid itemId, CancellationToken ct = default);
    Task<List<Comment>> GetCommentsAsync(Guid tripId, CancellationToken ct = default);
    Task<Comment?> GetCommentAsync(Guid tripId, Guid commentId, CancellationToken ct = default);
    Task<List<Invitation>> GetInvitationsAsync(Guid tripId, CancellationToken ct = default);
    Task<Invitation?> GetInvitationAsync(Guid tripId, Guid invitationId, CancellationToken ct = default);
    Task<Invitation?> GetInvitationByTokenAsync(string token, CancellationToken ct = default);
    void Add<T>(T entity) where T : class;
    void Remove<T>(T entity) where T : class;
    Task SaveAsync(CancellationToken ct = default);
}

public interface ICurrencyService
{
    bool IsSupported(string code);
    decimal Convert(decimal amount, string from, string to);
    IReadOnlyList<CurrencyDto> All();
}

public interface IPdfExporter
{
    byte[] Render(TripDetailDto trip, BudgetSummaryDto budget);
}

public interface ITripService
{
    Task<List<TripSummaryDto>> ListAsync(Guid userId, CancellationToken ct = default);
    Task<TripDetailDto> GetAsync(Guid tripId, Guid userId, CancellationToken ct = default);
    Task<TripDetailDto> GetSharedAsync(string token, CancellationToken ct = default);
    Task<TripDetailDto> CreateAsync(Guid userId, TripRequest request, CancellationToken ct = default);
    Task<TripDetailDto> UpdateAsync(Guid tripId, Guid userId, TripRequest request, CancellationToken ct = default);
    Task DeleteAsync(Guid tripId, Guid userId, CancellationToken ct = default);
    Task UpdateDayAsync(Guid tripId, Guid dayId, Guid userId, DayRequest request, CancellationToken ct = default);
    Task<ActivityDto> AddActivityAsync(Guid tripId, Guid dayId, Guid userId, ActivityRequest request, CancellationToken ct = default);
    Task<ActivityDto> UpdateActivityAsync(Guid tripId, Guid activityId, Guid userId, ActivityRequest request, CancellationToken ct = default);
    Task DeleteActivityAsync(Guid tripId, Guid activityId, Guid userId, CancellationToken ct = default);
    Task ReorderAsync(Guid tripId, Guid dayId, Guid userId, ReorderRequest request, CancellationToken ct = default);
    Task<ActivityDto> ToggleVoteAsync(Guid tripId, Guid activityId, Guid userId, CancellationToken ct = default);
    Task<string> EnableShareAsync(Guid tripId, Guid userId, CancellationToken ct = default);
    Task DisableShareAsync(Guid tripId, Guid userId, CancellationToken ct = default);
}

public interface ICollaborationService
{
    Task<List<InvitationDto>> ListInvitationsAsync(Guid tripId, Guid userId, CancellationToken ct = default);
    Task<InvitationDto> InviteAsync(Guid tripId, Guid userId, InviteRequest request, CancellationToken ct = default);
    Task RevokeInvitationAsync(Guid tripId, Guid invitationId, Guid userId, CancellationToken ct = default);
    Task<InvitationPreviewDto> PreviewInvitationAsync(string token, CancellationToken ct = default);
    Task<Guid> AcceptInvitationAsync(string token, Guid userId, CancellationToken ct = default);
    Task SetRoleAsync(Guid tripId, Guid memberId, Guid userId, RoleRequest request, CancellationToken ct = default);
    Task RemoveMemberAsync(Guid tripId, Guid memberId, Guid userId, CancellationToken ct = default);
    Task<List<CommentDto>> ListCommentsAsync(Guid tripId, Guid userId, CancellationToken ct = default);
    Task<CommentDto> AddCommentAsync(Guid tripId, Guid userId, CommentRequest request, CancellationToken ct = default);
    Task DeleteCommentAsync(Guid tripId, Guid commentId, Guid userId, CancellationToken ct = default);
}

public interface IBudgetService
{
    Task<BudgetSummaryDto> GetAsync(Guid tripId, Guid userId, string? currency, CancellationToken ct = default);
    Task<BudgetSummaryDto> GetSharedAsync(string shareToken, CancellationToken ct = default);
    Task AddAsync(Guid tripId, Guid userId, BudgetItemRequest request, CancellationToken ct = default);
    Task UpdateAsync(Guid tripId, Guid itemId, Guid userId, BudgetItemRequest request, CancellationToken ct = default);
    Task DeleteAsync(Guid tripId, Guid itemId, Guid userId, CancellationToken ct = default);
}

public interface IDashboardService { Task<DashboardDto> GetAsync(Guid userId, CancellationToken ct = default); }

public interface IProfileService
{
    Task<ProfileDto> GetAsync(Guid userId, CancellationToken ct = default);
    Task<ProfileDto> UpdateAsync(Guid userId, UpdateProfileRequest request, CancellationToken ct = default);
    Task SetPhotoAsync(Guid userId, string url, CancellationToken ct = default);
}

public interface IExportService { Task<(byte[] Bytes, string FileName)> ExportAsync(Guid tripId, Guid userId, CancellationToken ct = default); }
