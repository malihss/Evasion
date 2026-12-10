using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Wayfarer.Application.Abstractions;
using Wayfarer.Infrastructure.Persistence;
using Wayfarer.Infrastructure.Repositories;
using Wayfarer.Infrastructure.Security;
using Wayfarer.Infrastructure.Services;

namespace Wayfarer.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration config)
    {
        services.AddDbContext<WayfarerDbContext>(o =>
            o.UseNpgsql(config.GetConnectionString("Default")));

        services.Configure<JwtOptions>(config.GetSection(JwtOptions.Section));
        services.AddScoped<IUserRepository, UserRepository>();
        services.AddScoped<IDestinationRepository, DestinationRepository>();
        services.AddScoped<ITripRepository, TripRepository>();
        services.Configure<CurrencyOptions>(config.GetSection(CurrencyOptions.Section));
        services.AddSingleton<ICurrencyService, CurrencyService>();
        services.AddSingleton<IPdfExporter, QuestPdfExporter>();
        services.AddSingleton<IPasswordService, PasswordService>();
        services.AddSingleton<IJwtTokenService, JwtTokenService>();
        return services;
    }
}
