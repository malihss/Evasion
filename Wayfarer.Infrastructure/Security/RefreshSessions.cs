using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Wayfarer.Infrastructure.Persistence;
using Wayfarer.Application.Abstractions;
using Wayfarer.Application.Services;
using Wayfarer.Shared.Dtos;

namespace Wayfarer.Infrastructure.Security;

public sealed class RefreshSessions(WayfarerDbContext db, IJwtTokenService tokens)
{
    private static string Hash(string token) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
    public async Task<string> Issue(Guid userId, CancellationToken ct)
    {
        var secret = Convert.ToHexString(RandomNumberGenerator.GetBytes(48));
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"INSERT INTO ev_sessions (digest,user_id,expires_at) VALUES ({Hash(secret)},{userId}, now() + interval '14 days')", ct);
        return secret;
    }
    /// <summary>Signs the user out everywhere (after a password reset).</summary>
    public async Task RevokeAll(Guid userId, CancellationToken ct) =>
        _ = await db.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM ev_sessions WHERE user_id={userId}", ct);
    public async Task Revoke(string secret, CancellationToken ct) =>
        _ = await db.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM ev_sessions WHERE digest={Hash(secret)}", ct);
    public async Task<(AuthResponse Response,string Secret)?> Rotate(string secret,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(ct);
        var ids=await db.Database.SqlQuery<Guid>($"DELETE FROM ev_sessions WHERE digest={Hash(secret)} AND expires_at>now() RETURNING user_id AS \"Value\"").ToListAsync(ct);
        if(ids.Count==0)return null;
        var user=await db.Users.SingleAsync(u=>u.Id==ids[0],ct);
        var jwt=tokens.Create(user);
        var fresh=await Issue(user.Id,ct);
        await tx.CommitAsync(ct);
        return (new AuthResponse {Token=jwt.Token,ExpiresAt=jwt.ExpiresAt,User=new UserDto { Id=user.Id,DisplayName=user.DisplayName,Email=user.Email,PhotoUrl=user.PhotoUrl}},fresh);
    }
}
