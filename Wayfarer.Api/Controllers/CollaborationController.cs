using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Wayfarer.Application.Abstractions;
using Wayfarer.Shared.Dtos;

namespace Wayfarer.Api.Controllers;

[ApiController, Authorize]
public class CollaborationController(ICollaborationService collab) : ControllerBase
{
    [HttpGet("api/trips/{id:guid}/invitations")]
    public async Task<ActionResult<List<InvitationDto>>> Invitations(Guid id, CancellationToken ct) => Ok(await collab.ListInvitationsAsync(id, User.GetUserId(), ct));

    [HttpPost("api/trips/{id:guid}/invitations")]
    public async Task<ActionResult<InvitationDto>> Invite(Guid id, InviteRequest r, CancellationToken ct) => Ok(await collab.InviteAsync(id, User.GetUserId(), r, ct));

    [HttpDelete("api/trips/{id:guid}/invitations/{invitationId:guid}")]
    public async Task<IActionResult> Revoke(Guid id, Guid invitationId, CancellationToken ct) { await collab.RevokeInvitationAsync(id, invitationId, User.GetUserId(), ct); return NoContent(); }

    [AllowAnonymous, HttpGet("api/invitations/{token}")]
    public async Task<ActionResult<InvitationPreviewDto>> Preview(string token, CancellationToken ct) => Ok(await collab.PreviewInvitationAsync(token, ct));

    [HttpPost("api/invitations/{token}/accept")]
    public async Task<ActionResult<Guid>> Accept(string token, CancellationToken ct) => Ok(await collab.AcceptInvitationAsync(token, User.GetUserId(), ct));

    [HttpPut("api/trips/{id:guid}/members/{memberId:guid}/role")]
    public async Task<IActionResult> SetRole(Guid id, Guid memberId, RoleRequest r, CancellationToken ct) { await collab.SetRoleAsync(id, memberId, User.GetUserId(), r, ct); return NoContent(); }

    [HttpDelete("api/trips/{id:guid}/members/{memberId:guid}")]
    public async Task<IActionResult> RemoveMember(Guid id, Guid memberId, CancellationToken ct) { await collab.RemoveMemberAsync(id, memberId, User.GetUserId(), ct); return NoContent(); }

    [HttpGet("api/trips/{id:guid}/comments")]
    public async Task<ActionResult<List<CommentDto>>> Comments(Guid id, CancellationToken ct) => Ok(await collab.ListCommentsAsync(id, User.GetUserId(), ct));

    [HttpPost("api/trips/{id:guid}/comments")]
    public async Task<ActionResult<CommentDto>> AddComment(Guid id, CommentRequest r, CancellationToken ct) => Ok(await collab.AddCommentAsync(id, User.GetUserId(), r, ct));

    [HttpDelete("api/trips/{id:guid}/comments/{commentId:guid}")]
    public async Task<IActionResult> DeleteComment(Guid id, Guid commentId, CancellationToken ct) { await collab.DeleteCommentAsync(id, commentId, User.GetUserId(), ct); return NoContent(); }
}
