using Wayfarer.Domain.Entities;
using Wayfarer.Shared.Dtos;

namespace Wayfarer.Application.Abstractions;

public interface IUserRepository
{
    Task<User?> GetByEmailAsync(string email, CancellationToken ct = default);
    Task<User?> GetByIdAsync(Guid id, CancellationToken ct = default);
    Task AddAsync(User user, CancellationToken ct = default);
    Task UpdateAsync(CancellationToken ct = default);
}

public interface IDestinationRepository
{
    Task<List<Destination>> SearchAsync(DestinationFilter filter, CancellationToken ct = default);
    Task<Destination?> GetBySlugAsync(string slug, CancellationToken ct = default);
    Task<HashSet<Guid>> GetSavedIdsAsync(Guid userId, CancellationToken ct = default);
    Task<List<Destination>> GetSavedAsync(Guid userId, CancellationToken ct = default);
    Task<bool> ExistsAsync(Guid destinationId, CancellationToken ct = default);
    Task<List<Destination>> GetTrendingAsync(int take, CancellationToken ct = default);
    Task SaveAsync(Guid userId, Guid destinationId, CancellationToken ct = default);
    Task UnsaveAsync(Guid userId, Guid destinationId, CancellationToken ct = default);
}

public interface IPasswordService
{
    string Hash(User user, string password);
    bool Verify(User user, string password);
}

public interface IJwtTokenService
{
    (string Token, DateTime ExpiresAt) Create(User user);
}

public interface IAuthService
{
    Task<AuthResponse> RegisterAsync(RegisterRequest request, CancellationToken ct = default);
    Task<AuthResponse> LoginAsync(LoginRequest request, CancellationToken ct = default);
    Task<UserDto> GetProfileAsync(Guid userId, CancellationToken ct = default);
}

public interface IDestinationService
{
    Task<List<DestinationSummaryDto>> SearchAsync(DestinationFilter filter, Guid? userId, CancellationToken ct = default);
    Task<DestinationDetailDto> GetBySlugAsync(string slug, Guid? userId, CancellationToken ct = default);
    Task<List<DestinationSummaryDto>> GetSavedAsync(Guid userId, CancellationToken ct = default);
    Task<List<DestinationSummaryDto>> GetTrendingAsync(Guid? userId, CancellationToken ct = default);
    Task SaveAsync(Guid userId, Guid destinationId, CancellationToken ct = default);
    Task UnsaveAsync(Guid userId, Guid destinationId, CancellationToken ct = default);
}
