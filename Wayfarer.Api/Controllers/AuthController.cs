using System.Security.Claims;
using Wayfarer.Infrastructure.Security;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Wayfarer.Application.Abstractions;
using Wayfarer.Shared.Dtos;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Caching.Memory;
using Wayfarer.Api.Mail;

namespace Wayfarer.Api.Controllers;

[ApiController, Route("api/auth"), EnableRateLimiting("auth")]
public class AuthController(IAuthService auth, RefreshSessions sessions) : ControllerBase
{
    [HttpPost("register")]
    public async Task<ActionResult<AuthResponse>> Register(RegisterRequest request, [FromServices] EmailService mail, CancellationToken ct)
    {
        var result = await auth.RegisterAsync(request, ct);
        await mail.Send(result.User.Email, "Bienvenue chez Évasion", $"Bienvenue, {result.User.DisplayName.Split(' ')[0]} !",
            "<p>Votre compte voyageur est prêt. Vous pouvez maintenant réserver vos vols et hôtels, sauvegarder vos destinations préférées et demander un voyage sur mesure à nos spécialistes.</p>",
            "Découvrir les destinations", $"{Request.Scheme}://{Request.Host}/explore");
        return await Finish(result, ct);
    }

    [HttpPost("login")]
    public async Task<ActionResult<AuthResponse>> Login(LoginRequest request, CancellationToken ct) =>
        await Finish(await auth.LoginAsync(request, ct), ct);

    private CookieOptions CookieSettings() => new() { HttpOnly=true, Secure=Request.IsHttps, SameSite=SameSiteMode.Strict, Path="/api/auth", MaxAge=TimeSpan.FromDays(14) };
    private async Task<ActionResult<AuthResponse>> Finish(AuthResponse result,CancellationToken ct)
    {
        Response.Cookies.Append("ev_refresh",await sessions.Issue(result.User.Id,ct),CookieSettings());
        return Ok(result);
    }
    [HttpPost("refresh")]
    public async Task<ActionResult<AuthResponse>> Refresh(CancellationToken ct)
    {
        if (!Request.Cookies.TryGetValue("ev_refresh",out var key)) return Unauthorized();
        var result=await sessions.Rotate(key,ct);
        if(result is null)return Unauthorized();
        Response.Cookies.Append("ev_refresh",result.Value.Secret,CookieSettings());
        return Ok(result.Value.Response);
    }
    [HttpPost("logout")]
    public async Task<IActionResult> Logout(CancellationToken ct)
    {
        if(Request.Cookies.TryGetValue("ev_refresh",out var key))await sessions.Revoke(key,ct);
        Response.Cookies.Delete("ev_refresh",CookieSettings());
        return NoContent();
    }
    public record ForgotInput(string Email);
    public record ResetInput(string Token, string Password);

    /// <summary>Sends a single-use reset link (valid 30 minutes). Always answers the same way so it never reveals which e-mails have an account.</summary>
    [HttpPost("forgot")]
    public async Task<IActionResult> Forgot(ForgotInput input, [FromServices] IUserRepository users, [FromServices] IMemoryCache cache, [FromServices] EmailService mail, CancellationToken ct)
    {
        var email = (input.Email ?? "").Trim().ToLowerInvariant();
        if (email.Length is > 3 and < 200 && await users.GetByEmailAsync(email, ct) is { } user)
        {
            var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(24)).ToLowerInvariant();
            cache.Set("reset:" + token, user.Id, TimeSpan.FromMinutes(30));
            var link = $"{Request.Scheme}://{Request.Host}/reset-password?token={token}";
            await mail.Send(user.Email, "Réinitialiser votre mot de passe Évasion", "Nouveau mot de passe",
                $"<p>Bonjour {EmailService.Html(user.DisplayName)},</p><p>Vous avez demandé à changer le mot de passe de votre compte Évasion. Ce lien est valable 30 minutes et ne peut servir qu’une fois.</p><p>Si vous n’êtes pas à l’origine de cette demande, ignorez simplement cet e-mail.</p>",
                "Choisir un nouveau mot de passe", link);
        }
        return NoContent();
    }

    [HttpPost("reset")]
    public async Task<IActionResult> Reset(ResetInput input, [FromServices] IUserRepository users, [FromServices] IPasswordService passwords, [FromServices] IMemoryCache cache, [FromServices] EmailService mail, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(input.Token) || !cache.TryGetValue("reset:" + input.Token, out Guid userId))
            return Problem(statusCode: 400, detail: "This link has expired or was already used. Ask for a new one.");
        if (!Regex.IsMatch(input.Password ?? "", @"^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$"))
            return Problem(statusCode: 400, detail: "Use at least 8 characters with an uppercase letter, a lowercase letter and a number.");
        var user = await users.GetByIdAsync(userId, ct);
        if (user is null) return Problem(statusCode: 400, detail: "This link has expired or was already used. Ask for a new one.");
        user.PasswordHash = passwords.Hash(user, input.Password!);
        await users.UpdateAsync(ct);
        cache.Remove("reset:" + input.Token);
        await sessions.RevokeAll(user.Id, ct);
        await mail.Send(user.Email, "Votre mot de passe a été modifié", "Mot de passe modifié",
            "<p>Le mot de passe de votre compte Évasion vient d’être changé. Si ce n’est pas vous, contactez-nous immédiatement.</p>");
        return NoContent();
    }

    [Authorize, HttpGet("me")]
    public async Task<ActionResult<UserDto>> Me(CancellationToken ct) =>
        Ok(await auth.GetProfileAsync(User.GetUserId(), ct));
}

public static class ClaimsExtensions
{
    public static Guid GetUserId(this ClaimsPrincipal user) =>
        Guid.Parse(user.FindFirstValue(ClaimTypes.NameIdentifier) ?? user.FindFirstValue("sub")!);

    public static Guid? TryGetUserId(this ClaimsPrincipal user)
    {
        var raw = user.FindFirstValue(ClaimTypes.NameIdentifier) ?? user.FindFirstValue("sub");
        return Guid.TryParse(raw, out var id) ? id : null;
    }
}
