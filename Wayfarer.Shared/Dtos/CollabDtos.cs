using System.ComponentModel.DataAnnotations;

namespace Wayfarer.Shared.Dtos;

public class InviteRequest
{
    [Required(ErrorMessage = "Enter an email address."), EmailAddress(ErrorMessage = "Enter a valid email address.")]
    public string Email { get; set; } = "";
    public string Role { get; set; } = "Editor";
}

public class InvitationDto
{
    public Guid Id { get; set; }
    public string Email { get; set; } = "";
    public string Role { get; set; } = "Editor";
    public string Status { get; set; } = "";
    public string? Token { get; set; }
    public DateTime ExpiresAt { get; set; }
}

public class InvitationPreviewDto
{
    public string TripName { get; set; } = "";
    public string DestinationName { get; set; } = "";
    public string InvitedBy { get; set; } = "";
    public string Status { get; set; } = "";
    public Guid TripId { get; set; }
}

public class RoleRequest { [Required] public string Role { get; set; } = "Editor"; }

public class CommentRequest
{
    [Required(ErrorMessage = "Write a comment first."), StringLength(2000)]
    public string Body { get; set; } = "";
    public Guid? ActivityId { get; set; }
}

public class CommentDto
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public string UserName { get; set; } = "";
    public string? PhotoUrl { get; set; }
    public string Body { get; set; } = "";
    public Guid? ActivityId { get; set; }
    public string? ActivityTitle { get; set; }
    public DateTime CreatedAt { get; set; }
}
