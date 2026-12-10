using Wayfarer.Application.Abstractions;
using Wayfarer.Application.Exceptions;
using Wayfarer.Domain.Entities;
using Wayfarer.Shared.Dtos;

namespace Wayfarer.Application.Services;

public class ProfileService(IUserRepository users, ICurrencyService fx) : IProfileService
{
    public async Task<ProfileDto> GetAsync(Guid userId, CancellationToken ct = default) => ToDto(await Load(userId, ct));

    public async Task<ProfileDto> UpdateAsync(Guid userId, UpdateProfileRequest r, CancellationToken ct = default)
    {
        var u = await Load(userId, ct);
        if (!fx.IsSupported(r.HomeCurrency)) throw new BadRequestException($"Currency {r.HomeCurrency} isn’t supported.");
        TravelStyle? style = null;
        if (!string.IsNullOrWhiteSpace(r.PreferredStyle)) style = Mapping.ParseEnum<TravelStyle>(r.PreferredStyle, "travel style");

        u.DisplayName = r.DisplayName.Trim();
        u.Preference ??= new TravelPreference { UserId = u.Id };
        u.Preference.PreferredStyle = style;
        u.Preference.DefaultDailyBudget = r.DefaultDailyBudget;
        u.Preference.HomeCurrency = r.HomeCurrency.ToUpperInvariant();
        u.Preference.Interests = r.Interests.Select(i => i.Trim()).Where(i => i.Length > 0).Distinct().ToList();
        await users.UpdateAsync(ct);
        return ToDto(u);
    }

    public async Task SetPhotoAsync(Guid userId, string url, CancellationToken ct = default)
    {
        var u = await Load(userId, ct);
        u.PhotoUrl = url;
        await users.UpdateAsync(ct);
    }

    private async Task<User> Load(Guid id, CancellationToken ct) =>
        await users.GetByIdAsync(id, ct) ?? throw new NotFoundException("Account not found.");

    private static ProfileDto ToDto(User u) => new()
    {
        User = new UserDto { Id = u.Id, Email = u.Email, DisplayName = u.DisplayName, PhotoUrl = u.PhotoUrl },
        PreferredStyle = u.Preference?.PreferredStyle?.ToString(),
        DefaultDailyBudget = u.Preference?.DefaultDailyBudget,
        HomeCurrency = u.Preference?.HomeCurrency ?? "EUR",
        Interests = u.Preference?.Interests ?? new()
    };
}
