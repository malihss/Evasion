using Wayfarer.Application.Abstractions;
using Wayfarer.Application.Exceptions;
using Wayfarer.Domain.Entities;
using Wayfarer.Shared.Dtos;

namespace Wayfarer.Application.Services;

public class AuthService(IUserRepository users, IPasswordService passwords, IJwtTokenService tokens) : IAuthService
{
    public async Task<AuthResponse> RegisterAsync(RegisterRequest request, CancellationToken ct = default)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        if (await users.GetByEmailAsync(email, ct) is not null)
            throw new ConflictException("An account with this email already exists.");

        var user = new User { Email = email, DisplayName = request.DisplayName.Trim() };
        user.PasswordHash = passwords.Hash(user, request.Password);
        user.Preference = new TravelPreference { UserId = user.Id };
        await users.AddAsync(user, ct);
        return BuildResponse(user);
    }

    public async Task<AuthResponse> LoginAsync(LoginRequest request, CancellationToken ct = default)
    {
        var user = await users.GetByEmailAsync(request.Email.Trim().ToLowerInvariant(), ct);
        // Same message for unknown email and wrong password: do not reveal which accounts exist.
        if (user is null || !passwords.Verify(user, request.Password))
            throw new UnauthorizedAppException("Email or password is incorrect.");
        return BuildResponse(user);
    }

    public async Task<UserDto> GetProfileAsync(Guid userId, CancellationToken ct = default)
    {
        var user = await users.GetByIdAsync(userId, ct) ?? throw new NotFoundException("Account not found.");
        return ToDto(user);
    }

    private AuthResponse BuildResponse(User user)
    {
        var (token, expires) = tokens.Create(user);
        return new AuthResponse { Token = token, ExpiresAt = expires, User = ToDto(user) };
    }

    private static UserDto ToDto(User u) => new()
    {
        Id = u.Id, Email = u.Email, DisplayName = u.DisplayName, PhotoUrl = u.PhotoUrl
    };
}
