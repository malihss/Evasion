using Microsoft.EntityFrameworkCore;
using Wayfarer.Application.Abstractions;
using Wayfarer.Domain.Entities;
using Wayfarer.Infrastructure.Persistence;

namespace Wayfarer.Infrastructure.Repositories;

public class UserRepository(WayfarerDbContext db) : IUserRepository
{
    public Task<User?> GetByEmailAsync(string email, CancellationToken ct = default) =>
        db.Users.FirstOrDefaultAsync(u => u.Email == email, ct);

    public Task<User?> GetByIdAsync(Guid id, CancellationToken ct = default) =>
        db.Users.Include(u => u.Preference).FirstOrDefaultAsync(u => u.Id == id, ct);

    public Task UpdateAsync(CancellationToken ct = default) => db.SaveChangesAsync(ct);

    public async Task AddAsync(User user, CancellationToken ct = default)
    {
        db.Users.Add(user);
        await db.SaveChangesAsync(ct);
    }
}
