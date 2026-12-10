using System.Security.Cryptography;
using Wayfarer.Application.Abstractions;
using Wayfarer.Application.Exceptions;
using Wayfarer.Domain.Entities;
using Wayfarer.Shared.Dtos;

namespace Wayfarer.Application.Services;

public class CollaborationService(ITripRepository repo, IUserRepository users) : ICollaborationService
{
    public async Task<List<InvitationDto>> ListInvitationsAsync(Guid tripId, Guid userId, CancellationToken ct = default)
    {
        await Access.OwnerAsync(repo, tripId, userId, ct);
        return (await repo.GetInvitationsAsync(tripId, ct)).Select(ToDto).ToList();
    }

    public async Task<InvitationDto> InviteAsync(Guid tripId, Guid userId, InviteRequest r, CancellationToken ct = default)
    {
        await Access.OwnerAsync(repo, tripId, userId, ct);
        var role = Mapping.ParseEnum<TripMemberRole>(r.Role, "role");
        if (role == TripMemberRole.Owner) throw new BadRequestException("Invite people as an editor or a viewer.");

        var email = r.Email.Trim().ToLowerInvariant();
        var t = await repo.GetFullAsync(tripId, ct) ?? throw new NotFoundException("This trip doesn’t exist.");
        if (t.Members.Any(m => m.User.Email == email)) throw new ConflictException("That person is already on this trip.");

        var existing = (await repo.GetInvitationsAsync(tripId, ct))
            .FirstOrDefault(i => i.Email == email && i.Status == InvitationStatus.Pending && i.ExpiresAt > DateTime.UtcNow);
        if (existing is not null) throw new ConflictException("There’s already a pending invitation for this email.");

        var inv = new Invitation
        {
            TripId = tripId, InvitedByUserId = userId, Email = email, Role = role,
            Token = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)).Replace('+', '-').Replace('/', '_').TrimEnd('=')
        };
        repo.Add(inv);
        await repo.SaveAsync(ct);
        return ToDto(inv);
    }

    public async Task RevokeInvitationAsync(Guid tripId, Guid invitationId, Guid userId, CancellationToken ct = default)
    {
        await Access.OwnerAsync(repo, tripId, userId, ct);
        var inv = await repo.GetInvitationAsync(tripId, invitationId, ct) ?? throw new NotFoundException("This invitation doesn’t exist.");
        repo.Remove(inv);
        await repo.SaveAsync(ct);
    }

    public async Task<InvitationPreviewDto> PreviewInvitationAsync(string token, CancellationToken ct = default)
    {
        var inv = await repo.GetInvitationByTokenAsync(token, ct) ?? throw new NotFoundException("This invitation link isn’t valid.");
        return new InvitationPreviewDto
        {
            TripId = inv.TripId, TripName = inv.Trip.Name, DestinationName = inv.Trip.Destination.Name,
            InvitedBy = inv.InvitedBy.DisplayName, Status = Effective(inv).ToString()
        };
    }

    public async Task<Guid> AcceptInvitationAsync(string token, Guid userId, CancellationToken ct = default)
    {
        var inv = await repo.GetInvitationByTokenAsync(token, ct) ?? throw new NotFoundException("This invitation link isn’t valid.");
        if (Effective(inv) != InvitationStatus.Pending) throw new ConflictException("This invitation has already been used or has expired.");

        if (await repo.GetMemberAsync(inv.TripId, userId, ct) is null)
            repo.Add(new TripMember { TripId = inv.TripId, UserId = userId, Role = inv.Role });
        inv.Status = InvitationStatus.Accepted;
        await repo.SaveAsync(ct);
        return inv.TripId;
    }

    public async Task SetRoleAsync(Guid tripId, Guid memberId, Guid userId, RoleRequest r, CancellationToken ct = default)
    {
        await Access.OwnerAsync(repo, tripId, userId, ct);
        var role = Mapping.ParseEnum<TripMemberRole>(r.Role, "role");
        if (role == TripMemberRole.Owner) throw new BadRequestException("A trip has one owner.");
        var m = await repo.GetMemberAsync(tripId, memberId, ct) ?? throw new NotFoundException("That person isn’t on this trip.");
        if (m.Role == TripMemberRole.Owner) throw new BadRequestException("The owner’s role can’t be changed.");
        m.Role = role;
        await repo.SaveAsync(ct);
    }

    public async Task RemoveMemberAsync(Guid tripId, Guid memberId, Guid userId, CancellationToken ct = default)
    {
        var me = await Access.MemberAsync(repo, tripId, userId, ct);
        if (memberId != userId && me.Role != TripMemberRole.Owner) throw new ForbiddenException("Only the trip owner can remove other people.");
        var m = await repo.GetMemberAsync(tripId, memberId, ct) ?? throw new NotFoundException("That person isn’t on this trip.");
        if (m.Role == TripMemberRole.Owner) throw new BadRequestException("The owner can’t leave the trip. Delete the trip instead.");
        repo.Remove(m);
        await repo.SaveAsync(ct);
    }

    public async Task<List<CommentDto>> ListCommentsAsync(Guid tripId, Guid userId, CancellationToken ct = default)
    {
        await Access.MemberAsync(repo, tripId, userId, ct);
        return (await repo.GetCommentsAsync(tripId, ct)).Select(ToDto).ToList();
    }

    public async Task<CommentDto> AddCommentAsync(Guid tripId, Guid userId, CommentRequest r, CancellationToken ct = default)
    {
        await Access.MemberAsync(repo, tripId, userId, ct); // everyone on the trip can comment
        if (r.ActivityId is { } aid && await repo.GetActivityAsync(tripId, aid, ct) is null)
            throw new NotFoundException("That activity doesn’t exist.");
        var c = new Comment { TripId = tripId, UserId = userId, ActivityId = r.ActivityId, Body = r.Body.Trim() };
        repo.Add(c);
        await repo.SaveAsync(ct);
        return ToDto((await repo.GetCommentAsync(tripId, c.Id, ct))!);
    }

    public async Task DeleteCommentAsync(Guid tripId, Guid commentId, Guid userId, CancellationToken ct = default)
    {
        var me = await Access.MemberAsync(repo, tripId, userId, ct);
        var c = await repo.GetCommentAsync(tripId, commentId, ct) ?? throw new NotFoundException("This comment doesn’t exist.");
        if (c.UserId != userId && me.Role != TripMemberRole.Owner) throw new ForbiddenException("You can only delete your own comments.");
        repo.Remove(c);
        await repo.SaveAsync(ct);
    }

    private static InvitationStatus Effective(Invitation i) =>
        i.Status == InvitationStatus.Pending && i.ExpiresAt <= DateTime.UtcNow ? InvitationStatus.Expired : i.Status;

    private static InvitationDto ToDto(Invitation i) => new()
    {
        Id = i.Id, Email = i.Email, Role = i.Role.ToString(), Status = Effective(i).ToString(), Token = i.Token, ExpiresAt = i.ExpiresAt
    };

    private static CommentDto ToDto(Comment c) => new()
    {
        Id = c.Id, UserId = c.UserId, UserName = c.User.DisplayName, PhotoUrl = c.User.PhotoUrl, Body = c.Body,
        ActivityId = c.ActivityId, ActivityTitle = c.Activity?.Title, CreatedAt = c.CreatedAt
    };
}
